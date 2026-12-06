/**
 * runMiniSimulation — the smallest possible event loop that wires
 * network + senders + fairness together, for MODULE TESTS ONLY.
 *
 * Lets the congestion team test the real TcpSender over MockNetwork, and the
 * network team test NetworkSimulator with MockTcpSender, before the real
 * controller exists. It is NOT the controller: no real-time driver, no
 * pause/step, no flow stop, no timeline, no snapshots.
 */
import { EventDomain, EventType, TimerAction } from '../constants.js';
import { createDataPacket, resetPacketIds } from '../packets.js';
import { createRng } from '../rng.js';
import { baseRttMs } from '../topology.js';
import { MockFairnessAnalyzer } from './mock-fairness.js';
import { MockScheduler } from './mock-scheduler.js';

/**
 * @param {Object} o
 * @param {import('../types.js').NetworkConfig} o.config
 * @param {import('../interfaces.js').NetworkModel} o.network
 * @param {(flow: import('../types.js').FlowConfig) => import('../interfaces.js').TcpSenderInterface} o.createSender
 * @param {import('../interfaces.js').FairnessAnalyzerInterface} [o.fairness]
 * @param {number} o.untilMs
 * @param {number} [o.sampleEveryMs]  call onSample this often
 * @param {(sample: {time:number, senders: Map<string, any>, metrics: any}) => void} [o.onSample]
 * @returns {{senders: Map<string, any>, fairness: any, drops: any[], scheduler: MockScheduler}}
 */
export function runMiniSimulation({ config, network, createSender, fairness = new MockFairnessAnalyzer(), untilMs, sampleEveryMs = 500, onSample }) {
  resetPacketIds();
  const scheduler = new MockScheduler();
  const senders = new Map();
  const timers = new Map();
  const drops = [];
  const flows = new Map(config.flows.map((f) => [f.id, f]));

  const apply = (flowId, output, now) => {
    const flow = flows.get(flowId);
    for (const s of output.segments) network.sendPacket(createDataPacket({ flow, seq: s.seq, isRetransmit: s.isRetransmit, now }), now);
    if (output.timer.action === TimerAction.SET || output.timer.action === TimerAction.CLEAR) {
      if (timers.has(flowId)) scheduler.cancel(timers.get(flowId));
      timers.delete(flowId);
    }
    if (output.timer.action === TimerAction.SET) {
      timers.set(flowId, scheduler.schedule(output.timer.deadlineMs, EventType.RTO_TIMEOUT, EventDomain.SENDER, { flowId }));
    }
  };

  network.build(config, scheduler, {
    onAckArrived: (ack, now) => senders.has(ack.flowId) && apply(ack.flowId, senders.get(ack.flowId).onAck(ack, now), now),
    onDataDelivered: (packet, info, now) => fairness.recordDelivery(packet.flowId, info.newlyInOrderSegments * packet.sizeBytes, now),
    onPacketDropped: (packet, info, now) => drops.push({ packet, info, now }),
  }, createRng(config.simulation.seed));
  fairness.reset(config);
  fairness.recordCapacity(network.getBottleneckCapacityBps(), 0);

  for (const flow of config.flows) {
    scheduler.schedule(flow.startMs, EventType.FLOW_START, EventDomain.CONTROLLER, { flowId: flow.id });
  }

  const dispatch = (event) => {
    if (event.domain === EventDomain.NETWORK) return network.handleEvent(event);
    const { flowId } = event.payload;
    if (event.type === EventType.RTO_TIMEOUT) {
      timers.delete(flowId);
      return apply(flowId, senders.get(flowId).onRetransmissionTimeout(event.time), event.time);
    }
    if (event.type === EventType.FLOW_START) {
      const flow = flows.get(flowId);
      network.attachFlow(flow);
      const sender = createSender(flow);
      senders.set(flowId, sender);
      fairness.onFlowStarted({ flowId, hostId: flow.srcNodeId, baseRttMs: baseRttMs(config.topology, flow) }, event.time);
      apply(flowId, sender.start(event.time), event.time);
    }
  };

  for (let t = Math.min(sampleEveryMs, untilMs); ; t = Math.min(t + sampleEveryMs, untilMs)) {
    scheduler.runUntil(t, dispatch);
    const metrics = fairness.computeMetrics(t); // outside `?.()` so it runs even without onSample
    onSample?.({ time: t, senders, metrics });
    if (t >= untilMs) break;
  }
  return { senders, fairness, drops, scheduler };
}
