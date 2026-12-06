/**
 * The eight required experiment scenarios. Each `build(options)` returns a
 * NetworkConfig; the UI shows `params` as form fields.
 *
 * Common options (all scenarios): flowCount, bottleneckMbps, bottleneckDelayMs,
 * bufferPackets, lossRate, durationMs, seed. Scenario-specific options are
 * listed in its `params`.
 */
import { createDumbbellConfig, DEFAULT_BOTTLENECK, DEFAULT_SIMULATION, BOTTLENECK_LINK_ID, DEFAULT_TCP } from './config.js';
import { SUPPORTED_FLOW_COUNTS, TimelineAction } from './constants.js';
import { bdpPackets, mbps } from './units.js';

/**
 * @typedef {Object} ScenarioParam
 * @property {string} key
 * @property {string} label
 * @property {'number'|'select'} type
 * @property {any} default
 * @property {{value:any,label:string}[]} [options]
 * @property {number} [min]
 * @property {number} [max]
 * @property {number} [step]
 */

/** Parameters every scenario accepts. */
export const COMMON_PARAMS = Object.freeze([
  { key: 'bottleneckMbps', label: 'Bottleneck bandwidth (Mbps)', type: 'number', default: DEFAULT_BOTTLENECK.bandwidthBps / 1e6, min: 0.5, max: 1000, step: 0.5 },
  { key: 'bottleneckDelayMs', label: 'Bottleneck delay (ms)', type: 'number', default: DEFAULT_BOTTLENECK.propDelayMs, min: 0, max: 200, step: 1 },
  { key: 'bufferPackets', label: 'Router buffer (packets)', type: 'number', default: DEFAULT_BOTTLENECK.bufferPackets, min: 1, max: 2000, step: 1 },
  { key: 'lossRate', label: 'Random loss rate', type: 'number', default: 0, min: 0, max: 0.2, step: 0.001 },
  { key: 'durationMs', label: 'Duration (ms)', type: 'number', default: DEFAULT_SIMULATION.durationMs, min: 1000, max: 600_000, step: 1000 },
  { key: 'seed', label: 'Random seed', type: 'number', default: DEFAULT_SIMULATION.seed, min: 1, max: 1e9, step: 1 },
]);

const flowCountParam = (counts, def) => ({
  key: 'flowCount',
  label: 'TCP connections',
  type: 'select',
  default: def,
  options: counts.map((n) => ({ value: n, label: String(n) })),
});

/** Turn resolved options into the bottleneck/simulation parts of createDumbbellConfig. */
function common(o) {
  return {
    bottleneck: {
      bandwidthBps: mbps(o.bottleneckMbps),
      propDelayMs: o.bottleneckDelayMs,
      bufferPackets: o.bufferPackets,
      lossRate: o.lossRate,
    },
    simulation: { durationMs: o.durationMs, seed: o.seed },
  };
}

const minRtt = (o) => 2 * (o.bottleneckDelayMs + 1) + 2;
const sameRttHosts = (n, rttMs) => Array.from({ length: n }, () => ({ rttMs }));
const range = (n) => Array.from({ length: n }, (_, i) => i);

