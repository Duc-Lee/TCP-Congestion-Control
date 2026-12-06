# `src/shared/`: shared interfaces and data structures

Owned by **the whole team**. Every module depends on this folder, so a change
here can break four other people's work. Change it only through a `shared:`
pull request (see [Changing a shared interface](#changing-a-shared-interface)).

| File | Contents |
|---|---|
| `types.js` | JSDoc typedefs for every data structure below. **The reference.** |
| `interfaces.js` | Abstract classes (contracts) + `assertImplements` / `missingMembers` |
| `constants.js` | Enums: `SimState`, `EventType`, `EventDomain`, `CongestionPhase`, `PacketKind`, `Topic`, `TimerAction`, `DropReason`, `TimelineAction` |
| `config.js` | Defaults, `createDumbbellConfig`, `validateConfig`, `assertValidConfig` |
| `scenarios.js` | The 8 scenarios: `SCENARIOS`, `buildScenario(id, options)` |
| `packets.js` | `createDataPacket`, `createAckPacket`, `resetPacketIds` |
| `event-bus.js` | `EventBus` (synchronous pub/sub) |
| `rng.js` | `createRng(seed)`: the only source of randomness |
| `units.js` | `mbps`, `transmissionDelayMs`, `bdpPackets`, `bytesToBps`, formatters |
| `topology.js` | `findPath`, `baseRttMs`, `getLink` |
| `mocks/` | A mock for every interface + `runMiniSimulation` |

Units: **ms, bytes, bps, segments**. See the header of `types.js`.

---

## Data structures (`types.js`)

| Structure | Produced by | Consumed by | Purpose |
|---|---|---|---|
| `NetworkConfig` (+ `NodeConfig`, `LinkConfig`, `FlowConfig`, `TimelineEntry`, `SimulationSettings`) | `scenarios.js` / UI | all | Everything about one experiment |
| `Packet` (DATA and ACK) | controller (DATA), network receivers (ACK) | network, congestion | One packet on the wire |
| `SimEvent` | scheduler | controller dispatcher → owning module | One scheduled event |
| `CongestionState` | congestion | congestion algorithm | Mutable `cwnd`/`ssthresh`/`phase`/`flightSize`/`rwnd`/`recover` |
| `TcpConnectionState` | congestion (`getState`) + controller (`hostId`, `active`) | fairness, visualization | Read-only view of one connection |
| `SenderOutput` (+ `SegmentToSend`) | congestion | controller | "Send these segments; do this with the RTO timer" |
| `DeliveryInfo`, `DropInfo` | network | controller → fairness / log | Feedback from the network |
| `LinkState`, `PacketView` | network | visualization | Queue length, utilisation, packets to animate |
| `FlowThroughputMetrics`, `HostThroughputMetrics`, `FairnessMetrics` | fairness | controller → visualization | Measured throughput and fairness |
| `LogEntry` | any (via controller) | visualization | Human-readable events |
| `VisualizationSnapshot` | controller | visualization | Everything needed to draw one frame |

---

## Contracts (`interfaces.js`)

Real modules and mocks `extend` these classes. A method that is not overridden
throws `NotImplementedError`. `tests/shared/contracts.test.js` checks every
implementation with `missingMembers(obj, Interface)`.

### `SchedulerPort`: controller → everyone

```js
now(): number
schedule(timeMs, type, domain, payload): eventId      // absolute time >= now()
scheduleIn(delayMs, type, domain, payload): eventId
cancel(eventId): boolean
```
Events with equal `time` fire in scheduling order (FIFO). `domain` says which
module's handler receives the event (`EventDomain.NETWORK` → `network.handleEvent`).

### `TcpSenderInterface`: congestion, one instance per connection

```js
flowId                                      // property
start(now): SenderOutput
onAck(ack: Packet, now): SenderOutput
onRetransmissionTimeout(now): SenderOutput
getState(): TcpConnectionState (without hostId/active)
```
`SenderOutput = { segments: [{seq, isRetransmit}], timer: {action: 'SET'|'CLEAR'|'NONE', deadlineMs?} }`.
The controller keeps **one** pending `RTO_TIMEOUT` per flow: `SET` replaces it, `CLEAR` cancels it.

### `CongestionControlAlgorithm`: congestion, pluggable

```js
name                                         // property, e.g. 'reno'
init(cc, flow)
onNewAck(cc, {ackedSegments, rttSampleMs, now})             // not in recovery
onDuplicateAck(cc, {dupAckCount, now}) -> {fastRetransmit}
onRecoveryAck(cc, {ackedSegments, partial, now}) -> {retransmit}
onTimeout(cc, {now})
```
Changes only `cc.cwnd`, `cc.ssthresh`, `cc.phase` (and `cc.recover`). Registered by name in `congestion/registry.js`.

### `NetworkModel`: network

```js
build(config, scheduler, feedback, rng)
attachFlow(flow) / detachFlow(flowId)
sendPacket(packet, now)                     // DATA from a sender host
handleEvent(event)                          // events with domain NETWORK
updateLink(linkId, changes, now)
getBottleneckCapacityBps(): number
getLinkStates(now): LinkState[]
getPacketsInFlight(now): PacketView[]
```
`feedback` is a `NetworkFeedbackSink` implemented by the controller:
`onAckArrived(ack, now)`, `onDataDelivered(packet, info, now)`, `onPacketDropped(packet, info, now)`.

### `FairnessAnalyzerInterface`: fairness

```js
reset(config)
onFlowStarted({flowId, hostId, baseRttMs}, now) / onFlowStopped(flowId, now)
recordDelivery(flowId, bytes, now)          // in-order bytes at the receiver
recordCapacity(capacityBps, now)
computeMetrics(now): FairnessMetrics        // also appended to history
getHistory(): FairnessMetrics[]
```

### `SimulationControllerAPI`: controller, used by the UI and tests

```js
configure(config) · start() · pause() · resume() · step(deltaMs?) · reset()
setSpeed(multiplier)
addFlow(flow) · removeFlow(flowId) · updateLink(linkId, changes)
getState() · getConfig() · getSnapshot()
on(topic, handler) -> unsubscribe
runUntil(timeMs) -> VisualizationSnapshot   // headless
```
State machine: `idle --start--> running <--pause/resume--> paused`; `step` from idle/paused → paused;
reaching `durationMs` → `finished`; `reset`/`configure` → `idle`.

### `ViewInterface`: visualization

```js
mount(container) · render(snapshot) · reset()
```

---

## Mocks (`mocks/`)

| Mock | Stands in for | Fidelity |
|---|---|---|
| `MockScheduler` | `EventScheduler` | Exact semantics, O(n) insert |
| `MockNetwork` | `NetworkSimulator` | Bottleneck only: one FIFO drop-tail queue, random loss, receivers with out-of-order buffering. ACK path never congested |
| `MockTcpSender` | `TcpSender` | AIMD "Tahoe-lite": no fast recovery, fixed 1 s RTO with backoff |
| `MockFairnessAnalyzer` | `FairnessAnalyzer` | Cumulative averages, Jain over flows only, no per-host |
| `MockController` | `SimulationController` | **Synthetic** fluid AIMD model with decorative packets, for UI work only |
| `runMiniSimulation` | (test helper) | Minimal loop: network + senders + fairness, with flow starts. No stop, no timeline, no snapshots |

Typical use:

```js
// congestion team: real TcpSender over the mock network
runMiniSimulation({ config: buildScenario('single-flow'), network: new MockNetwork(), createSender, untilMs: 10_000 });

// network team: real network with mock senders
runMiniSimulation({ config, network: new NetworkSimulator(), createSender: (f) => new MockTcpSender(f), untilMs: 10_000 });

// visualization team: the browser app uses MockController by default
```

---

## Changing a shared interface

1. Open an issue or message describing the change and **who is affected**.
2. Branch from `main`: `shared/<short-topic>`. Change `types.js` / `interfaces.js` / constants **and** update every mock and
   `tests/shared/` in the same PR so `npm test` stays green.
3. Bump `SCHEMA_VERSION` in `constants.js` if a data structure changed shape.
4. At least one reviewer from each affected module approves; merge into `main`.
5. Everyone merges `main` into their feature branch.

Adding an optional field is cheap. Renaming or removing one is expensive. Prefer adding.
