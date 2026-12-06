/**
 * Scrolling log of snapshot.log entries (joins, leaves, link changes, losses).
 * OWNER: feature/visualization
 */
import { ViewInterface } from '../../shared/interfaces.js';

const MAX_ENTRIES = 300;

export class EventLogView extends ViewInterface {
  mount(container) {
    container.innerHTML = '<ol class="event-log"></ol>';
    this.list = container.querySelector('ol');
  }

  render(snapshot) {
    for (const entry of snapshot.log) {
      const li = document.createElement('li');
      li.className = `log-${entry.level}`;
      li.textContent = `${(entry.time / 1000).toFixed(3)}s  [${entry.source}]  ${entry.message}`;
      this.list.prepend(li);
    }
    while (this.list.children.length > MAX_ENTRIES) this.list.lastElementChild.remove();
  }

  reset() {
    if (this.list) this.list.innerHTML = '';
  }
}
