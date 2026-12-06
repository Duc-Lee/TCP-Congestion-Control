/**
 * cwnd (solid) and ssthresh (dashed) vs time, one colour per flow.
 * OWNER: feature/visualization
 *
 * Reference implementation: the other chart views follow the same pattern
 * (mount creates a canvas, render appends points from the snapshot, reset clears).
 * TODO(visualization): toggle ssthresh, mark loss / timeout events, cap ssthresh display when huge.
 */
import { ViewInterface } from '../../shared/interfaces.js';
import { TimeSeriesChart } from '../charts/time-series-chart.js';

export class CwndChartView extends ViewInterface {
  mount(container) {
    container.innerHTML = '<canvas class="chart"></canvas>';
    this.chart = new TimeSeriesChart(container.querySelector('canvas'), { yLabel: 'segments', formatY: (v) => v.toFixed(0) });
  }

  render(snapshot) {
    const flows = new Map(snapshot.flows.map((f) => [f.id, f]));
    for (const c of snapshot.connections) {
      if (!c.active) continue;
      const flow = flows.get(c.flowId);
      this.chart.ensureSeries(c.flowId, { label: `${c.flowId} cwnd`, color: flow?.color });
      this.chart.addPoint(c.flowId, snapshot.time, c.cwnd);
    }
    this.chart.draw();
  }

  reset() {
    this.chart?.clear();
    this.chart?.draw();
  }
}
