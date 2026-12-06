/**
 * Application shell: page layout, wiring of controls and views to the controller.
 * OWNER: feature/visualization
 *
 * The UI talks to the simulation ONLY through SimulationControllerAPI
 * (configure/start/pause/.../on). It works identically with MockController
 * and with the real SimulationController.
 */
import { SimState, Topic } from '../shared/constants.js';
import { formatMs } from '../shared/units.js';
import { ControlBar } from './components/control-bar.js';
import { ScenarioPanel } from './components/scenario-panel.js';
import { AimdConvergenceView } from './views/aimd-view.js';
import { CwndChartView } from './views/cwnd-chart-view.js';
import { EventLogView } from './views/event-log-view.js';
import { FairnessChartView } from './views/fairness-chart-view.js';
import { FlowTableView } from './views/flow-table-view.js';
import { LiveControlsView } from './views/live-controls-view.js';
import { SlidingWindowView } from './views/sliding-window-view.js';
import { ThroughputChartView } from './views/throughput-chart-view.js';
import { TopologyView } from './views/topology-view.js';

/** Card layout. `wide` cards span both columns. */
export const CARDS = [
  { id: 'topology', title: 'Network topology & packets', wide: true, create: () => new TopologyView() },
  { id: 'cwnd', title: 'Congestion window vs time', create: () => new CwndChartView() },
  { id: 'throughput', title: 'Throughput vs time', create: () => new ThroughputChartView() },
  { id: 'fairness', title: "Jain's fairness index vs time", create: () => new FairnessChartView() },
  { id: 'aimd', title: 'AIMD convergence (two connections)', create: () => new AimdConvergenceView() },
  { id: 'window', title: 'Sliding window', create: () => new SlidingWindowView() },
  { id: 'live', title: 'Live network changes', create: () => new LiveControlsView() },
  { id: 'flows', title: 'Per-connection statistics', wide: true, create: () => new FlowTableView() },
  { id: 'log', title: 'Event log', wide: true, create: () => new EventLogView() },
];

/**
 * @param {{root: HTMLElement, controller: import('../shared/interfaces.js').SimulationControllerAPI,
 *          implementations?: Record<string,string>}} options
 */
export function createApp({ root, controller, implementations = {} }) {
  root.innerHTML = `
    <header class="app-header">
      <h1>TCP Congestion Control: Window Adjustment &amp; Fairness</h1>
      <div class="status">
        <span data-role="scenario"></span>
        <span class="badge" data-role="state"></span>
        <span data-role="time">t = 0 ms</span>
      </div>
      <div class="impl" title="Which module implementations are running (?real=... in the URL)">
        ${Object.entries(implementations).map(([m, i]) => `<span class="impl-${i}">${m}: ${i}</span>`).join('')}
      </div>
    </header>
    <div class="layout">
      <aside class="sidebar">
        <section class="card"><h2>Simulation</h2><div data-slot="controls"></div></section>
        <section class="card"><h2>Experiment</h2><div data-slot="scenario"></div></section>
      </aside>
      <main class="cards">
        ${CARDS.map((c) => `<section class="card ${c.wide ? 'wide' : ''}"><h2>${c.title}</h2><div class="card-body" data-view="${c.id}"></div></section>`).join('')}
      </main>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const views = CARDS.map((card) => {
    const view = card.create();
    view.mount($(`[data-view="${card.id}"]`));
    return view;
  });

  let lastTime = -1;
  controller.on(Topic.SNAPSHOT, (snapshot) => {
    if (snapshot.time < lastTime) views.forEach((v) => v.reset()); // went back in time: reset/reconfigure
    lastTime = snapshot.time;
    $('[data-role=time]').textContent = `t = ${formatMs(snapshot.time)}`;
    for (const view of views) {
      try {
        view.render(snapshot);
      } catch (error) {
        console.error(`[${view.constructor.name}] render failed`, error);
      }
    }
  });
  controller.on(Topic.STATE_CHANGED, ({ state }) => showState(state));
  controller.on(Topic.CONFIG_CHANGED, (config) => {
    $('[data-role=scenario]').textContent = config.title;
    lastTime = -1;
    views.forEach((v) => v.reset());
  });
  controller.on(Topic.ERROR, ({ message }) => console.error('[controller]', message));

  const controls = new ControlBar($('[data-slot=controls]'), controller);
  const showState = (state) => {
    controls.setState(state);
    const badge = $('[data-role=state]');
    badge.textContent = state;
    badge.dataset.state = state;
  };
  showState(SimState.IDLE);

  const scenarioPanel = new ScenarioPanel($('[data-slot=scenario]'), controller);
  scenarioPanel.apply(); // load the default scenario
  return { views, controls, scenarioPanel };
}
