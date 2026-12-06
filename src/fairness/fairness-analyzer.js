/**
 * FairnessAnalyzer — turns delivery records into FairnessMetrics samples.
 * OWNER: feature/fairness
 *
 * Measures only. It must never influence the simulation or force equal shares.
 *
 * Per sample (computeMetrics):
 *   - per-flow windowed throughput and lifetime average (ThroughputMeter)
 *   - fair share = capacity / active flows; shareOfFair per flow
 *   - per-host aggregation (scenario 8: fairness per device)
 *   - Jain index over active flows AND over active hosts
 *   - utilisation of the bottleneck
 */
import { FairnessAnalyzerInterface, NotImplementedError } from '../shared/interfaces.js';

export class FairnessAnalyzer extends FairnessAnalyzerInterface {
  constructor() {
    super();
    this.history = [];
  }

  reset(config) {
    // TODO(fairness): read config.simulation.throughputWindowMs; clear flows, capacity, history.
    throw new NotImplementedError('FairnessAnalyzer.reset');
  }

  onFlowStarted(flow, now) {
    // TODO(fairness): create a ThroughputMeter, remember hostId, baseRttMs, startMs.
    throw new NotImplementedError('FairnessAnalyzer.onFlowStarted');
  }

  onFlowStopped(flowId, now) {
    // TODO(fairness): mark inactive (keep its totals for the final report).
    throw new NotImplementedError('FairnessAnalyzer.onFlowStopped');
  }

  recordDelivery(flowId, bytes, now) {
    // TODO(fairness)
    throw new NotImplementedError('FairnessAnalyzer.recordDelivery');
  }

  recordCapacity(capacityBps, now) {
    // TODO(fairness): capacity can change during the run (scenario 6).
    throw new NotImplementedError('FairnessAnalyzer.recordCapacity');
  }

  computeMetrics(now) {
    // TODO(fairness): build a FairnessMetrics object (shared/types.js), push to history, return it.
    throw new NotImplementedError('FairnessAnalyzer.computeMetrics');
  }

  getHistory() {
    return this.history;
  }
}
