/**
 * ThroughputMeter — per-flow goodput over a sliding time window.
 * OWNER: feature/fairness
 *
 * record(bytes, now) is called for every in-order delivery (thousands per
 * second): keep it O(1) amortised, e.g. a ring buffer of (time, bytes) or
 * fixed-width time bins.
 */
import { NotImplementedError } from '../shared/interfaces.js';

export class ThroughputMeter {
  /** @param {number} windowMs */
  constructor(windowMs) {
    this.windowMs = windowMs;
    this.totalBytes = 0;
  }

  record(bytes, now) {
    // TODO(fairness)
    throw new NotImplementedError('ThroughputMeter.record');
  }

  /** Bits per second over (now - windowMs, now]; use a shorter span if the flow is younger than the window. */
  rateBps(now) {
    // TODO(fairness)
    throw new NotImplementedError('ThroughputMeter.rateBps');
  }

  /** Average since `sinceMs`. */
  averageBps(sinceMs, now) {
    // TODO(fairness)
    throw new NotImplementedError('ThroughputMeter.averageBps');
  }
}
