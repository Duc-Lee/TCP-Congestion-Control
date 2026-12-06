/** OWNER: feature/fairness */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { FairnessAnalyzer, ThroughputMeter } from '../../src/fairness/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';

const TODO = 'feature/fairness';

describe('ThroughputMeter', () => {
  test('rate over the sliding window', { todo: TODO }, () => {
    const m = new ThroughputMeter(1000);
    for (let t = 0; t < 2000; t += 10) m.record(1250, t); // 1250 B / 10 ms = 1 Mbps
    assert.ok(Math.abs(m.rateBps(2000) - 1e6) < 2e4);
  });

  test('old data leaves the window', { todo: TODO }, () => {
    const m = new ThroughputMeter(1000);
    m.record(1e6, 0);
    assert.equal(m.rateBps(5000), 0);
  });
});

describe('FairnessAnalyzer', () => {
  const config = buildScenario('per-device', { flowCount: 4 });

  const feed = (analyzer, ratesBytesPer10ms) => {
    analyzer.reset(config);
    analyzer.recordCapacity(10e6, 0);
    config.flows.forEach((f) => analyzer.onFlowStarted({ flowId: f.id, hostId: f.srcNodeId, baseRttMs: 40 }, 0));
    for (let t = 0; t <= 3000; t += 10) config.flows.forEach((f, i) => analyzer.recordDelivery(f.id, ratesBytesPer10ms[i], t));
    return analyzer.computeMetrics(3000);
  };

  test('measures, never equalises: unequal deliveries give Jain < 1', { todo: TODO }, () => {
    const m = feed(new FairnessAnalyzer(), [3000, 1000, 1000, 1000]);
    assert.ok(m.jainIndexFlows < 0.9);
    assert.ok(m.perFlow[0].throughputBps > 2 * m.perFlow[1].throughputBps);
  });

  test('per-device fairness differs from per-connection fairness', { todo: TODO }, () => {
    const m = feed(new FairnessAnalyzer(), [1000, 1000, 1000, 1000]);
    assert.ok(m.jainIndexFlows > 0.99);
    assert.ok(m.jainIndexHosts < 0.9); // device A: 1 flow, device B: 3 flows
    assert.equal(m.activeHostCount, 2);
  });

  test('stopped flows leave the fair share', { todo: TODO }, () => {
    const a = new FairnessAnalyzer();
    feed(a, [1000, 1000, 1000, 1000]);
    a.onFlowStopped('F4', 3000);
    const m = a.computeMetrics(3001);
    assert.equal(m.activeFlowCount, 3);
    assert.ok(Math.abs(m.fairShareBps - 10e6 / 3) < 1);
    assert.equal(a.getHistory().length, 2);
  });
});
