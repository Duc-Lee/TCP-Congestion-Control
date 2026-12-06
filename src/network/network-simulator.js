/**
 * NetworkSimulator — hosts, routers, links, queues, loss, receivers.
 * OWNER: feature/network-simulator
 *
 * Event flow (all events have domain NETWORK; payload carries the LinkDirection key):
 *   sendPacket(data)          -> first hop LinkDirection.send()
 *   TRANSMISSION_COMPLETE     -> LinkDirection.onTransmissionComplete()  (maybe random loss)
 *   PACKET_ARRIVAL at a node  -> router: forward on next hop
 *                             -> receiver host (DATA): TcpReceiver.onData -> feedback.onDataDelivered,
 *                                                       send ACK back through the network
 *                             -> sender host (ACK):    feedback.onAckArrived
 * Every drop -> feedback.onPacketDropped (informational only).
 *
 * ACKs are queued like DATA (they can be delayed or dropped on the reverse path).
 * Packets can be reordered only if you add an option for it (e.g. per-packet jitter);
 * out-of-order arrival at the receiver mostly comes from losses + retransmissions.
 */
import { NetworkModel, NotImplementedError } from '../shared/interfaces.js';

export class NetworkSimulator extends NetworkModel {
  build(config, scheduler, feedback, rng) {
    // TODO(network): create LinkDirections (2 per link), routes, empty receiver map.
    throw new NotImplementedError('NetworkSimulator.build');
  }

  attachFlow(flow) {
    // TODO(network): new TcpReceiver(flow) at flow.dstNodeId
    throw new NotImplementedError('NetworkSimulator.attachFlow');
  }

  detachFlow(flowId) {
    // TODO(network): remove receiver, purge its packets from queues; report them as FLOW_REMOVED drops
    throw new NotImplementedError('NetworkSimulator.detachFlow');
  }

  sendPacket(packet, now) {
    // TODO(network)
    throw new NotImplementedError('NetworkSimulator.sendPacket');
  }

  handleEvent(event) {
    // TODO(network): switch on event.type (TRANSMISSION_COMPLETE, PACKET_ARRIVAL)
    throw new NotImplementedError('NetworkSimulator.handleEvent');
  }

  updateLink(linkId, changes, now) {
    // TODO(network): apply to both directions; a new bandwidth affects the NEXT packet to start transmitting.
    throw new NotImplementedError('NetworkSimulator.updateLink');
  }

  getBottleneckCapacityBps() {
    // TODO(network)
    throw new NotImplementedError('NetworkSimulator.getBottleneckCapacityBps');
  }

  getLinkStates(now) {
    // TODO(network)
    throw new NotImplementedError('NetworkSimulator.getLinkStates');
  }

  getPacketsInFlight(now) {
    // TODO(network): progress = (now - departAt) / (arriveAt - departAt) for each LinkDirection.inFlight
    throw new NotImplementedError('NetworkSimulator.getPacketsInFlight');
  }
}
