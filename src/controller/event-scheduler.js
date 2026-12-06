/**
 * EventScheduler — the simulation's future-event list.
 * OWNER: feature/controller
 *
 * Implements SchedulerPort for the other modules plus pop/peek for the
 * controller's main loop. Must be a binary min-heap ordered by (time, id) so
 * events at the same time fire in FIFO order (tests check this).
 *
 * Cancellation: mark the event `cancelled` (lazy deletion) and skip it when
 * popped — O(1) cancel, keeps the heap simple.
 */
import { NotImplementedError, SchedulerPort } from '../shared/interfaces.js';

export class EventScheduler extends SchedulerPort {
  constructor() {
    super();
    /** @type {import('../shared/types.js').SimEvent[]} heap array */
    this.heap = [];
    this.byId = new Map();
    this.currentTime = 0;
    this.nextId = 1;
  }

  now() {
    return this.currentTime;
  }

  schedule(timeMs, type, domain, payload) {
    // TODO(controller): validate timeMs >= now(), create the SimEvent, push + sift up, index by id.
    throw new NotImplementedError('EventScheduler.schedule');
  }

  scheduleIn(delayMs, type, domain, payload) {
    return this.schedule(this.currentTime + delayMs, type, domain, payload);
  }

  cancel(eventId) {
    // TODO(controller): lazy deletion — set cancelled = true; return whether it was pending.
    throw new NotImplementedError('EventScheduler.cancel');
  }

  /** @returns {number} time of the next non-cancelled event, or Infinity */
  peekTime() {
    // TODO(controller): discard cancelled events at the top, then return heap[0].time.
    throw new NotImplementedError('EventScheduler.peekTime');
  }

  /**
   * Remove and return the next non-cancelled event and set now() to its time.
   * @returns {import('../shared/types.js').SimEvent | null}
   */
  pop() {
    // TODO(controller): swap root with last, sift down, skip cancelled, advance currentTime.
    throw new NotImplementedError('EventScheduler.pop');
  }

  /** Move the clock forward without an event (e.g. step() ends between events). */
  advanceTo(timeMs) {
    if (timeMs < this.currentTime) throw new RangeError('time cannot go backwards');
    this.currentTime = timeMs;
  }

  /** Number of pending (non-cancelled) events. */
  get size() {
    // TODO(controller): keep a counter updated by schedule/cancel/pop.
    throw new NotImplementedError('EventScheduler.size');
  }

  clear() {
    this.heap = [];
    this.byId.clear();
    this.currentTime = 0;
    this.nextId = 1;
  }
}
