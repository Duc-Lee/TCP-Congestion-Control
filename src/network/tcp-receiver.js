/**
 * Receiver side of one TCP connection: cumulative ACKs with out-of-order buffering.
 * OWNER: feature/network-simulator
 *
 * Receives seq 0,1,3,4 -> ACKs 1,2,2,2 (dup ACKs!) ; then 2 arrives -> ACK 5.
 * One ACK per DATA packet (no delayed ACKs, unless you add it as an option).
 */
import { NotImplementedError } from '../shared/interfaces.js';

export class TcpReceiver {
  /** @param {import('../shared/types.js').FlowConfig} flow */
  constructor(flow) {
    this.flow = flow;
    this.expected = 0; // next in-order segment
    this.outOfOrder = new Set();
  }

  /**
   * @param {import('../shared/types.js').Packet} packet DATA packet
   * @returns {import('../shared/types.js').DeliveryInfo}
   */
  onData(packet) {
    // TODO(network)
    throw new NotImplementedError('TcpReceiver.onData');
  }
}
