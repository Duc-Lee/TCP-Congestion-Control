/**
 * Jain's fairness index vs time (per flow and per host) and bottleneck utilisation.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class FairnessChartView extends PlaceholderView {
  constructor() {
    super([
      'TimeSeriesChart with yMin 0, yMax 1: jainIndexFlows, jainIndexHosts, utilization',
      'Vertical markers when activeFlowCount changes (joins / leaves)',
    ]);
  }
}
