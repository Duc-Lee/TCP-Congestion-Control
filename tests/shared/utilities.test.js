import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EventBus } from '../../src/shared/event-bus.js';
import { createRng } from '../../src/shared/rng.js';
import { bdpPackets, transmissionDelayMs, mbps } from '../../src/shared/units.js';
import { createAckPacket, createDataPacket, resetPacketIds } from '../../src/shared/packets.js';
import { findPath } from '../../src/shared/topology.js';
import { buildScenario } from '../../src/shared/scenarios.js';

test('EventBus delivers, unsubscribes and isolates throwing handlers', () => {
  const bus = new EventBus();
  const seen = [];
  const off = bus.on('x', (v) => seen.push(v));
  bus.on('x', () => { throw new Error('boom'); });
  const originalError = console.error;
  console.error = () => {};
  bus.emit('x', 1);
  off();
  bus.emit('x', 2);
  console.error = originalError;
  assert.deepEqual(seen, [1]);
});

test('rng is reproducible for a seed', () => {
  const a = createRng(7);
  const b = createRng(7);
  assert.deepEqual([a.next(), a.next(), a.next()], [b.next(), b.next(), b.next()]);
  assert.equal(createRng(1).chance(0), false);
});

test('units', () => {
  assert.equal(transmissionDelayMs(1500, mbps(12)), 1);
  assert.equal(bdpPackets(mbps(12), 100, 1500), 100);
});

test('packets: ACK reverses direction and echoes the timestamp', () => {
  resetPacketIds();
  const flow = buildScenario('single-flow').flows[0];
  const data = createDataPacket({ flow, seq: 4, now: 12 });
  const ack = createAckPacket({ data, ackNo: 5, rwnd: 64, sizeBytes: 40, now: 30 });
  assert.equal(data.id, 1);
  assert.equal(ack.srcNodeId, flow.dstNodeId);
  assert.equal(ack.echoTimestamp, 12);
  assert.equal(ack.triggerSeq, 4);
});

test('findPath crosses the bottleneck', () => {
  const config = buildScenario('single-flow');
  assert.deepEqual(findPath(config.topology, 'S1', 'D1').nodes, ['S1', 'R1', 'R2', 'D1']);
});
