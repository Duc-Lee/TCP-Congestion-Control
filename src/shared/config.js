/**
 * Default parameters, a builder for the dumbbell topology used by all
 * scenarios, and validation. Every module receives a NetworkConfig built here.
 */
import { NodeType, SCHEMA_VERSION, TimelineAction } from './constants.js';
import { findPath } from './topology.js';
import { mbps } from './units.js';

export const DEFAULT_SIMULATION = Object.freeze({
  durationMs: 30_000,
  seed: 42,
  snapshotIntervalMs: 50,
  metricsIntervalMs: 200,
  throughputWindowMs: 1_000,
  speed: 1,
});

export const DEFAULT_TCP = Object.freeze({
  algorithm: 'reno',
  mssBytes: 1500,
  ackBytes: 40,
  initialCwnd: 1,
  initialSsthresh: 64,
  rwnd: 256,
});

export const DEFAULT_BOTTLENECK = Object.freeze({
  bandwidthBps: mbps(10),
  propDelayMs: 10,
  bufferPackets: 40,
  lossRate: 0,
});

export const DEFAULT_ACCESS = Object.freeze({
  bandwidthBps: mbps(100),
  bufferPackets: 1000,
  receiverDelayMs: 1,
});

/** Display colours for flows F1..F8 (repeats after 8). */
export const FLOW_COLORS = Object.freeze([
  '#4e79a7', '#f28e2b', '#e15759', '#59a14f', '#b07aa1', '#76b7b2', '#edc948', '#9c755f',
]);

export const BOTTLENECK_LINK_ID = 'BOTTLENECK';

/**
 * Build a dumbbell:  S_i --access_i-- R1 ==BOTTLENECK== R2 --D_i-- D_i
 * Each sender host S_i has its own receiver D_i. The sender access delay is
 * chosen so the host's base RTT equals hosts[i].rttMs.
 *
 * @param {Object} o
 * @param {string} o.scenarioId
 * @param {string} o.title
 * @param {{rttMs: number, label?: string}[]} o.hosts        one entry per sending device
 * @param {{host: number, startMs?: number, stopMs?: number|null}[]} o.flows   host = index into hosts
 * @param {Partial<typeof DEFAULT_BOTTLENECK>} [o.bottleneck]
 * @param {Partial<typeof DEFAULT_ACCESS>} [o.access]
 * @param {Partial<typeof DEFAULT_TCP>} [o.tcp]
 * @param {Partial<typeof DEFAULT_SIMULATION>} [o.simulation]
 * @param {import('./types.js').TimelineEntry[]} [o.timeline]
 * @returns {import('./types.js').NetworkConfig}
 */
