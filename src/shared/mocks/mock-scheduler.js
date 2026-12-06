/**
 * Simple sorted-array scheduler implementing SchedulerPort.
 * Good enough for unit tests of the network and congestion modules; the
 * controller team replaces it with a binary-heap EventScheduler.
 */
import { SchedulerPort } from '../interfaces.js';

export class MockScheduler extends SchedulerPort {
  #now = 0;
  #nextId = 1;
  /** @type {import('../types.js').SimEvent[]} */
  #events = [];

  now() {
    return this.#now;
  }

  schedule(timeMs, type, domain, payload) {
    if (!(timeMs >= this.#now)) throw new RangeError(`cannot schedule at ${timeMs} < now ${this.#now}`);
    const event = { id: this.#nextId++, time: timeMs, type, domain, payload };
    // Insert after every event with time <= timeMs (keeps FIFO for equal times).
    let i = this.#events.length;
    while (i > 0 && this.#events[i - 1].time > timeMs) i--;
    this.#events.splice(i, 0, event);
    return event.id;
  }

  scheduleIn(delayMs, type, domain, payload) {
    return this.schedule(this.#now + delayMs, type, domain, payload);
  }

  cancel(eventId) {
    const i = this.#events.findIndex((e) => e.id === eventId);
    if (i < 0) return false;
    this.#events.splice(i, 1);
    return true;
  }

  get pendingCount() {
    return this.#events.length;
  }

  /** Dispatch every event with time <= timeMs, in order, then set now = timeMs. */
  runUntil(timeMs, dispatch) {
    while (this.#events.length > 0 && this.#events[0].time <= timeMs) {
      const event = this.#events.shift();
      this.#now = event.time;
      dispatch(event);
    }
    this.#now = Math.max(this.#now, timeMs);
  }
}
