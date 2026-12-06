/**
 * Read-only helpers over NetworkConfig.topology. Used by config validation,
 * mocks and (optionally) the network module's routing.
 */

/**
 * Shortest path by hop count (BFS).
 * @param {import('./types.js').NetworkConfig['topology']} topology
 * @param {string} srcNodeId
 * @param {string} dstNodeId
 * @returns {{nodes: string[], links: import('./types.js').LinkConfig[]} | null}
 */
export function findPath(topology, srcNodeId, dstNodeId) {
  const adjacency = new Map();
  for (const link of topology.links) {
    if (!adjacency.has(link.a)) adjacency.set(link.a, []);
    if (!adjacency.has(link.b)) adjacency.set(link.b, []);
    adjacency.get(link.a).push({ next: link.b, link });
    adjacency.get(link.b).push({ next: link.a, link });
  }
  const previous = new Map([[srcNodeId, null]]);
  const queue = [srcNodeId];
  while (queue.length > 0) {
    const node = queue.shift();
    if (node === dstNodeId) break;
    for (const { next, link } of adjacency.get(node) ?? []) {
      if (!previous.has(next)) {
        previous.set(next, { node, link });
        queue.push(next);
      }
    }
  }
  if (!previous.has(dstNodeId)) return null;
  const nodes = [dstNodeId];
  const links = [];
  for (let step = previous.get(dstNodeId); step; step = previous.get(step.node)) {
    nodes.unshift(step.node);
    links.unshift(step.link);
  }
  return { nodes, links };
}

/** Round-trip propagation delay of a flow's path (no queuing, no transmission). */
export function baseRttMs(topology, flow) {
  const path = findPath(topology, flow.srcNodeId, flow.dstNodeId);
  return path ? 2 * path.links.reduce((sum, l) => sum + l.propDelayMs, 0) : null;
}

export function getLink(topology, linkId) {
  return topology.links.find((l) => l.id === linkId) ?? null;
}
