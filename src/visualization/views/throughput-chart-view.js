/**
 * Throughput vs time per flow, plus the fair-share line.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class ThroughputChartView extends PlaceholderView {
  constructor() {
    super([
      'Use TimeSeriesChart (see CwndChartView) with snapshot.fairness.perFlow[].throughputBps',
      'Add a dashed series for fairShareBps and one for capacityBps',
      'Only add a point when snapshot.fairness.time changes',
    ]);
  }
}
