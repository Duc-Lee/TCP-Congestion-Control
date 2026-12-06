/**
 * Static routing: for every (node, destination) the next LinkDirection.
 * OWNER: feature/network-simulator
 * shared/topology.js#findPath (BFS) is available as a starting point.
 */
import { NotImplementedError } from '../shared/interfaces.js';

/**
 * @param {import('../shared/types.js').NetworkConfig['topology']} topology
 * @returns {Map<string, Map<string, {linkId: string, nextNodeId: string}>>} nodeId -> dstNodeId -> next hop
 */
export function computeRoutes(topology) {
  // TODO(network)
  throw new NotImplementedError('computeRoutes');
}
