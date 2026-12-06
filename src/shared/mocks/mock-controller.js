/**
 * MockController: implements SimulationControllerAPI with SYNTHETIC data
 * (a fluid AIMD model, no packets are really simulated). It exists so the
 * visualization team can build the whole UI before any other module works.
 *
 * Model per 10 ms step: slow start doubles cwnd per RTT, congestion
 * avoidance adds 1 segment per RTT; when the sum of windows exceeds
 * BDP + buffer, a random subset of flows halves (synchronised loss).
 * Packets in the snapshot are decorative dots moving along each flow's path.
 *
 * Never use it to draw conclusions about TCP: the real controller replaces it.
 */
import { assertValidConfig, cloneConfig } from '../config.js';
import { CongestionPhase, PacketKind, SCHEMA_VERSION, SimState, TimelineAction, Topic } from '../constants.js';
import { EventBus } from '../event-bus.js';
import { SimulationControllerAPI } from '../interfaces.js';
import { createRng } from '../rng.js';
import { findPath, getLink } from '../topology.js';

const STEP_MS = 10;
const TICK_REAL_MS = 50;

export class MockController extends SimulationControllerAPI {
  /** @param {{timers?: {setInterval: Function, clearInterval: Function}}} [deps] */
  constructor({ timers = globalThis } = {}) {
    super();
    this.bus = new EventBus();
    this.timers = timers;
    this.state = SimState.IDLE;
    this.config = null;
    this.interval = null;
    this.speed = 1;
  }

  configure(config) {
    assertValidConfig(config);
    this.config = cloneConfig(config);
    this.speed = this.config.simulation.speed;
    this.bus.emit(Topic.CONFIG_CHANGED, this.config);
    this.reset();
  }

  reset() {
    this.#requireConfig();
    this.#stopTimer();
    this.time = 0;
    this.rng = createRng(this.config.simulation.seed);
    this.flows = new Map(); // flowId -> synthetic state
    this.paths = new Map();
    this.timeline = [...this.config.timeline].sort((a, b) => a.atMs - b.atMs);
    this.pendingLog = [];
    this.fairness = null;
    this.nextMetricsAt = 0;
    this.queue = 0;
    this.packetSeq = 1;
    this.#log('info', 'Mock controller: data below is SYNTHETIC, not a TCP simulation');
    this.#setState(SimState.IDLE);
    this.#publish();
  }

  start() {
    if (this.state !== SimState.IDLE) return;
    this.#setState(SimState.RUNNING);
    this.#startTimer();
  }

  pause() {
    if (this.state !== SimState.RUNNING) return;
    this.#stopTimer();
    this.#setState(SimState.PAUSED);
  }

  resume() {
    if (this.state !== SimState.PAUSED) return;
    this.#setState(SimState.RUNNING);
    this.#startTimer();
  }

  step(deltaMs = this.config.simulation.snapshotIntervalMs) {
    if (this.state === SimState.FINISHED) return;
    if (this.state === SimState.RUNNING) this.pause();
    if (this.state === SimState.IDLE) this.#setState(SimState.PAUSED);
    this.#advance(this.time + deltaMs);
    this.#publish();
  }

  setSpeed(multiplier) {
    this.speed = multiplier;
  }

  addFlow(flow) {
    const added = { ...flow, startMs: this.time, stopMs: null };
    this.config.flows.push(added);
    this.bus.emit(Topic.FLOW_ADDED, added);
    this.#log('info', `${added.id} joined`);
  }

  removeFlow(flowId) {
    const flow = this.config.flows.find((f) => f.id === flowId);
    if (!flow) return;
    flow.stopMs = this.time;
    this.bus.emit(Topic.FLOW_REMOVED, { flowId });
  }

  updateLink(linkId, changes) {
    Object.assign(getLink(this.config.topology, linkId), changes);
    this.#log('info', `Link ${linkId} updated: ${JSON.stringify(changes)}`);
  }

  getState() {
    return this.state;
  }

  getConfig() {
    return this.config;
  }

  on(topic, handler) {
    return this.bus.on(topic, handler);
  }

  runUntil(timeMs) {
    if (this.state === SimState.IDLE) this.#setState(SimState.PAUSED);
    this.#advance(timeMs);
    return this.#publish();
  }

