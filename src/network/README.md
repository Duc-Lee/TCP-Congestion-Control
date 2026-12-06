# `src/network/`: network simulator

**Owner:** Member 4 · **Branch:** `feature/network-simulator`

## Responsibilities

- Build nodes (hosts, routers), links and static routes from `NetworkConfig.topology`.
- Model each link direction: drop-tail queue, transmission delay `size·8/bandwidth`, propagation delay.
- Packet loss: buffer overflow and random loss (`lossRate`, with the seeded RNG).
- Receivers: cumulative ACKs, out-of-order buffering (the source of duplicate ACKs). ACKs travel back through the network.
- Dynamic conditions: `updateLink` (bandwidth, delay, buffer, loss) during the run; flows attach and detach.
- Feedback to the controller (`onAckArrived`, `onDataDelivered`, `onPacketDropped`) and state for the UI
  (`getLinkStates`, `getPacketsInFlight`).

## Interfaces

| Implements | Uses |
|---|---|
| `NetworkModel` (`NetworkSimulator`) | `SchedulerPort` (schedule `TRANSMISSION_COMPLETE`, `PACKET_ARRIVAL` with domain `NETWORK`) |
| | `NetworkFeedbackSink`, `createAckPacket`, `Rng`, `findPath` (optional) |

## Files

| File | State |
|---|---|
| `network-simulator.js` | Skeleton + event-flow description, **TODO** |
| `link-direction.js` | Skeleton (queue + transmitter + propagation), **TODO** |
| `drop-tail-queue.js` | Skeleton, **TODO** |
| `tcp-receiver.js` | Skeleton, **TODO** |
| `routing.js` | Skeleton, **TODO** |

## Working independently

- Components (`DropTailQueue`, `TcpReceiver`, `computeRoutes`) are unit-testable alone: `tests/network/components.test.js`.
- Whole network with mock senders and no controller: `runMiniSimulation({ network: new NetworkSimulator(), createSender: (f) => new MockTcpSender(f), ... })`:
  `tests/network/network-simulator.test.js`.
- Compare against `MockNetwork`: utilisation and drop counts should be in the same range.

## Implementation tasks (in order)

1. `DropTailQueue` (O(1) dequeue) and `TcpReceiver`. Make `components.test.js` pass.
2. `computeRoutes`: next hop per (node, destination).
3. `LinkDirection`: send / transmission complete / arrival; random loss; utilisation over a recent window; `inFlight` for animation.
4. `NetworkSimulator`: `build`, `attachFlow`, `sendPacket`, `handleEvent` (forward at routers, deliver at hosts, generate ACKs).
5. `detachFlow`: purge the flow's packets from queues (report `FLOW_REMOVED` drops).
6. `updateLink`: both directions; a new bandwidth applies to the next packet that starts transmitting; buffer shrink does not drop packets already queued.
7. `getLinkStates`, `getPacketsInFlight`, `getBottleneckCapacityBps`.
8. Make `network-simulator.test.js` pass; check that the measured base RTT equals the configured RTT.
9. Stretch: per-packet jitter (explicit reordering), RED queue, delayed ACKs.
