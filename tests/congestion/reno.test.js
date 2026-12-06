/**
 * Acceptance tests for TcpReno window arithmetic. Remove `todo` when passing.
 * OWNER: feature/congestion-control
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { TcpReno } from '../../src/congestion/reno.js';
import { CongestionPhase } from '../../src/shared/constants.js';
import { buildScenario } from '../../src/shared/scenarios.js';

const TODO = 'feature/congestion-control';
const flow = buildScenario('single-flow').flows[0];
const fresh = (over = {}) => {
  const reno = new TcpReno();
  const cc = { cwnd: 0, ssthresh: 0, phase: null, flightSize: 0, rwnd: 1000, recover: -1 };
  reno.init(cc, flow);
  return { reno, cc: Object.assign(cc, over) };
};

describe('TcpReno', () => {
  test('init uses the flow settings', () => {
    const { cc } = fresh();
    assert.equal(cc.cwnd, flow.initialCwnd);
    assert.equal(cc.ssthresh, flow.initialSsthresh);
    assert.equal(cc.phase, CongestionPhase.SLOW_START);
  });

  test('slow start: +1 per acked segment', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 4, ssthresh: 64 });
    reno.onNewAck(cc, { ackedSegments: 4, rttSampleMs: 40, now: 0 });
    assert.equal(cc.cwnd, 8);
  });

  test('switches to congestion avoidance at ssthresh', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 15, ssthresh: 16 });
    reno.onNewAck(cc, { ackedSegments: 1, rttSampleMs: 40, now: 0 });
    assert.equal(cc.phase, CongestionPhase.CONGESTION_AVOIDANCE);
  });

  test('congestion avoidance: about +1 segment per RTT', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 10, ssthresh: 5, phase: CongestionPhase.CONGESTION_AVOIDANCE });
    for (let i = 0; i < 10; i++) reno.onNewAck(cc, { ackedSegments: 1, rttSampleMs: 40, now: 0 });
    assert.ok(Math.abs(cc.cwnd - 11) < 0.05, `cwnd ${cc.cwnd}`);
  });

  test('3rd duplicate ACK: fast retransmit, ssthresh = flight/2, cwnd = ssthresh + 3', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 20, ssthresh: 64, flightSize: 20, phase: CongestionPhase.CONGESTION_AVOIDANCE });
    assert.equal(reno.onDuplicateAck(cc, { dupAckCount: 1, now: 0 }).fastRetransmit, false);
    assert.equal(reno.onDuplicateAck(cc, { dupAckCount: 2, now: 0 }).fastRetransmit, false);
    assert.equal(reno.onDuplicateAck(cc, { dupAckCount: 3, now: 0 }).fastRetransmit, true);
    assert.equal(cc.ssthresh, 10);
    assert.equal(cc.cwnd, 13);
    assert.equal(cc.phase, CongestionPhase.FAST_RECOVERY);
  });

  test('fast recovery: inflate on more dup ACKs, deflate on new ACK', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 13, ssthresh: 10, flightSize: 20, phase: CongestionPhase.FAST_RECOVERY });
    reno.onDuplicateAck(cc, { dupAckCount: 4, now: 0 });
    assert.equal(cc.cwnd, 14);
    reno.onRecoveryAck(cc, { ackedSegments: 20, partial: false, now: 0 });
    assert.equal(cc.cwnd, 10);
    assert.equal(cc.phase, CongestionPhase.CONGESTION_AVOIDANCE);
  });

  test('timeout: ssthresh = flight/2 (min 2), cwnd = 1, slow start', { todo: TODO }, () => {
    const { reno, cc } = fresh({ cwnd: 3, ssthresh: 64, flightSize: 3, phase: CongestionPhase.CONGESTION_AVOIDANCE });
    reno.onTimeout(cc, { now: 0 });
    assert.equal(cc.ssthresh, 2);
    assert.equal(cc.cwnd, 1);
    assert.equal(cc.phase, CongestionPhase.SLOW_START);
  });
});
