/**
 * Whole-run analysis for the report: convergence and RTT dependence.
 * Input is FairnessAnalyzer.getHistory() (and the config for RTTs).
 * OWNER: feature/fairness
 */
import { NotImplementedError } from '../shared/interfaces.js';

/**
 * First time after `fromMs` at which jainIndexFlows stays >= threshold for
 * at least `holdMs`. null if it never converges.
 * @param {import('../shared/types.js').FairnessMetrics[]} history
 */
export function convergenceTimeMs(history, { fromMs = 0, threshold = 0.95, holdMs = 2000 } = {}) {
  // TODO(fairness)
  throw new NotImplementedError('convergenceTimeMs');
}

/**
 * Per-flow averages over the run, with base RTT, for "throughput vs RTT" tables (scenario 3).
 * @returns {{flowId:string, baseRttMs:number|null, averageThroughputBps:number, shareOfFair:number}[]}
 */
export function throughputByRtt(history) {
  // TODO(fairness)
  throw new NotImplementedError('throughputByRtt');
}

/**
 * One-object summary: mean Jain (flows, hosts), mean utilisation, convergence time.
 */
export function summarizeRun(history) {
  // TODO(fairness)
  throw new NotImplementedError('summarizeRun');
}
