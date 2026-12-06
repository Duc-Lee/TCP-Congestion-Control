# Architecture

## 1. Overview

The simulator is a **discrete-event simulation** that runs in the browser.
Nothing happens between events: the controller keeps a priority queue of
future events (packet finishes transmitting, packet arrives, RTO timer fires,
flow starts...) and processes them in time order. In the browser, a
real-time driver advances simulated time by `realElapsed × speed` on each
animation frame. Headless tests call `runUntil(t)` directly.

Five modules, each owned by one team member, talk to each other **only through
the interfaces in `src/shared/`**. Any module can be swapped for its mock,
so each member can build and test their part alone.

## 2. System diagram

```mermaid
flowchart TB
    subgraph UI["visualization/  (Member 5)"]
        APP["app.js<br/>controls · scenario form"]
        VIEWS["views<br/>topology · sliding window · cwnd · throughput<br/>Jain index · AIMD phase plot · stats · log"]
    end

    subgraph CORE["Simulation core"]
        CTRL["controller/  (Member 1)<br/>SimulationController<br/>EventScheduler · RealtimeDriver"]
        NET["network/  (Member 4)<br/>NetworkSimulator<br/>links · drop-tail queues · routers · receivers"]
        CC["congestion/  (Member 2)<br/>TcpSender ×N<br/>TcpReno · RtoEstimator · registry"]
        FAIR["fairness/  (Member 3)<br/>FairnessAnalyzer<br/>ThroughputMeter · Jain · run summary"]
    end

    SHARED[("shared/<br/>types · interfaces · constants<br/>config · scenarios · mocks")]
    COMP["composition.js + integration.config.js<br/>(chooses mock or real for each module)"]

    APP -- "SimulationControllerAPI<br/>configure · start · pause · resume · step · reset<br/>addFlow · removeFlow · updateLink" --> CTRL
    CTRL -- "EventBus: SNAPSHOT · STATE_CHANGED · CONFIG_CHANGED · LOG" --> APP
    APP --> VIEWS

    CTRL -- "build · attachFlow · detachFlow<br/>sendPacket · handleEvent · updateLink" --> NET
    NET -- "NetworkFeedbackSink<br/>onAckArrived · onDataDelivered · onPacketDropped" --> CTRL
    NET -. "SchedulerPort.schedule / cancel" .-> CTRL

    CTRL -- "start · onAck · onRetransmissionTimeout" --> CC
    CC -- "SenderOutput {segments, timer}" --> CTRL

    CTRL -- "onFlowStarted/Stopped · recordDelivery<br/>recordCapacity · computeMetrics" --> FAIR
    FAIR -- "FairnessMetrics" --> CTRL

    COMP -. creates .-> CTRL
    CORE -. "import types, interfaces, helpers" .- SHARED
    UI -. "import" .- SHARED
```

**Dependency rule** (enforced by `tests/shared/architecture.test.js`): a module
imports only from `src/shared/` and its own folder. Only `src/composition.js`
and `src/main.js` import several modules.

## 3. Responsibilities at a glance

| Module | Owns the state of | Never does |
|---|---|---|
| controller | simulation clock, event queue, lifecycle state, which flows are active, RTO timer events | TCP logic, queuing logic, metric formulas, drawing |
| congestion | per-connection sender state: `cwnd`, `ssthresh`, `rwnd`, `flightSize`, `sndUna/sndNxt`, dup-ACK count, SRTT/RTO | scheduling events, knowing about drops directly |
| network | links, queues, packets in flight, routing, receivers (cumulative ACK, out-of-order buffer), random loss | congestion decisions |
| fairness | delivered bytes per flow and host, capacity over time, metric history | changing anything in the simulation |
| visualization | UI state, time-series history for charts | simulation logic, so the same UI works with mock and real controllers |

TCP learns about loss **only** through duplicate ACKs and timeouts, as in real TCP.
The network's `onPacketDropped` exists for statistics and the event log.

## 4. Life of a segment

```mermaid
sequenceDiagram
    autonumber
    participant UI as Visualization
    participant C as Controller
    participant S as TcpSender (congestion)
    participant N as Network
    participant F as Fairness

    UI->>C: configure(config), start()
    Note over C: FLOW_START event fires
    C->>N: attachFlow(flow)
    C->>S: start(now)
    S-->>C: SenderOutput {segments:[0..cwnd-1], timer:SET}
    C->>C: schedule RTO_TIMEOUT
    loop every segment
        C->>N: sendPacket(createDataPacket(...))
    end
    N->>C: scheduler.schedule(TRANSMISSION_COMPLETE / PACKET_ARRIVAL)
    C->>N: handleEvent(event)   (once per hop)
    N->>C: onDataDelivered(packet, {newlyInOrderSegments, ackNo})
    C->>F: recordDelivery(flowId, bytes)
    N->>C: onAckArrived(ack)    (after the reverse path)
    C->>S: onAck(ack, now)
    S-->>C: SenderOutput (new segments, timer SET/CLEAR/NONE)
    Note over C: every metricsIntervalMs
    C->>F: computeMetrics(now)
    F-->>C: FairnessMetrics
    Note over C: every frame (or step)
    C-->>UI: SNAPSHOT (VisualizationSnapshot)
```