  getSnapshot() {
    const { topology } = this.config;
    const bottleneck = getLink(topology, topology.bottleneckLinkId);
    return {
      schemaVersion: SCHEMA_VERSION,
      time: this.time,
      state: this.state,
      scenarioId: this.config.scenarioId,
      topology,
      flows: this.config.flows,
      connections: [...this.flows.values()].map((f) => ({
        flowId: f.flow.id, hostId: f.flow.srcNodeId, algorithm: 'mock-fluid', active: f.active,
        phase: f.phase, cwnd: f.cwnd, ssthresh: f.ssthresh, rwnd: f.flow.rwnd,
        flightSize: Math.floor(f.cwnd), sndUna: Math.floor(f.sent), sndNxt: Math.floor(f.sent + f.cwnd),
        dupAcks: 0, srttMs: f.rtt, rttvarMs: 0, rtoMs: 1000,
        segmentsSent: Math.floor(f.sent), retransmits: f.losses, timeouts: 0, fastRetransmits: f.losses,
      })),
      links: topology.links.map((l) => ({
        linkId: l.id, from: l.a, to: l.b, bandwidthBps: l.bandwidthBps, propDelayMs: l.propDelayMs,
        bufferPackets: l.bufferPackets,
        queueLength: l === bottleneck ? Math.round(this.queue) : 0,
        utilization: l === bottleneck ? Math.min(1, this.fairness?.utilization ?? 0) : 0,
        bytesTransmitted: 0, packetsDropped: 0,
      })),
      packets: this.#decorativePackets(),
      fairness: this.fairness,
      log: this.pendingLog.splice(0),
    };
  }

  // -------------------------------------------------------------------------

