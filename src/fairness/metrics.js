/**
 * Pure fairness / efficiency formulas. No state, no simulation access —
 * easy to unit-test with hand-computed values.
 * OWNER: feature/fairness
 */
import { NotImplementedError } from '../shared/interfaces.js';

/**
 * Jain's Fairness Index: J(x) = (Σx)² / (n · Σx²), in [1/n, 1].
 * 1 = perfectly equal, 1/n = one flow takes everything.
 * @param {number[]} values  throughputs of the ACTIVE flows (or hosts)
 * @returns {number|null}    null for an empty list or all zeros
 */
export function jainIndex(values) {
  // TODO(fairness)
  throw new NotImplementedError('jainIndex');
}

/** Theoretical equal allocation: capacity / n (0 when n = 0). */
export function fairShareBps(capacityBps, activeCount) {
  // TODO(fairness)
  throw new NotImplementedError('fairShareBps');
}

/** Σ throughput / capacity (may slightly exceed 1 because of window edges — do not clamp silently, report it). */
export function utilization(totalThroughputBps, capacityBps) {
  // TODO(fairness)
  throw new NotImplementedError('utilization');
}

/** max / min over positive values; Infinity if some flow gets 0. */
export function maxMinRatio(values) {
  // TODO(fairness)
  throw new NotImplementedError('maxMinRatio');
}

/**
 * Chiu–Jain phase plot helpers for two flows (x1, x2) and capacity C:
 *   distance to the fairness line  x1 = x2       -> |x1 - x2| / √2
 *   distance to the efficiency line x1 + x2 = C  -> (x1 + x2 - C) / √2   (negative = under-utilised)
 * @returns {{fairnessDistance:number, efficiencyDistance:number}}
 */
export function aimdPhasePoint(x1, x2, capacityBps) {
  // TODO(fairness)
  throw new NotImplementedError('aimdPhasePoint');
}

/**
 * Mathis et al. model for Reno: throughput ≈ (MSS·8 / RTT) · C / √p, C = √(3/2).
 * Used to compare measured per-flow throughput with theory (scenarios 3 and 5).
 * @returns {number} bps
 */
export function mathisThroughputBps(mssBytes, rttMs, lossRate) {
  // TODO(fairness)
  throw new NotImplementedError('mathisThroughputBps');
}
