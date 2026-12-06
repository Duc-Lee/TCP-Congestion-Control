/**
 * Packet factories. Use these instead of object literals so every packet has
 * the same shape (see Packet in types.js).
 *
 * The controller creates DATA packets from a sender's SegmentToSend;
 * the network's receivers create ACK packets.
 */
import { PacketKind } from './constants.js';

let nextPacketId = 1;

/** Call on simulation reset so ids restart (keeps runs reproducible). */
export function resetPacketIds() {
  nextPacketId = 1;
}

/**
 * @param {{flow: import('./types.js').FlowConfig, seq: number, isRetransmit?: boolean, now: number}} p
 * @returns {import('./types.js').Packet}
 */
export function createDataPacket({ flow, seq, isRetransmit = false, now }) {
  return {
    id: nextPacketId++,
    kind: PacketKind.DATA,
    flowId: flow.id,
    srcNodeId: flow.srcNodeId,
    dstNodeId: flow.dstNodeId,
    sizeBytes: flow.mssBytes,
    createdAt: now,
    seq,
    isRetransmit,
  };
}

/**
 * ACK travelling from the receiver host back to the sender host.
 * @param {{data: import('./types.js').Packet, ackNo: number, rwnd: number, sizeBytes: number, now: number}} p
 * @returns {import('./types.js').Packet}
 */
export function createAckPacket({ data, ackNo, rwnd, sizeBytes, now }) {
  return {
    id: nextPacketId++,
    kind: PacketKind.ACK,
    flowId: data.flowId,
    srcNodeId: data.dstNodeId,
    dstNodeId: data.srcNodeId,
    sizeBytes,
    createdAt: now,
    ackNo,
    rwnd,
    echoTimestamp: data.createdAt,
    triggerSeq: data.seq,
  };
}
