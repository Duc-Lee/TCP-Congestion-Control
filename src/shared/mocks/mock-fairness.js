/**
 * MockFairnessAnalyzer: cumulative averages only.
 * No sliding window, no per-host analysis, no convergence metrics — those are
 * the fairness team's job. Only here so the controller can run end to end.
 */
import { FairnessAnalyzerInterface } from '../interfaces.js';
import { bytesToBps } from '../units.js';

export class MockFairnessAnalyzer extends FairnessAnalyzerInterface {
  reset(config) {
    this.windowMs = config.simulation.throughputWindowMs;
    this.flows = new Map();
    this.capacityBps = 0;
    this.history = [];
  }

  onFlowStarted({ flowId, hostId, baseRttMs }, now) {
    this.flows.set(flowId, { flowId, hostId, baseRttMs, startMs: now, stopMs: null, bytes: 0 });
  }

  onFlowStopped(flowId, now) {
    const flow = this.flows.get(flowId);
    if (flow) flow.stopMs = now;
  }

  recordDelivery(flowId, bytes) {
    const flow = this.flows.get(flowId);
    if (flow) flow.bytes += bytes;
  }

  recordCapacity(capacityBps) {
    this.capacityBps = capacityBps;
  }

  computeMetrics(now) {
    const active = [...this.flows.values()].filter((f) => f.stopMs === null);
    const fairShareBps = active.length > 0 ? this.capacityBps / active.length : 0;
    const perFlow = [...this.flows.values()].map((f) => {
      const isActive = f.stopMs === null;
      const average = bytesToBps(f.bytes, (f.stopMs ?? now) - f.startMs);
      return {
        flowId: f.flowId, hostId: f.hostId, active: isActive,
        throughputBps: isActive ? average : 0, averageThroughputBps: average, bytesDelivered: f.bytes,
        fairShareBps: isActive ? fairShareBps : 0, shareOfFair: isActive && fairShareBps > 0 ? average / fairShareBps : 0,
        baseRttMs: f.baseRttMs,
      };
    });
    const rates = perFlow.filter((f) => f.active).map((f) => f.throughputBps);
    const total = rates.reduce((a, b) => a + b, 0);
    const sumSq = rates.reduce((a, b) => a + b * b, 0);
    const metrics = {
      time: now, windowMs: this.windowMs,
      activeFlowCount: active.length, activeHostCount: new Set(active.map((f) => f.hostId)).size,
      capacityBps: this.capacityBps, totalThroughputBps: total,
      utilization: this.capacityBps > 0 ? total / this.capacityBps : 0, fairShareBps,
      jainIndexFlows: sumSq > 0 ? (total * total) / (rates.length * sumSq) : null,
      jainIndexHosts: null, perFlow, perHost: [],
    };
    this.history.push(metrics);
    return metrics;
  }

  getHistory() {
    return this.history;
  }
}
