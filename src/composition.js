/**
 * Composition root: builds a controller from a mock/real choice per module.
 * No DOM access, so headless integration tests use it too.
 * OWNER: integration (feature/controller)
 */
import { createSender } from './congestion/index.js';
import { SimulationController } from './controller/index.js';
import { FairnessAnalyzer } from './fairness/index.js';
import { NetworkSimulator } from './network/index.js';
import { MockController, MockFairnessAnalyzer, MockNetwork, MockTcpSender } from './shared/mocks/index.js';
import { DEFAULT_IMPLEMENTATIONS } from './integration.config.js';

/**
 * @param {Record<string,'mock'|'real'>} [impl]
 * @param {object} [extraDeps] e.g. { driverEnv } for tests
 * @returns {import('./shared/interfaces.js').SimulationControllerAPI}
 */
export function createSimulation(impl = DEFAULT_IMPLEMENTATIONS, extraDeps = {}) {
  if (impl.controller !== 'real') return new MockController();
  return new SimulationController({
    createNetwork: () => (impl.network === 'real' ? new NetworkSimulator() : new MockNetwork()),
    createSender: (flow) => (impl.congestion === 'real' ? createSender(flow) : new MockTcpSender(flow)),
    createFairness: () => (impl.fairness === 'real' ? new FairnessAnalyzer() : new MockFairnessAnalyzer()),
    ...extraDeps,
  });
}
