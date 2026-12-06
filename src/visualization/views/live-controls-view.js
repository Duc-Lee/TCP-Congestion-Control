/**
 * Run-time changes: devices join/leave, bottleneck bandwidth and buffer sliders.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class LiveControlsView extends PlaceholderView {
  constructor() {
    super([
      '"Add connection" from an existing sender host -> controller.addFlow(flowConfig)',
      '"Remove" button per active connection -> controller.removeFlow(flowId)',
      'Bottleneck bandwidth / buffer sliders -> controller.updateLink(bottleneckLinkId, changes)',
    ]);
  }
}