export function createDumbbellConfig(o) {
  const bottleneck = { ...DEFAULT_BOTTLENECK, ...o.bottleneck };
  const access = { ...DEFAULT_ACCESS, ...o.access };
  const tcp = { ...DEFAULT_TCP, ...o.tcp };
  const simulation = { ...DEFAULT_SIMULATION, ...o.simulation };

  const nodes = [
    { id: 'R1', type: NodeType.ROUTER, label: 'Router 1', position: { x: 0.38, y: 0.5 } },
    { id: 'R2', type: NodeType.ROUTER, label: 'Router 2', position: { x: 0.62, y: 0.5 } },
  ];
  const links = [{ id: BOTTLENECK_LINK_ID, a: 'R1', b: 'R2', ...pickLink(bottleneck) }];

  o.hosts.forEach((host, i) => {
    const n = i + 1;
    const y = o.hosts.length === 1 ? 0.5 : 0.1 + (0.8 * i) / (o.hosts.length - 1);
    const senderDelay = host.rttMs / 2 - bottleneck.propDelayMs - access.receiverDelayMs;
    if (senderDelay < 0) {
      throw new RangeError(
        `Host ${n}: rttMs ${host.rttMs} is below the minimum ` +
          `${2 * (bottleneck.propDelayMs + access.receiverDelayMs)} ms for this bottleneck`,
      );
    }
    nodes.push({ id: `S${n}`, type: NodeType.HOST, label: host.label ?? `Sender ${n}`, position: { x: 0.08, y } });
    nodes.push({ id: `D${n}`, type: NodeType.HOST, label: `Receiver ${n}`, position: { x: 0.92, y } });
    links.push({
      id: `L-S${n}`, a: `S${n}`, b: 'R1',
      bandwidthBps: access.bandwidthBps, propDelayMs: senderDelay, bufferPackets: access.bufferPackets, lossRate: 0,
    });
    links.push({
      id: `L-D${n}`, a: 'R2', b: `D${n}`,
      bandwidthBps: access.bandwidthBps, propDelayMs: access.receiverDelayMs, bufferPackets: access.bufferPackets, lossRate: 0,
    });
  });

  const flows = o.flows.map((f, i) => ({
    id: `F${i + 1}`,
    label: `Flow ${i + 1} (S${f.host + 1})`,
    srcNodeId: `S${f.host + 1}`,
    dstNodeId: `D${f.host + 1}`,
    startMs: f.startMs ?? 0,
    stopMs: f.stopMs ?? null,
    targetRttMs: o.hosts[f.host].rttMs,
    color: FLOW_COLORS[i % FLOW_COLORS.length],
    ...tcp,
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    scenarioId: o.scenarioId,
    title: o.title,
    simulation,
    topology: { nodes, links, bottleneckLinkId: BOTTLENECK_LINK_ID },
    flows,
    timeline: o.timeline ?? [],
  };
}

function pickLink({ bandwidthBps, propDelayMs, bufferPackets, lossRate }) {
  return { bandwidthBps, propDelayMs, bufferPackets, lossRate };
}

/** Deep copy (configs are plain JSON data). */
export function cloneConfig(config) {
  return JSON.parse(JSON.stringify(config));
}

/**
 * @param {import('./types.js').NetworkConfig} config
 * @returns {string[]} human-readable problems; empty when valid
 */
export function validateConfig(config) {
  const errors = [];
  const err = (m) => errors.push(m);
  if (!config || typeof config !== 'object') return ['config must be an object'];
  if (config.schemaVersion !== SCHEMA_VERSION) err(`schemaVersion must be ${SCHEMA_VERSION}`);

  const sim = config.simulation ?? {};
  for (const key of Object.keys(DEFAULT_SIMULATION)) {
    if (!(Number.isFinite(sim[key]) && sim[key] > 0)) err(`simulation.${key} must be a positive number`);
  }

  const { nodes = [], links = [], bottleneckLinkId } = config.topology ?? {};
  const nodeIds = new Set();
  for (const node of nodes) {
    if (nodeIds.has(node.id)) err(`duplicate node id ${node.id}`);
    nodeIds.add(node.id);
    if (!Object.values(NodeType).includes(node.type)) err(`node ${node.id}: unknown type ${node.type}`);
  }
  const linkIds = new Set();
  for (const link of links) {
    if (linkIds.has(link.id)) err(`duplicate link id ${link.id}`);
    linkIds.add(link.id);
    if (!nodeIds.has(link.a) || !nodeIds.has(link.b)) err(`link ${link.id}: unknown endpoint`);
    if (!(link.bandwidthBps > 0)) err(`link ${link.id}: bandwidthBps must be > 0`);
    if (!(link.propDelayMs >= 0)) err(`link ${link.id}: propDelayMs must be >= 0`);
    if (!(Number.isInteger(link.bufferPackets) && link.bufferPackets >= 1)) err(`link ${link.id}: bufferPackets must be an integer >= 1`);
    if (link.lossRate !== undefined && !(link.lossRate >= 0 && link.lossRate < 1)) err(`link ${link.id}: lossRate must be in [0,1)`);
  }
  if (!linkIds.has(bottleneckLinkId)) err(`bottleneckLinkId ${bottleneckLinkId} is not a link`);

  const hosts = new Set(nodes.filter((n) => n.type === NodeType.HOST).map((n) => n.id));
  const flowIds = new Set();
  const checkFlow = (flow, where) => {
    if (flowIds.has(flow.id)) err(`${where}: duplicate flow id ${flow.id}`);
    flowIds.add(flow.id);
    if (!hosts.has(flow.srcNodeId) || !hosts.has(flow.dstNodeId)) err(`${where}: src/dst must be host nodes`);
    else if (!findPath(config.topology, flow.srcNodeId, flow.dstNodeId)) err(`${where}: no path from src to dst`);
    for (const key of ['mssBytes', 'ackBytes', 'initialCwnd', 'initialSsthresh', 'rwnd']) {
      if (!(flow[key] > 0)) err(`${where}: ${key} must be > 0`);
    }
    if (!(flow.startMs >= 0)) err(`${where}: startMs must be >= 0`);
    if (flow.stopMs !== null && !(flow.stopMs > flow.startMs)) err(`${where}: stopMs must be null or > startMs`);
    if (typeof flow.algorithm !== 'string') err(`${where}: algorithm must be a string`);
  };
  (config.flows ?? []).forEach((f) => checkFlow(f, `flow ${f.id}`));

  for (const [i, entry] of (config.timeline ?? []).entries()) {
    const where = `timeline[${i}]`;
    if (!(entry.atMs >= 0)) err(`${where}: atMs must be >= 0`);
    if (entry.action === TimelineAction.SET_LINK) {
      if (!linkIds.has(entry.linkId)) err(`${where}: unknown linkId ${entry.linkId}`);
    } else if (entry.action === TimelineAction.ADD_FLOW) {
      if (!entry.flow) err(`${where}: ADD_FLOW needs flow`);
      else checkFlow(entry.flow, where);
    } else if (entry.action === TimelineAction.REMOVE_FLOW) {
      if (!flowIds.has(entry.flowId)) err(`${where}: unknown flowId ${entry.flowId}`);
    } else {
      err(`${where}: unknown action ${entry.action}`);
    }
  }
  return errors;
}

/** Throw a single error listing every problem. */
export function assertValidConfig(config) {
  const errors = validateConfig(config);
  if (errors.length > 0) throw new Error(`Invalid NetworkConfig:\n  - ${errors.join('\n  - ')}`);
  return config;
}
