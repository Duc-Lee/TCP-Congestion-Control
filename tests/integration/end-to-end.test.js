/**
 * Whole-system tests through the composition root (no browser).
 * The `todo` ones become real as modules are merged — see docs/INTEGRATION.md.
 * OWNER: integration (feature/controller)
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createSimulation } from '../../src/composition.js';
import { resolveImplementations, DEFAULT_IMPLEMENTATIONS } from '../../src/integration.config.js';
import { SCENARIOS, buildScenario, defaultOptions } from '../../src/shared/scenarios.js';

const ALL_REAL = { controller: 'real', network: 'real', congestion: 'real', fairness: 'real' };

describe('integration config', () => {
  test('URL overrides', () => {
    assert.deepEqual(resolveImplementations(''), DEFAULT_IMPLEMENTATIONS);
    assert.deepEqual(resolveImplementations('?real=all'), ALL_REAL);
    assert.deepEqual(resolveImplementations('?real=all&mock=fairness'), { ...ALL_REAL, fairness: 'mock' });
    assert.equal(resolveImplementations('?real=controller').network, 'mock');
  });
});

/** Run each scenario for a few seconds and check basic invariants. */
function smoke(impl) {
  for (const scenario of SCENARIOS) {
    const sim = createSimulation(impl);
    sim.configure(buildScenario(scenario.id, { ...defaultOptions(scenario.id), durationMs: 6000 }));
    const snap = sim.runUntil(6000);
    assert.equal(snap.time, 6000, scenario.id);
    assert.ok(snap.connections.length > 0, scenario.id);
    for (const c of snap.connections) assert.ok(c.cwnd >= 1 && Number.isFinite(c.cwnd), `${scenario.id} ${c.flowId} cwnd`);
    if (snap.fairness?.jainIndexFlows != null) {
      const n = snap.fairness.activeFlowCount;
      assert.ok(snap.fairness.jainIndexFlows >= 1 / n - 1e-9 && snap.fairness.jainIndexFlows <= 1 + 1e-9, scenario.id);
    }
  }
}

describe('end to end', () => {
  test('mock controller runs every scenario', () => smoke(DEFAULT_IMPLEMENTATIONS));
  test('real controller + mock modules', { todo: 'controller' }, () => smoke({ ...DEFAULT_IMPLEMENTATIONS, controller: 'real' }));
  test('real controller + real congestion', { todo: 'controller, congestion' }, () => smoke({ ...DEFAULT_IMPLEMENTATIONS, controller: 'real', congestion: 'real' }));
  test('real controller + real network', { todo: 'controller, network' }, () => smoke({ ...DEFAULT_IMPLEMENTATIONS, controller: 'real', network: 'real' }));
  test('all modules real', { todo: 'all modules' }, () => smoke(ALL_REAL));
});
