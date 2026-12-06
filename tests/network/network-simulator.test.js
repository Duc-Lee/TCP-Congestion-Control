/**
 * NetworkSimulator driven by MockTcpSender (no controller needed).
 * OWNER: feature/network-simulator
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { NetworkSimulator } from '../../src/network/index.js';
import { MockTcpSender, runMiniSimulation } from '../../src/shared/mocks/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';
import { DropReason } from '../../src/shared/constants.js';

const TODO = 'feature/network-simulator';
const run = (config, untilMs = 10_000) =>
  runMiniSimulation({ config, network: new NetworkSimulator(), createSender: (f) => new MockTcpSender(f), untilMs });

describe('NetworkSimulator', () => {
  test('one flow: ACKs come back and the bottleneck is well used', { todo: TODO }, () => {
    const { senders, fairness } = run(buildScenario('single-flow'));
    assert.ok(senders.get('F1').getState().sndUna > 1000);
    assert.ok(fairness.getHistory().at(-1).utilization > 0.7);
  });

  test('a tiny buffer causes BUFFER_OVERFLOW drops at R1', { todo: TODO }, () => {
    const { drops } = run(buildScenario('buffer-size', { flowCount: 2, bufferPreset: 'tiny' }));
    assert.ok(drops.some((d) => d.info.reason === DropReason.BUFFER_OVERFLOW && d.info.nodeId === 'R1'));
  });

  test('random loss produces RANDOM_LOSS drops', { todo: TODO }, () => {
    const { drops } = run(buildScenario('loss-retransmission', { flowCount: 1 }));
    assert.ok(drops.some((d) => d.info.reason === DropReason.RANDOM_LOSS));
  });

  test('base RTT matches the configured RTT when the queue is empty', { todo: TODO }, () => {
    const config = buildScenario('different-rtt', { flowCount: 2, minRttMs: 30, maxRttMs: 120 });
    config.flows.forEach((f) => Object.assign(f, { initialCwnd: 1, rwnd: 1 })); // never queue
    const net = new NetworkSimulator();
    const { senders } = runMiniSimulation({ config, network: net, createSender: (f) => new MockTcpSender(f), untilMs: 1200 });
    // with rwnd = 1, one segment per RTT: ~1200/30 vs ~1200/120 segments
    const sent = [...senders.values()].map((s) => s.getState().sndUna);
    assert.ok(sent[0] > 3 * sent[1]);
  });
});
