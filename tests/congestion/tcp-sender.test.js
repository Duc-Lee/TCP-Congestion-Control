/**
 * TcpSender against MockNetwork (no controller needed).
 * OWNER: feature/congestion-control
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { TcpSender, createSender, listAlgorithms, createAlgorithm } from '../../src/congestion/index.js';
import { MockNetwork, runMiniSimulation } from '../../src/shared/mocks/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';
import { PacketKind, TimerAction } from '../../src/shared/constants.js';

const TODO = 'feature/congestion-control';
const flow = buildScenario('single-flow').flows[0];
const ack = (ackNo, now = 0) => ({ kind: PacketKind.ACK, flowId: flow.id, ackNo, rwnd: flow.rwnd, echoTimestamp: now - 40 });

describe('registry', () => {
  test('reno is registered; unknown names fail clearly', () => {
    assert.ok(listAlgorithms().includes('reno'));
    assert.equal(createAlgorithm('reno').name, 'reno');
    assert.throws(() => createAlgorithm('nope'), /Unknown congestion-control algorithm/);
  });
});

describe('TcpSender', () => {
  test('start sends the initial window and arms the timer', { todo: TODO }, () => {
    const out = new TcpSender({ ...flow, initialCwnd: 4 }).start(0);
    assert.deepEqual(out.segments.map((s) => s.seq), [0, 1, 2, 3]);
    assert.equal(out.timer.action, TimerAction.SET);
  });

  test('never exceeds min(cwnd, rwnd)', { todo: TODO }, () => {
    const out = new TcpSender({ ...flow, initialCwnd: 10, rwnd: 3 }).start(0);
    assert.equal(out.segments.length, 3);
  });

  test('three duplicate ACKs trigger one fast retransmit of sndUna', { todo: TODO }, () => {
    const sender = new TcpSender({ ...flow, initialCwnd: 8 });
    sender.start(0);
    sender.onAck(ack(1, 40), 40);
    const outs = [2, 3, 4].map((t) => sender.onAck(ack(1, 40 + t), 40 + t));
    assert.deepEqual(outs[2].segments[0], { seq: 1, isRetransmit: true });
    assert.equal(sender.getState().fastRetransmits, 1);
  });

  test('full Reno over MockNetwork: sawtooth, high utilisation', { todo: TODO }, () => {
    const { senders, fairness } = runMiniSimulation({
      config: buildScenario('single-flow'), network: new MockNetwork(), createSender, untilMs: 15_000,
    });
    const state = senders.get('F1').getState();
    assert.ok(state.fastRetransmits > 0);
    assert.ok(fairness.getHistory().at(-1).utilization > 0.8);
  });
});
