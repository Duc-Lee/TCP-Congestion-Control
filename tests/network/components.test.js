/** OWNER: feature/network-simulator */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DropTailQueue, TcpReceiver, computeRoutes } from '../../src/network/index.js';
import { buildScenario } from '../../src/shared/scenarios.js';

const TODO = 'feature/network-simulator';
const flow = buildScenario('single-flow').flows[0];
const data = (seq) => ({ id: seq + 1, kind: 'DATA', flowId: flow.id, seq, sizeBytes: 1500 });

describe('DropTailQueue', () => {
  test('FIFO and drop when full', { todo: TODO }, () => {
    const q = new DropTailQueue(2);
    assert.equal(q.enqueue(data(0)), true);
    assert.equal(q.enqueue(data(1)), true);
    assert.equal(q.enqueue(data(2)), false);
    assert.equal(q.dequeue().seq, 0);
    assert.equal(q.length, 1);
  });
});

describe('TcpReceiver', () => {
  test('cumulative ACKs with out-of-order buffering', { todo: TODO }, () => {
    const r = new TcpReceiver(flow);
    const acks = [0, 1, 3, 4, 2].map((s) => r.onData(data(s)).ackNo);
    assert.deepEqual(acks, [1, 2, 2, 2, 5]);
  });

  test('in-order delivery count and duplicates', { todo: TODO }, () => {
    const r = new TcpReceiver(flow);
    r.onData(data(1));
    const info = r.onData(data(0));
    assert.equal(info.newlyInOrderSegments, 2);
    assert.equal(r.onData(data(0)).duplicate, true);
  });
});

describe('routing', () => {
  test('S1 reaches D1 through R1 and the bottleneck', { todo: TODO }, () => {
    const routes = computeRoutes(buildScenario('single-flow').topology);
    assert.deepEqual(routes.get('S1').get('D1'), { linkId: 'L-S1', nextNodeId: 'R1' });
    assert.deepEqual(routes.get('R1').get('D1'), { linkId: 'BOTTLENECK', nextNodeId: 'R2' });
  });
});
