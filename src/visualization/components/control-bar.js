/**
 * Start / Pause / Resume / Step / Reset buttons and the speed selector.
 * OWNER: feature/visualization
 */
import { SimState } from '../../shared/constants.js';

const SPEEDS = [0.1, 0.25, 0.5, 1, 2, 5, 10];

/** Which buttons are enabled in each state. */
const ENABLED = {
  [SimState.IDLE]: ['start', 'step', 'reset'],
  [SimState.RUNNING]: ['pause', 'reset'],
  [SimState.PAUSED]: ['resume', 'step', 'reset'],
  [SimState.FINISHED]: ['reset'],
};

export class ControlBar {
  /** @param {HTMLElement} container @param {import('../../shared/interfaces.js').SimulationControllerAPI} controller */
  constructor(container, controller) {
    this.controller = controller;
    container.innerHTML = `
      <div class="control-bar">
        <button data-action="start" class="primary">Start</button>
        <button data-action="pause">Pause</button>
        <button data-action="resume" class="primary">Resume</button>
        <button data-action="step" title="Advance one snapshot interval">Step</button>
        <button data-action="reset">Reset</button>
        <label>Speed
          <select data-role="speed">${SPEEDS.map((s) => `<option value="${s}" ${s === 1 ? 'selected' : ''}>${s}×</option>`).join('')}</select>
        </label>
      </div>`;
    this.buttons = [...container.querySelectorAll('button[data-action]')];
    for (const button of this.buttons) {
      button.addEventListener('click', () => controller[button.dataset.action]());
    }
    container.querySelector('[data-role=speed]').addEventListener('change', (e) => controller.setSpeed(Number(e.target.value)));
    this.setState(controller.getState());
  }

  setState(state) {
    const enabled = ENABLED[state] ?? [];
    for (const button of this.buttons) button.disabled = !enabled.includes(button.dataset.action);
  }
}
