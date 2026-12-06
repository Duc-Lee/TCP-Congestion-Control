/**
 * Network topology with animated packets and queue occupancy.
 * OWNER: feature/visualization
 */
import { PlaceholderView } from './placeholder-view.js';

export class TopologyView extends PlaceholderView {
  constructor() {
    super([
      'Draw snapshot.topology.nodes at node.position (hosts vs routers) and links between them',
      'Label links with bandwidth / delay; highlight the bottleneck',
      'Draw snapshot.packets: DATA vs ACK shapes, flow colour, interpolate by progress along the link',
      'Show queue occupancy of each link (snapshot.links[].queueLength / bufferPackets) as a bar',
      'Flash drops (from snapshot.log or link packetsDropped deltas)',
    ]);
  }
}
