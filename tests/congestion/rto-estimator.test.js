/** OWNER: feature/congestion-control */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { RtoEstimator } from '../../src/congestion/rto-estimator.js';

const TODO = 'feature/congestion-control';

test('first sample: SRTT = R, RTTVAR = R/2, RTO = SRTT + 4·RTTVAR', { todo: TODO }, () => {
  const rto = new RtoEstimator({ minRtoMs: 0 });
  rto.onRttSample(100);
  assert.equal(rto.srttMs, 100);
  assert.equal(rto.rttvarMs, 50);
  assert.equal(rto.rtoMs, 300);
});

test('later samples use alpha = 1/8, beta = 1/4', { todo: TODO }, () => {
  const rto = new RtoEstimator({ minRtoMs: 0 });
  rto.onRttSample(100);
  rto.onRttSample(200);
  assert.equal(rto.rttvarMs, 0.75 * 50 + 0.25 * 100);
  assert.equal(rto.srttMs, 0.875 * 100 + 0.125 * 200);
});

test('RTO is clamped to minRtoMs and backoff doubles up to maxRtoMs', { todo: TODO }, () => {
  const rto = new RtoEstimator({ minRtoMs: 200, maxRtoMs: 1000 });
  rto.onRttSample(10);
  assert.equal(rto.rtoMs, 200);
  rto.backoff();
  rto.backoff();
  rto.backoff();
  assert.equal(rto.rtoMs, 1000);
});
