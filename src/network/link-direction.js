/**
 * One direction of a duplex link: queue + transmitter + propagation.
 * OWNER: feature/network-simulator
 *
 * Timeline of a packet p on direction (from -> to):
 *   enqueue at t0 -> starts transmission when the line is free (t1)
 *   -> TRANSMISSION_COMPLETE at t1 + size*8/bandwidth (line free for the next packet)
 *   -> PACKET_ARRIVAL at `to` at t1 + tx + propDelay
 * Random loss (lossRate) is applied when transmission completes.
 */
import { NotImplementedError } from '../shared/interfaces.js';
import { DropTailQueue } from './drop-tail-queue.js';

export class LinkDirection {
  /** @param {import('../shared/types.js').LinkConfig} config @param {string} from @param {string} to */
  constructor(config, from, to) {
    this.linkId = config.id;
    this.from = from;
    this.to = to;
    this.bandwidthBps = config.bandwidthBps;
    this.propDelayMs = config.propDelayMs;
    this.lossRate = config.lossRate ?? 0;
    this.queue = new DropTailQueue(config.bufferPackets);
    this.transmitting = null; // packet currently being serialised
    this.inFlight = new Map(); // packetId -> {packet, departAt, arriveAt} for PacketView
    this.bytesTransmitted = 0;
    this.packetsDropped = 0;
  }

  /** Key used in maps: "L-S1:S1->R1". */
  get key() {
    return `${this.linkId}:${this.from}->${this.to}`;
  }

  /**
   * Accept a packet from the node at `from`.
   * @returns {boolean} false if dropped (queue full)
   */
  send(packet, now, scheduler) {
    // TODO(network): if idle -> start transmission, else enqueue (drop when full).
    throw new NotImplementedError('LinkDirection.send');
  }

  /** TRANSMISSION_COMPLETE for this direction: schedule the arrival (or lose it), start the next packet. */
  onTransmissionComplete(packet, now, scheduler, rng) {
    // TODO(network)
    throw new NotImplementedError('LinkDirection.onTransmissionComplete');
  }

  /** @returns {import('../shared/types.js').LinkState} */
  getState(now) {
    // TODO(network): utilisation = busy time / window, over a recent window.
    throw new NotImplementedError('LinkDirection.getState');
  }
}
