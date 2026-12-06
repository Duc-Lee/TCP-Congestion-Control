/**
 * Scenario selector + parameter form. "Apply" builds a NetworkConfig with
 * shared/scenarios.js and calls controller.configure().
 * OWNER: feature/visualization
 */
import { buildScenario, COMMON_PARAMS, defaultOptions, SCENARIOS } from '../../shared/scenarios.js';

export class ScenarioPanel {
  /** @param {HTMLElement} container @param {import('../../shared/interfaces.js').SimulationControllerAPI} controller */
  constructor(container, controller) {
    this.controller = controller;
    container.innerHTML = `
      <form class="scenario-panel">
        <label>Scenario
          <select name="scenario">${SCENARIOS.map((s) => `<option value="${s.id}">${s.title}</option>`).join('')}</select>
        </label>
        <p class="scenario-description"></p>
        <fieldset class="params"></fieldset>
        <p class="form-error" role="alert"></p>
        <button type="submit" class="primary">Apply &amp; reset</button>
      </form>`;
    this.form = container.querySelector('form');
    this.select = this.form.elements.namedItem('scenario');
    this.fields = this.form.querySelector('.params');
    this.error = this.form.querySelector('.form-error');
    this.description = this.form.querySelector('.scenario-description');
    this.select.addEventListener('change', () => this.#renderFields());
    this.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.apply();
    });
    this.#renderFields();
  }

  /** Build the selected scenario and hand it to the controller. */
  apply() {
    this.error.textContent = '';
    try {
      const values = {};
      for (const input of this.fields.querySelectorAll('[name]')) {
        values[input.name] = input.type === 'number' ? Number(input.value) : coerce(input.value);
      }
      this.controller.configure(buildScenario(this.select.value, values));
    } catch (error) {
      this.error.textContent = error.message;
    }
  }

  #renderFields() {
    const scenario = SCENARIOS.find((s) => s.id === this.select.value);
    const defaults = defaultOptions(scenario.id);
    this.description.textContent = scenario.description;
    this.fields.innerHTML = '';
    for (const param of [...scenario.params, ...COMMON_PARAMS]) {
      const label = document.createElement('label');
      label.textContent = param.label;
      let input;
      if (param.type === 'select') {
        input = document.createElement('select');
        for (const option of param.options) input.add(new Option(option.label, option.value));
      } else {
        input = document.createElement('input');
        input.type = 'number';
        Object.assign(input, { min: param.min ?? '', max: param.max ?? '', step: param.step ?? 'any' });
      }
      input.name = param.key;
      input.value = defaults[param.key];
      label.append(input);
      this.fields.append(label);
    }
  }
}

function coerce(value) {
  return value !== '' && !Number.isNaN(Number(value)) ? Number(value) : value;
}
