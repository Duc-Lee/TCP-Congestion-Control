/**
 * MockNetwork: a single-queue approximation of the dumbbell.
 *   - Only the bottleneck is modelled (one FIFO drop-tail queue, forward direction).
 *   - DATA one-way delay = queueing + transmission + baseRtt/2; ACKs return after baseRtt/2, never lost.
 *   - Receivers do cumulative ACKs with out-of-order buffering.
 * Enough to drive a TCP sender and produce a real sawtooth. The network team
 * replaces it with per-hop links, routers and queues in both directions.
 */
import { DropReason, EventDomain, EventType, PacketKind } from '../constants.js';
import { NetworkModel } from '../interfaces.js';
import { createAckPacket } from '../packets.js';
import { baseRttMs, getLink } from '../topology.js';
import { transmissionDelayMs } from '../units.js';

export class MockNetwork extends NetworkModel {
  build(config, scheduler, feedback, rng) {
    this.config = config;
    this.scheduler = scheduler;
    this.feedback = feedback;
    this.rng = rng;
    this.bottleneck = { ...getLink(config.topology, config.topology.bottleneckLinkId) };
    this.busyUntil = 0;
    this.bytesTransmitted = 0;
    this.packetsDropped = 0;
    this.receivers = new Map();
    this.inFlight = new Map();
  }

  attachFlow(flow) {
    const rtt = baseRttMs(this.config.topology, flow) ?? 40;
    this.receivers.set(flow.id, { flow, expected: 0, outOfOrder: new Set(), oneWayMs: rtt / 2 });
  }

  detachFlow(flowId) {
    this.receivers.delete(flowId);
    for (const [id, entry] of this.inFlight) if (entry.packet.flowId === flowId) this.inFlight.delete(id);
  }

  sendPacket(packet, now) {
    const receiver = this.receivers.get(packet.flowId);
    if (!receiver) return this.#drop(packet, DropReason.FLOW_REMOVED, now);
    const tx = transmissionDelayMs(packet.sizeBytes, this.bottleneck.bandwidthBps);
    const queued = Math.max(0, this.busyUntil - now) / tx;
    if (queued >= this.bottleneck.bufferPackets) return this.#drop(packet, DropReason.BUFFER_OVERFLOW, now);
    if (this.rng.chance(this.bottleneck.lossRate ?? 0)) return this.#drop(packet, DropReason.RANDOM_LOSS, now);

    const startTx = Math.max(now, this.busyUntil);
    this.busyUntil = startTx + tx;
    this.bytesTransmitted += packet.sizeBytes;
    const arrival = this.busyUntil + receiver.oneWayMs;
    this.inFlight.set(packet.id, { packet, from: 'R1', to: 'R2', departAt: this.busyUntil, arriveAt: arrival });
    this.scheduler.schedule(arrival, EventType.PACKET_ARRIVAL, EventDomain.NETWORK, { packet });
  }

  handleEvent(event) {
    const { packet } = event.payload;
    const now = event.time;
    this.inFlight.delete(packet.id);
    const receiver = this.receivers.get(packet.flowId);
    if (!receiver) return;

    if (packet.kind === PacketKind.ACK) {
      this.feedback.onAckArrived(packet, now);
      return;
    }
    const before = receiver.expected;
    const duplicate = packet.seq < receiver.expected || receiver.outOfOrder.has(packet.seq);
    if (packet.seq === receiver.expected) {
      receiver.expected++;
      while (receiver.outOfOrder.delete(receiver.expected)) receiver.expected++;
    } else if (packet.seq > receiver.expected) {
      receiver.outOfOrder.add(packet.seq);
    }
    this.feedback.onDataDelivered(packet, {
      flowId: packet.flowId, seq: packet.seq, sizeBytes: packet.sizeBytes, duplicate,
      newlyInOrderSegments: receiver.expected - before, ackNo: receiver.expected,
    }, now);

    const ack = createAckPacket({
      data: packet, ackNo: receiver.expected, rwnd: receiver.flow.rwnd, sizeBytes: receiver.flow.ackBytes, now,
    });
    this.inFlight.set(ack.id, { packet: ack, from: 'R2', to: 'R1', departAt: now, arriveAt: now + receiver.oneWayMs });
    this.scheduler.schedule(now + receiver.oneWayMs, EventType.PACKET_ARRIVAL, EventDomain.NETWORK, { packet: ack });
  }

  updateLink(linkId, changes) {
    if (linkId === this.bottleneck.id) Object.assign(this.bottleneck, changes);
  }

  getBottleneckCapacityBps() {
    return this.bottleneck.bandwidthBps;
  }

  getLinkStates(now) {
    const tx = transmissionDelayMs(1500, this.bottleneck.bandwidthBps);
    return [{
      linkId: this.bottleneck.id, from: this.bottleneck.a, to: this.bottleneck.b,
      bandwidthBps: this.bottleneck.bandwidthBps, propDelayMs: this.bottleneck.propDelayMs,
      bufferPackets: this.bottleneck.bufferPackets,
      queueLength: Math.floor(Math.max(0, this.busyUntil - now) / tx),
      utilization: this.busyUntil > now ? 1 : 0,
      bytesTransmitted: this.bytesTransmitted, packetsDropped: this.packetsDropped,
    }];
  }

  getPacketsInFlight(now) {
    const views = [];
    for (const { packet, from, to, departAt, arriveAt } of this.inFlight.values()) {
      if (now < departAt || arriveAt <= departAt) continue;
      views.push({
        packetId: packet.id, flowId: packet.flowId, kind: packet.kind,
        seq: packet.seq ?? null, ackNo: packet.ackNo ?? null,
        linkId: this.bottleneck.id, from, to,
        progress: Math.min(1, (now - departAt) / (arriveAt - departAt)),
        isRetransmit: Boolean(packet.isRetransmit),
      });
    }
    return views;
  }

  #drop(packet, reason, now) {
    this.packetsDropped++;
    this.feedback.onPacketDropped(packet, { reason, linkId: this.bottleneck.id, nodeId: 'R1' }, now);
  }
}