A drop at a full queue produces no ACK. The receiver then sends duplicate ACKs
for later segments (out-of-order arrival). On the 3rd duplicate ACK the sender
fast-retransmits. If too few segments get through for that, the RTO timer
fires instead.

## 5. Conventions

| Quantity | Unit |
|---|---|
| time | milliseconds of simulated time (float) |
| sizes | bytes |
| rates | bits per second |
| windows (`cwnd`, `ssthresh`, `rwnd`, `flightSize`) | segments (`cwnd` may be fractional) |
| sequence numbers | segment numbers 0, 1, 2, ... |
| `ackNo` | cumulative: the next segment the receiver expects |

- **Determinism:** randomness comes only from `createRng(config.simulation.seed)`, never `Math.random()`.
  Events at the same time fire in the order they were scheduled. Same seed, same result.
- **Configs are data:** a `NetworkConfig` is plain JSON (it can be saved, shared or diffed). `validateConfig` checks it.
- **Mocks are honest:** mocks are simplified, not fake. MockNetwork really queues and drops.
  The MockController's data is **synthetic**, and it says so in the event log.

## 6. Topology

All scenarios use a dumbbell, built by `createDumbbellConfig` in `shared/config.js`:

```mermaid
flowchart LR
    S1((S1)) -- "L-S1" --- R1[R1]
    S2((S2)) -- "L-S2" --- R1
    Sn((Sn)) -- "L-Sn" --- R1
    R1 == "BOTTLENECK<br/>e.g. 10 Mbps, 10 ms, buffer 40" === R2[R2]
    R2 -- "L-D1" --- D1((D1))
    R2 -- "L-D2" --- D2((D2))
    R2 -- "L-Dn" --- Dn((Dn))
```

Access links are fast (100 Mbps) with large buffers, so the bottleneck is the
only place where queues build up. Each sender's access delay is chosen so that
its base RTT matches the scenario. A sender host is a **device**: several flows
can share one host (scenario 8). The topology format is general (any graph),
so other topologies can be added later.

## 7. Scenario coverage

| Scenario | Controller | Congestion | Network | Fairness | Visualization |
|---|---|---|---|---|---|
| 1 single flow | flow start | SS → CA → FR | queue overflow | utilisation | cwnd, window |
| 2 equal RTT | staggered starts | AIMD | shared queue | Jain over time, convergence time | Jain, AIMD phase plot |
| 3 different RTT | – | – | per-host access delay | throughput vs RTT, Mathis model | throughput |
| 4 join / leave | FLOW_START/STOP, `addFlow`, `removeFlow` | – | attach/detach | fair share changes with N | live controls, markers |
| 5 loss | – | fast retransmit, RTO, backoff | random loss, reordering at the receiver | goodput vs throughput | log, window |
| 6 bandwidth change | TIMELINE_ACTION, `updateLink` | adapts | new bandwidth on the next packet | capacity over time | capacity line |
| 7 buffer size | – | – | buffer capacity, queueing delay | utilisation vs buffer | queue bars |
| 8 per device | – | – | – | Jain per flow vs per host | stats per host |

## 8. Design decisions

1. **Discrete events, not fixed time steps.** Packet timing (transmission, propagation, queueing) is exact,
   and simulation speed does not depend on frame rate.
2. **The sender returns actions and never schedules.** `TcpSender` is a plain state machine: input an ACK,
   output segments and a timer instruction. It can be unit-tested without a scheduler, and it cannot create
   hidden timing bugs.
3. **Algorithm separate from sender.** `CongestionControlAlgorithm` only changes `cwnd`, `ssthresh` and `phase`.
   CUBIC, BBR or Vegas can be added later by registering a new class (`congestion/registry.js`), and different
   flows can run different algorithms in the same run.
4. **Measure at the receiver.** Fairness uses in-order bytes delivered (goodput), so retransmissions do not
   count twice and nothing is "made fair" artificially.
5. **Snapshots, not shared state.** The UI gets an immutable-by-convention snapshot every frame and keeps its own
   history, so the UI never reaches into simulation objects.
6. **No build step.** Native ES modules plus JSDoc types: the project opens in any browser and editor, and
   students read exactly the code that runs.
