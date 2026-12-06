/**
 * Acceptance tests for EventScheduler. Remove `todo` when it passes.
 * OWNER: feature/controller
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { EventScheduler } from '../../src/controller/event-scheduler.js';

const TODO = 'feature/controller';

describe('EventScheduler', () => {
  test('pops in time order', { todo: TODO }, () => {
    const s = new EventScheduler();
    for (const t of [5, 1, 9, 3, 7]) s.schedule(t, `e${t}`, 'controller');
    const times = [];
    for (let e = s.pop(); e; e = s.pop()) times.push(e.time);
    assert.deepEqual(times, [1, 3, 5, 7, 9]);
  });

  test('equal times are FIFO', { todo: TODO }, () => {
    const s = new EventScheduler();
    ['a', 'b', 'c', 'd'].forEach((type) => s.schedule(2, type, 'controller'));
    assert.deepEqual([s.pop(), s.pop(), s.pop(), s.pop()].map((e) => e.type), ['a', 'b', 'c', 'd']);
  });

  test('cancel removes a pending event; size and peekTime ignore it', { todo: TODO }, () => {
    const s = new EventScheduler();
    const id = s.schedule(1, 'x', 'controller');
    s.schedule(2, 'y', 'controller');
    assert.equal(s.cancel(id), true);
    assert.equal(s.cancel(id), false);
    assert.equal(s.size, 1);
    assert.equal(s.peekTime(), 2);
  });

  test('pop advances now(); scheduling in the past throws', { todo: TODO }, () => {
    const s = new EventScheduler();
    s.schedule(10, 'x', 'controller');
    s.pop();
    assert.equal(s.now(), 10);
    assert.throws(() => s.schedule(5, 'late', 'controller'), RangeError);
  });

  test('handles 100k random events in order', { todo: TODO }, () => {
    const s = new EventScheduler();
    for (let i = 0; i < 100_000; i++) s.schedule(Math.random() * 1000, 'r', 'controller');
    let last = -1;
    for (let e = s.pop(); e; e = s.pop()) {
      assert.ok(e.time >= last);
      last = e.time;
    }
  });
});
