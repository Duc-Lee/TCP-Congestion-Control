import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { MockController, MockNetwork, MockScheduler, MockTcpSender, runMiniSimulation } from '../../src/shared/mocks/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';
import { SimState, Topic } from '../../src/shared/constants.js';

describe('MockScheduler', () => {
  test('orders by time, FIFO on ties, supports cancel', () => {
    const s = new MockScheduler();
    const order = [];
    s.schedule(5, 'a', 'x');
    const b = s.schedule(1, 'b', 'x');
    s.schedule(5, 'c', 'x');
    s.schedule(1, 'd', 'x');
    s.cancel(b);
    s.runUntil(10, (e) => order.push(e.type));
    assert.deepEqual(order, ['d', 'a', 'c']);
    assert.equal(s.now(), 10);
  });
});

describe('MockNetwork + MockTcpSender (mini loop)', () => {
  test('a single flow fills the bottleneck and reacts to loss', () => {
    const config = buildScenario('single-flow');
    const { senders, fairness, drops } = runMiniSimulation({
      config, network: new MockNetwork(), createSender: (f) => new MockTcpSender(f), untilMs: 10_000,
    });
    const last = fairness.getHistory().at(-1);
    assert.ok(drops.length > 0, 'buffer overflow should happen');
    assert.ok(senders.get('F1').getState().fastRetransmits > 0);
    assert.ok(last.utilization > 0.7, `utilization ${last.utilization}`);
  });

  test('two equal-RTT flows end up reasonably fair', () => {
    const config = buildScenario('equal-rtt', { flowCount: 2, staggerMs: 0 });
    const { fairness } = runMiniSimulation({
      config, network: new MockNetwork(), createSender: (f) => new MockTcpSender(f), untilMs: 20_000,
    });
    assert.ok(fairness.getHistory().at(-1).jainIndexFlows > 0.9);
  });
});

describe('MockController', () => {
  test('lifecycle and snapshots', () => {
    const c = new MockController();
    const states = [];
    c.on(Topic.STATE_CHANGED, ({ state }) => states.push(state));
    c.configure(buildScenario('per-device', { flowCount: 4 }));
    const snap = c.runUntil(5_000);
    assert.equal(snap.time, 5_000);
    assert.equal(snap.connections.length, 4);
    assert.ok(snap.fairness.jainIndexHosts < snap.fairness.jainIndexFlows, 'device B should get more than device A');
    c.step();
    assert.equal(c.getState(), SimState.PAUSED);
    c.runUntil(1e9);
    assert.equal(c.getState(), SimState.FINISHED);
    assert.deepEqual(states, [SimState.PAUSED, SimState.FINISHED]);
  });
});
