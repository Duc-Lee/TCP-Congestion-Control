/**
 * Base class for views that are not built yet: shows a TODO list inside the
 * card so the team can see what remains. Replace by extending ViewInterface
 * directly when you implement the view.
 * OWNER: feature/visualization
 */
import { ViewInterface } from '../../shared/interfaces.js';

export class PlaceholderView extends ViewInterface {
  /** @param {string[]} todo */
  constructor(todo) {
    super();
    this.todo = todo;
  }

  mount(container) {
    this.container = container;
    container.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'placeholder';
    box.innerHTML = '<strong>Not implemented yet</strong>';
    const list = document.createElement('ul');
    for (const item of this.todo) {
      const li = document.createElement('li');
      li.textContent = item;
      list.append(li);
    }
    box.append(list);
    container.append(box);
  }

  render() {}

  reset() {}
}
