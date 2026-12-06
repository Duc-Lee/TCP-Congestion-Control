/**
 * Chiu–Jain phase plot for two selected connections: x = throughput of flow A,
 * y = throughput of flow B, trajectory over time.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class AimdConvergenceView extends PlaceholderView {
  constructor() {
    super([
      'Two flow selectors (default: first two flows)',
      'Axes 0..capacity; draw the fairness line x = y and the efficiency line x + y = capacity',
      'Plot (throughput A, throughput B) from each new snapshot.fairness sample as a fading trail',
      'Optionally use fairness/metrics.js aimdPhasePoint() for distances',
    ]);
  }
}
