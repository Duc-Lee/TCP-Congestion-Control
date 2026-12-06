/**
 * Minimal synchronous publish/subscribe bus. The controller publishes on the
 * topics in constants.js (Topic); the visualization subscribes.
 */
export class EventBus {
  #handlers = new Map();

  /** @returns {() => void} unsubscribe */
  on(topic, handler) {
    if (!this.#handlers.has(topic)) this.#handlers.set(topic, new Set());
    this.#handlers.get(topic).add(handler);
    return () => this.off(topic, handler);
  }

  off(topic, handler) {
    this.#handlers.get(topic)?.delete(handler);
  }

  emit(topic, payload) {
    for (const handler of [...(this.#handlers.get(topic) ?? [])]) {
      try {
        handler(payload);
      } catch (error) {
        // One broken subscriber must not stop the simulation or the others.
        console.error(`[EventBus] handler for "${topic}" threw`, error);
      }
    }
  }

  clear() {
    this.#handlers.clear();
  }
}
