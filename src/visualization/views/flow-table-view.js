/**
 * Table: one row per connection with phase, cwnd, ssthresh, RTT, throughput, share of fair, retransmissions.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class FlowTableView extends PlaceholderView {
  constructor() {
    super([
      'Join snapshot.connections with snapshot.fairness.perFlow by flowId',
      'Columns: flow, host, phase, cwnd, ssthresh, srtt, throughput, share of fair, retransmits, timeouts',
      'Per-host summary rows (scenario 8)',
    ]);
  }
}