export const SCENARIOS = Object.freeze([
  {
    id: 'single-flow',
    title: '1. Single TCP connection',
    description: 'One Reno flow over the bottleneck: slow start, the first loss, then the AIMD sawtooth.',
    params: [flowCountParam([1], 1)],
    build: (o) =>
      createDumbbellConfig({
        scenarioId: 'single-flow', title: '1. Single TCP connection', ...common(o),
        hosts: [{ rttMs: Math.max(40, minRtt(o)) }],
        flows: [{ host: 0 }],
      }),
  },
  {
    id: 'equal-rtt',
    title: '2. Connections with identical RTTs',
    description: 'N flows with the same RTT start a few seconds apart; AIMD should converge to equal shares.',
    params: [
      flowCountParam([2, 4, 8], 2),
      { key: 'staggerMs', label: 'Start interval (ms)', type: 'number', default: 3000, min: 0, max: 30_000, step: 500 },
    ],
    build: (o) =>
      createDumbbellConfig({
        scenarioId: 'equal-rtt', title: '2. Connections with identical RTTs', ...common(o),
        hosts: sameRttHosts(o.flowCount, Math.max(40, minRtt(o))),
        flows: range(o.flowCount).map((i) => ({ host: i, startMs: i * o.staggerMs })),
      }),
  },
  {
    id: 'different-rtt',
    title: '3. Connections with different RTTs',
    description: 'RTTs spread between min and max: Reno favours short-RTT flows (throughput ~ 1/RTT).',
    params: [
      flowCountParam([2, 4, 8], 2),
      { key: 'minRttMs', label: 'Shortest RTT (ms)', type: 'number', default: 30, min: 22, max: 500, step: 1 },
      { key: 'maxRttMs', label: 'Longest RTT (ms)', type: 'number', default: 200, min: 22, max: 1000, step: 1 },
    ],
    build: (o) => {
      const lo = Math.max(o.minRttMs, minRtt(o));
      const hi = Math.max(o.maxRttMs, lo);
      const rtt = (i) => (o.flowCount === 1 ? lo : lo + ((hi - lo) * i) / (o.flowCount - 1));
      return createDumbbellConfig({
        scenarioId: 'different-rtt', title: '3. Connections with different RTTs', ...common(o),
        hosts: range(o.flowCount).map((i) => ({ rttMs: Math.round(rtt(i)) })),
        flows: range(o.flowCount).map((i) => ({ host: i })),
      });
    },
  },
  {
    id: 'join-leave',
    title: '4. Connections joining and leaving',
    description: 'Flows join one by one, then the first ones leave; shares re-converge after every change.',
    params: [
      flowCountParam([2, 4, 8], 4),
      { key: 'joinIntervalMs', label: 'Join interval (ms)', type: 'number', default: 4000, min: 500, max: 30_000, step: 500 },
    ],
    build: (o) => {
      const lastJoin = (o.flowCount - 1) * o.joinIntervalMs;
      const leaveStart = lastJoin + (o.durationMs - lastJoin) / 3;
      const leavers = Math.floor(o.flowCount / 2);
      return createDumbbellConfig({
        scenarioId: 'join-leave', title: '4. Connections joining and leaving', ...common(o),
        hosts: sameRttHosts(o.flowCount, Math.max(40, minRtt(o))),
        flows: range(o.flowCount).map((i) => ({
          host: i,
          startMs: i * o.joinIntervalMs,
          stopMs: i < leavers ? Math.round(leaveStart + (i * (o.durationMs - leaveStart)) / (leavers + 1)) : null,
        })),
      });
    },
  },
  {
    id: 'loss-retransmission',
    title: '5. Packet loss and retransmission',
    description: 'Random loss on the bottleneck exercises fast retransmit, fast recovery and timeouts.',
    params: [flowCountParam([1, 2, 4, 8], 2)],
    defaults: { lossRate: 0.01, bufferPackets: 200 },
    build: (o) =>
      createDumbbellConfig({
        scenarioId: 'loss-retransmission', title: '5. Packet loss and retransmission', ...common(o),
        hosts: sameRttHosts(o.flowCount, Math.max(40, minRtt(o))),
        flows: range(o.flowCount).map((i) => ({ host: i })),
      }),
  },
  {
    id: 'bandwidth-change',
    title: '6. Bottleneck bandwidth changes',
    description: 'The bottleneck drops to a lower rate and later rises; watch cwnd and utilisation adapt.',
    params: [
      flowCountParam([1, 2, 4, 8], 2),
      { key: 'lowMbps', label: 'Reduced bandwidth (Mbps)', type: 'number', default: 4, min: 0.5, max: 1000, step: 0.5 },
      { key: 'highMbps', label: 'Increased bandwidth (Mbps)', type: 'number', default: 20, min: 0.5, max: 1000, step: 0.5 },
    ],
    build: (o) =>
      createDumbbellConfig({
        scenarioId: 'bandwidth-change', title: '6. Bottleneck bandwidth changes', ...common(o),
        hosts: sameRttHosts(o.flowCount, Math.max(40, minRtt(o))),
        flows: range(o.flowCount).map((i) => ({ host: i })),
        timeline: [
          { atMs: Math.round(o.durationMs / 3), action: TimelineAction.SET_LINK, linkId: BOTTLENECK_LINK_ID, changes: { bandwidthBps: mbps(o.lowMbps) }, note: `Bottleneck -> ${o.lowMbps} Mbps` },
          { atMs: Math.round((2 * o.durationMs) / 3), action: TimelineAction.SET_LINK, linkId: BOTTLENECK_LINK_ID, changes: { bandwidthBps: mbps(o.highMbps) }, note: `Bottleneck -> ${o.highMbps} Mbps` },
        ],
      }),
  },
  {
    id: 'buffer-size',
    title: '7. Router buffer capacity',
    description: 'Tiny, BDP-sized or bloated buffers: trade-off between utilisation, delay and loss.',
    params: [
      flowCountParam([1, 2, 4, 8], 2),
      {
        key: 'bufferPreset', label: 'Buffer preset', type: 'select', default: 'bdp',
        options: [
          { value: 'tiny', label: 'Tiny (5 packets)' },
          { value: 'bdp', label: '1 x BDP' },
          { value: 'bloated', label: 'Bloated (8 x BDP)' },
          { value: 'custom', label: 'Custom (use buffer field)' },
        ],
      },
    ],
    build: (o) => {
      const rttMs = Math.max(40, minRtt(o));
      const bdp = Math.max(1, Math.round(bdpPackets(mbps(o.bottleneckMbps), rttMs, DEFAULT_TCP.mssBytes)));
      const buffer = { tiny: 5, bdp, bloated: 8 * bdp, custom: o.bufferPackets }[o.bufferPreset] ?? bdp;
      return createDumbbellConfig({
        scenarioId: 'buffer-size', title: `7. Router buffer capacity (${buffer} packets)`, ...common({ ...o, bufferPackets: buffer }),
        hosts: sameRttHosts(o.flowCount, rttMs),
        flows: range(o.flowCount).map((i) => ({ host: i })),
      });
    },
  },
  {
    id: 'per-device',
    title: '8. Fairness per connection vs per device',
    description: 'Device A opens 1 connection, device B opens the rest. Per-flow fairness can look fine while devices are treated unequally.',
    params: [flowCountParam([2, 4, 8], 4)],
    build: (o) =>
      createDumbbellConfig({
        scenarioId: 'per-device', title: '8. Fairness per connection vs per device', ...common(o),
        hosts: [
          { rttMs: Math.max(40, minRtt(o)), label: 'Device A' },
          { rttMs: Math.max(40, minRtt(o)), label: 'Device B' },
        ],
        flows: range(o.flowCount).map((i) => ({ host: i === 0 ? 0 : 1 })),
      }),
  },
]);

export function getScenario(id) {
  const scenario = SCENARIOS.find((s) => s.id === id);
  if (!scenario) throw new Error(`Unknown scenario "${id}"`);
  return scenario;
}

/** Default value of every option a scenario accepts. */
export function defaultOptions(id) {
  const scenario = getScenario(id);
  const options = {};
  for (const p of [...COMMON_PARAMS, ...scenario.params]) options[p.key] = p.default;
  return { ...options, ...scenario.defaults };
}

/**
 * @param {string} id
 * @param {Record<string, any>} [overrides]
 * @returns {import('./types.js').NetworkConfig}
 */
export function buildScenario(id, overrides = {}) {
  const scenario = getScenario(id);
  const options = { ...defaultOptions(id), ...overrides };
  const allowed = scenario.params.find((p) => p.key === 'flowCount')?.options.map((x) => x.value) ?? SUPPORTED_FLOW_COUNTS;
  if (!allowed.includes(Number(options.flowCount))) {
    throw new RangeError(`Scenario ${id} supports flowCount ${allowed.join(', ')}, got ${options.flowCount}`);
  }
  options.flowCount = Number(options.flowCount);
  return scenario.build(options);
}