  #advance(target) {
    const end = Math.min(target, this.config.simulation.durationMs);
    while (this.time < end - 1e-9) {
      const dt = Math.min(STEP_MS, end - this.time);
      this.time += dt;
      this.#applyTimeline();
      this.#updateMembership();
      this.#integrate(dt);
      if (this.time >= this.nextMetricsAt) {
        this.fairness = this.#metrics();
        this.nextMetricsAt += this.config.simulation.metricsIntervalMs;
      }
    }
    if (this.time >= this.config.simulation.durationMs && this.state !== SimState.FINISHED) {
      this.#stopTimer();
      this.#setState(SimState.FINISHED);
    }
  }

  #applyTimeline() {
    while (this.timeline.length > 0 && this.timeline[0].atMs <= this.time) {
      const entry = this.timeline.shift();
      if (entry.action === TimelineAction.SET_LINK) this.updateLink(entry.linkId, entry.changes);
      else if (entry.action === TimelineAction.ADD_FLOW) this.addFlow(entry.flow);
      else if (entry.action === TimelineAction.REMOVE_FLOW) this.removeFlow(entry.flowId);
      if (entry.note) this.#log('info', entry.note);
    }
  }

  #updateMembership() {
    for (const flow of this.config.flows) {
      const shouldRun = flow.startMs <= this.time && (flow.stopMs === null || flow.stopMs > this.time);
      const f = this.flows.get(flow.id);
      if (shouldRun && !f) {
        this.flows.set(flow.id, {
          flow, active: true, cwnd: flow.initialCwnd, ssthresh: flow.initialSsthresh,
          phase: CongestionPhase.SLOW_START, rtt: flow.targetRttMs ?? 40, sent: 0, losses: 0, rateBps: 0,
        });
        this.#log('info', `${flow.id} started`);
      } else if (!shouldRun && f?.active) {
        f.active = false;
        f.rateBps = 0;
        this.#log('info', `${flow.id} stopped`);
      }
    }
  }

  #integrate(dt) {
    const active = [...this.flows.values()].filter((f) => f.active);
    if (active.length === 0) return;
    const { topology } = this.config;
    const bottleneck = getLink(topology, topology.bottleneckLinkId);
    for (const f of active) {
      if (f.phase === CongestionPhase.SLOW_START) {
        f.cwnd *= 2 ** (dt / f.rtt);
        if (f.cwnd >= f.ssthresh) f.phase = CongestionPhase.CONGESTION_AVOIDANCE;
      } else {
        f.cwnd += dt / f.rtt;
      }
      f.cwnd = Math.min(f.cwnd, f.flow.rwnd);
    }
    const mssBits = active[0].flow.mssBytes * 8;
    const avgRtt = active.reduce((s, f) => s + f.rtt, 0) / active.length;
    const bdp = (bottleneck.bandwidthBps * avgRtt) / 1000 / mssBits;
    const inNetwork = active.reduce((s, f) => s + f.cwnd, 0);
    this.queue = Math.max(0, Math.min(bottleneck.bufferPackets, inNetwork - bdp));

    if (inNetwork > bdp + bottleneck.bufferPackets) {
      const victims = active.filter((f) => this.rng.chance(Math.min(1, (1.5 * f.cwnd) / inNetwork)));
      if (victims.length === 0) victims.push(active.reduce((a, b) => (a.cwnd > b.cwnd ? a : b)));
      for (const f of victims) {
        f.ssthresh = Math.max(f.cwnd / 2, 2);
        f.cwnd = f.ssthresh;
        f.phase = CongestionPhase.CONGESTION_AVOIDANCE;
        f.losses++;
      }
      this.#log('warn', `Loss at bottleneck: ${victims.map((f) => f.flow.id).join(', ')} halved cwnd`);
    }

    const demand = active.map((f) => (f.cwnd * mssBits * 1000) / f.rtt);
    const total = demand.reduce((a, b) => a + b, 0);
    const scale = total > bottleneck.bandwidthBps ? bottleneck.bandwidthBps / total : 1;
    active.forEach((f, i) => {
      f.rateBps = demand[i] * scale;
      f.sent += (f.rateBps * dt) / 1000 / mssBits;
    });
  }

  #metrics() {
    const { topology } = this.config;
    const capacityBps = getLink(topology, topology.bottleneckLinkId).bandwidthBps;
    const all = [...this.flows.values()];
    const active = all.filter((f) => f.active);
    const fairShareBps = active.length ? capacityBps / active.length : 0;
    const hosts = new Map();
    for (const f of active) {
      const h = hosts.get(f.flow.srcNodeId) ?? { hostId: f.flow.srcNodeId, flowIds: [], throughputBps: 0, fairShareBps: 0 };
      h.flowIds.push(f.flow.id);
      h.throughputBps += f.rateBps;
      hosts.set(h.hostId, h);
    }
    for (const h of hosts.values()) h.fairShareBps = capacityBps / hosts.size;
    const total = active.reduce((s, f) => s + f.rateBps, 0);
    return {
      time: this.time, windowMs: this.config.simulation.throughputWindowMs,
      activeFlowCount: active.length, activeHostCount: hosts.size, capacityBps,
      totalThroughputBps: total, utilization: capacityBps ? total / capacityBps : 0, fairShareBps,
      jainIndexFlows: jain(active.map((f) => f.rateBps)),
      jainIndexHosts: jain([...hosts.values()].map((h) => h.throughputBps)),
      perFlow: all.map((f) => ({
        flowId: f.flow.id, hostId: f.flow.srcNodeId, active: f.active,
        throughputBps: f.rateBps, averageThroughputBps: f.rateBps, bytesDelivered: f.sent * f.flow.mssBytes,
        fairShareBps: f.active ? fairShareBps : 0, shareOfFair: f.active && fairShareBps ? f.rateBps / fairShareBps : 0,
        baseRttMs: f.rtt,
      })),
      perHost: [...hosts.values()],
    };
  }

  #decorativePackets() {
    const packets = [];
    for (const f of this.flows.values()) {
      if (!f.active) continue;
      if (!this.paths.has(f.flow.id)) this.paths.set(f.flow.id, findPath(this.config.topology, f.flow.srcNodeId, f.flow.dstNodeId));
      const path = this.paths.get(f.flow.id);
      const hops = path.links.length;
      const count = Math.min(4, Math.max(1, Math.ceil(f.cwnd / 8)));
      for (let j = 0; j < count; j++) {
        for (const kind of [PacketKind.DATA, PacketKind.ACK]) {
          const phase = (this.time / f.rtt + j / count + (kind === PacketKind.ACK ? 0.5 / count : 0)) % 1;
          const hop = Math.min(hops - 1, Math.floor(phase * hops));
          const forward = kind === PacketKind.DATA;
          const linkIndex = forward ? hop : hops - 1 - hop;
          packets.push({
            packetId: this.packetSeq++, flowId: f.flow.id, kind,
            seq: forward ? Math.floor(f.sent) + j : null, ackNo: forward ? null : Math.floor(f.sent),
            linkId: path.links[linkIndex].id,
            from: forward ? path.nodes[linkIndex] : path.nodes[linkIndex + 1],
            to: forward ? path.nodes[linkIndex + 1] : path.nodes[linkIndex],
            progress: phase * hops - hop, isRetransmit: false,
          });
        }
      }
    }
    return packets;
  }

  #publish() {
    const snapshot = this.getSnapshot();
    this.bus.emit(Topic.SNAPSHOT, snapshot);
    return snapshot;
  }

  #setState(state) {
    if (state === this.state) return;
    const previous = this.state;
    this.state = state;
    this.bus.emit(Topic.STATE_CHANGED, { state, previous });
  }

  #startTimer() {
    this.#stopTimer();
    this.interval = this.timers.setInterval(() => {
      this.#advance(this.time + TICK_REAL_MS * this.speed);
      this.#publish();
    }, TICK_REAL_MS);
  }

  #stopTimer() {
    if (this.interval !== null) this.timers.clearInterval(this.interval);
    this.interval = null;
  }

  #log(level, message) {
    const entry = { time: this.time ?? 0, level, source: 'mock-controller', message };
    this.pendingLog?.push(entry);
    this.bus.emit(Topic.LOG, entry);
  }

  #requireConfig() {
    if (!this.config) throw new Error('configure(config) must be called first');
  }
}

function jain(values) {
  const sum = values.reduce((a, b) => a + b, 0);
  const sumSq = values.reduce((a, b) => a + b * b, 0);
  return sumSq > 0 ? (sum * sum) / (values.length * sumSq) : null;
}
