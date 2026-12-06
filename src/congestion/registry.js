/**
 * Registry of congestion-control algorithms. To add one later (e.g. CUBIC):
 *   1. create cubic.js with `class TcpCubic extends CongestionControlAlgorithm`
 *   2. registerAlgorithm('cubic', () => new TcpCubic())
 *   3. set FlowConfig.algorithm = 'cubic'
 * Nothing else in the project needs to change.
 * OWNER: feature/congestion-control
 */
import { assertImplements, CongestionControlAlgorithm } from '../shared/interfaces.js';
import { TcpReno } from './reno.js';

const factories = new Map();

/** @param {string} name @param {() => CongestionControlAlgorithm} factory */
export function registerAlgorithm(name, factory) {
  factories.set(name, factory);
}

/** @returns {CongestionControlAlgorithm} a new instance (one per connection) */
export function createAlgorithm(name) {
  const factory = factories.get(name);
  if (!factory) throw new Error(`Unknown congestion-control algorithm "${name}". Known: ${listAlgorithms().join(', ')}`);
  return assertImplements(factory(), CongestionControlAlgorithm, name);
}

export function listAlgorithms() {
  return [...factories.keys()];
}

registerAlgorithm('reno', () => new TcpReno());
