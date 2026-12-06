/**
 * Every implementation (real starter or mock) must expose the full interface.
 * These pass from day one; behaviour is tested in each module's own tests.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CongestionControlAlgorithm, FairnessAnalyzerInterface, missingMembers, NetworkModel, NotImplementedError,
  SchedulerPort, SimulationControllerAPI, TcpSenderInterface, ViewInterface, assertImplements,
} from '../../src/shared/interfaces.js';
import { MockController, MockFairnessAnalyzer, MockNetwork, MockScheduler, MockTcpSender } from '../../src/shared/mocks/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';
import { EventScheduler, SimulationController } from '../../src/controller/index.js';
import { TcpReno, TcpSender } from '../../src/congestion/index.js';
import { FairnessAnalyzer } from '../../src/fairness/index.js';
import { NetworkSimulator } from '../../src/network/index.js';
import { CARDS } from '../../src/visualization/app.js';

const flow = buildScenario('single-flow').flows[0];
const controllerDeps = { createNetwork: () => new MockNetwork(), createSender: (f) => new MockTcpSender(f), createFairness: () => new MockFairnessAnalyzer() };

const cases = [
  ['MockScheduler', () => new MockScheduler(), SchedulerPort],
  ['EventScheduler', () => new EventScheduler(), SchedulerPort],
  ['MockTcpSender', () => new MockTcpSender(flow), TcpSenderInterface],
  ['TcpSender', () => new TcpSender(flow), TcpSenderInterface],
  ['TcpReno', () => new TcpReno(), CongestionControlAlgorithm],
  ['MockNetwork', () => new MockNetwork(), NetworkModel],
  ['NetworkSimulator', () => new NetworkSimulator(), NetworkModel],
  ['MockFairnessAnalyzer', () => new MockFairnessAnalyzer(), FairnessAnalyzerInterface],
  ['FairnessAnalyzer', () => new FairnessAnalyzer(), FairnessAnalyzerInterface],
  ['MockController', () => new MockController(), SimulationControllerAPI],
  ['SimulationController', () => new SimulationController(controllerDeps), SimulationControllerAPI],
  ...CARDS.map((c) => [`view:${c.id}`, c.create, ViewInterface]),
];

describe('interface contracts', () => {
  for (const [name, create, Iface] of cases) {
    test(`${name} implements ${Iface.name}`, () => {
      assert.deepEqual(missingMembers(create(), Iface), []);
    });
  }

  test('assertImplements reports what is missing', () => {
    class Half extends NetworkModel { build() {} }
    assert.throws(() => assertImplements(new Half(), NetworkModel), /missing attachFlow\(\)/);
  });

  test('un-overridden interface methods throw NotImplementedError', () => {
    assert.throws(() => new NetworkModel().build(), NotImplementedError);
  });
});
