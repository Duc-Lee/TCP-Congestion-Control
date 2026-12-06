/**
 * Acceptance tests for SimulationController, run with ALL OTHER MODULES MOCKED.
 * OWNER: feature/controller
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { SimulationController } from '../../src/controller/index.js';
import { MockFairnessAnalyzer, MockNetwork, MockTcpSender } from '../../src/shared/mocks/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';
import { SimState, Topic } from '../../src/shared/constants.js';
import { BOTTLENECK_LINK_ID } from '../../src/shared/config.js';
import { mbps } from '../../src/shared/units.js';

const TODO = 'feature/controller';
const deps = () => ({
  createNetwork: () => new MockNetwork(),
  createSender: (flow) => new MockTcpSender(flow),
  createFairness: () => new MockFairnessAnalyzer(),
});

describe('SimulationController (with mocks)', () => {
  test('requires its factories', () => {
    assert.throws(() => new SimulationController({}), TypeError);
  });

  test('configure() rejects an invalid config', () => {
    const c = new SimulationController(deps());
    assert.throws(() => c.configure({}), /Invalid NetworkConfig/);
  });

  test('runUntil produces a snapshot with every started flow', { todo: TODO }, () => {
    const c = new SimulationController(deps());
    c.configure(buildScenario('equal-rtt', { flowCount: 4, staggerMs: 1000 }));
    const snap = c.runUntil(2500);
    assert.equal(snap.time, 2500);
    assert.deepEqual(snap.connections.map((x) => x.flowId), ['F1', 'F2', 'F3']);
    assert.ok(snap.connections[0].cwnd > 1);
    assert.ok(snap.fairness);
  });

  test('flows stop at stopMs (join-leave scenario)', { todo: TODO }, () => {
    const c = new SimulationController(deps());
    const config = buildScenario('join-leave', { flowCount: 4 });
    c.configure(config);
    const leaver = config.flows.find((f) => f.stopMs !== null);
    const snap = c.runUntil(leaver.stopMs + 100);
    assert.equal(snap.connections.find((x) => x.flowId === leaver.id).active, false);
  });

  test('same seed => identical results', { todo: TODO }, () => {
    const run = () => {
      const c = new SimulationController(deps());
      c.configure(buildScenario('loss-retransmission', { flowCount: 2 }));
      return c.runUntil(5000).connections.map((x) => x.cwnd);
    };
    assert.deepEqual(run(), run());
  });

  test('step / reset / state transitions', { todo: TODO }, () => {
    const c = new SimulationController(deps());
    const states = [];
    c.on(Topic.STATE_CHANGED, ({ state }) => states.push(state));
    c.configure(buildScenario('single-flow'));
    c.step(100);
    assert.equal(c.getSnapshot().time, 100);
    c.reset();
    assert.equal(c.getSnapshot().time, 0);
    assert.deepEqual(states, [SimState.PAUSED, SimState.IDLE]);
  });

  test('addFlow / removeFlow / updateLink at run time', { todo: TODO }, () => {
    const c = new SimulationController(deps());
    const config = buildScenario('single-flow');
    c.configure(config);
    c.runUntil(1000);
    c.addFlow({ ...config.flows[0], id: 'F9' });
    c.updateLink(BOTTLENECK_LINK_ID, { bandwidthBps: mbps(5) });
    c.runUntil(3000);
    c.removeFlow('F1');
    const snap = c.runUntil(3100);
    assert.equal(snap.connections.find((x) => x.flowId === 'F9').active, true);
    assert.equal(snap.connections.find((x) => x.flowId === 'F1').active, false);
  });
});
