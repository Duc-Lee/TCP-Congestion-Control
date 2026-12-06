/** OWNER: feature/fairness — remove `todo` as each formula passes. */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { aimdPhasePoint, fairShareBps, jainIndex, mathisThroughputBps, maxMinRatio, utilization } from '../../src/fairness/metrics.js';

const TODO = 'feature/fairness';
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

describe('jainIndex', () => {
  test('equal allocation = 1', { todo: TODO }, () => close(jainIndex([5, 5, 5, 5]), 1));
  test('one flow takes all = 1/n', { todo: TODO }, () => close(jainIndex([8, 0, 0, 0]), 0.25));
  test('hand-computed example', { todo: TODO }, () => close(jainIndex([1, 2, 3]), 36 / 42));
  test('scale invariant', { todo: TODO }, () => close(jainIndex([1, 2, 3]), jainIndex([10, 20, 30])));
  test('empty or all-zero = null', { todo: TODO }, () => {
    assert.equal(jainIndex([]), null);
    assert.equal(jainIndex([0, 0]), null);
  });
});

describe('other metrics', () => {
  test('fairShareBps', { todo: TODO }, () => {
    assert.equal(fairShareBps(10e6, 4), 2.5e6);
    assert.equal(fairShareBps(10e6, 0), 0);
  });
  test('utilization', { todo: TODO }, () => close(utilization(7.5e6, 10e6), 0.75));
  test('maxMinRatio', { todo: TODO }, () => {
    assert.equal(maxMinRatio([2, 4, 8]), 4);
    assert.equal(maxMinRatio([0, 1]), Infinity);
  });
  test('aimdPhasePoint', { todo: TODO }, () => {
    const p = aimdPhasePoint(3, 5, 10);
    close(p.fairnessDistance, 2 / Math.SQRT2);
    close(p.efficiencyDistance, -2 / Math.SQRT2);
  });
  test('mathisThroughputBps', { todo: TODO }, () => {
    // MSS 1500 B, RTT 100 ms, p = 1%: 120 kbps * 1.2247 / 0.1 ≈ 1.47 Mbps
    close(mathisThroughputBps(1500, 100, 0.01), (1500 * 8 / 0.1) * Math.sqrt(1.5) / 0.1, 1e-3);
  });
});
