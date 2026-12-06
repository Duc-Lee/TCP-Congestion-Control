/**
 * FIFO queue with a fixed packet capacity; arrivals to a full queue are dropped.
 * OWNER: feature/network-simulator
 * Later options: RED, byte-based capacity.
 */
import { NotImplementedError } from '../shared/interfaces.js';

export class DropTailQueue {
  /** @param {number} capacityPackets */
  constructor(capacityPackets) {
    this.capacity = capacityPackets;
  }

  /** @returns {boolean} false if the packet was dropped because the queue is full */
  enqueue(packet) {
    // TODO(network)
    throw new NotImplementedError('DropTailQueue.enqueue');
  }

  /** @returns {import('../shared/types.js').Packet | undefined} */
  dequeue() {
    // TODO(network): O(1) — use a head index or ring buffer, not Array.shift on big arrays.
    throw new NotImplementedError('DropTailQueue.dequeue');
  }

  get length() {
    // TODO(network)
    throw new NotImplementedError('DropTailQueue.length');
  }

  /** Buffer resized at run time (scenario 7 / UI). Packets beyond the new capacity are kept, not dropped. */
  setCapacity(capacityPackets) {
    this.capacity = capacityPackets;
  }

  /** Remove every packet of a flow (flow left). @returns {number} removed count */
  removeFlow(flowId) {
    // TODO(network)
    throw new NotImplementedError('DropTailQueue.removeFlow');
  }
}
