# Task checklists

Tick the boxes in your own branch as you go. A task is done when its tests pass
(TODO removed) and the result is visible in the browser where that applies.
Detailed notes for each item are in your module README.

---

## Member 1: Controller and integration (`feature/controller`)

- [ ] `EventScheduler` binary heap: FIFO ties, lazy cancel, `peekTime`, `pop`, `size`
- [ ] `tests/controller/event-scheduler.test.js` all passing
- [ ] `#buildWorld`: scheduler/packet-id reset, RNG from seed, network, fairness, scheduled flow starts/stops, timeline, metrics, end
- [ ] `#advanceTo` and `#dispatch` by event domain; `FINISHED` exactly at `durationMs`
- [ ] Network feedback sink; `SenderOutput` → packets + one RTO timer per flow
- [ ] `getSnapshot` (incl. `flows`, `connections` with `hostId`/`active`, links, packets, fairness, log)
- [ ] `addFlow`, `removeFlow`, `updateLink`, timeline actions
- [ ] `RealtimeDriver` with speed control and per-frame cap
- [ ] Module errors → `Topic.ERROR` + pause, never a frozen page
- [ ] `tests/controller/simulation-controller.test.js` all passing (with mocks)
- [ ] Reproducibility: same seed ⇒ identical snapshot
- [ ] Performance: 8 flows, 30 s, headless in a few seconds
- [ ] **Integration lead:** merge order (docs/INTEGRATION.md §3), flip `integration.config.js`, un-`todo` end-to-end tests
- [ ] Report section: discrete-event design, event flow diagram

## Member 2: Congestion control (`feature/congestion-control`)

- [ ] `TcpReno.onNewAck`: slow start, switch at `ssthresh`, congestion avoidance
- [ ] `TcpReno.onDuplicateAck`: fast retransmit on the 3rd dup ACK, window inflation
- [ ] `TcpReno.onRecoveryAck`: deflate and exit fast recovery (NewReno partial ACK: stretch)
- [ ] `TcpReno.onTimeout`
- [ ] `tests/congestion/reno.test.js` all passing
- [ ] `RtoEstimator` (RFC 6298, min/max, backoff); `rto-estimator.test.js` passing
- [ ] `TcpSender.start` / send loop respecting `min(cwnd, rwnd)`
- [ ] `TcpSender.onAck`: new / duplicate / old ACKs, Karn's rule, timer rules
- [ ] `TcpSender.onRetransmissionTimeout` (document the retransmission strategy)
- [ ] `tests/congestion/tcp-sender.test.js` passing, including full Reno over `MockNetwork`
- [ ] `getState()` exposes `cwnd`, `ssthresh`, `rwnd`, `flightSize`, phase, counters
- [ ] Stretch: second algorithm registered through `registry.js` (Tahoe or CUBIC)
- [ ] Report section: Reno state machine diagram, cwnd trace of scenario 1 annotated

## Member 3: Fairness (`feature/fairness`)

- [ ] `metrics.js`: `jainIndex`, `fairShareBps`, `utilization`, `maxMinRatio`, `aimdPhasePoint`, `mathisThroughputBps`
- [ ] `tests/fairness/metrics.test.js` all passing
- [ ] `ThroughputMeter` sliding window (O(1) amortised record)
- [ ] `FairnessAnalyzer`: per-flow, per-host, Jain (flows and hosts), utilisation, fair share, history
- [ ] Edge cases: zero flows, stopped flows, capacity changes
- [ ] `tests/fairness/fairness-analyzer.test.js` all passing
- [ ] `run-summary.js`: convergence time, throughput by RTT, run summary
- [ ] CSV export function for the metric history
- [ ] Experiments: scenarios 2, 3, 4 and 8 × {2, 4, 8} flows, results table
- [ ] Report section: fairness definitions, AIMD convergence argument (Chiu–Jain), results and discussion

## Member 4: Network simulator (`feature/network-simulator`)

- [ ] `DropTailQueue` with O(1) dequeue
- [ ] `TcpReceiver`: cumulative ACK, out-of-order buffer, duplicate detection
- [ ] `tests/network/components.test.js` queue and receiver tests passing
- [ ] `computeRoutes` (routing test passing)
- [ ] `LinkDirection`: transmission + propagation timing, random loss, utilisation, in-flight tracking
- [ ] `NetworkSimulator`: build, attach/detach, sendPacket, handleEvent (router forwarding, delivery, ACK generation)
- [ ] `updateLink` for bandwidth, delay, buffer and loss during a run
- [ ] `getLinkStates`, `getPacketsInFlight`, `getBottleneckCapacityBps`
- [ ] `tests/network/network-simulator.test.js` all passing
- [ ] Check: measured base RTT = configured RTT; utilisation comparable with `MockNetwork`
- [ ] Stretch: jitter-based reordering, RED, delayed ACKs
- [ ] Report section: network model (timing equations, queueing, loss), buffer-size results (scenario 7)

## Member 5: Visualization (`feature/visualization`)

- [ ] Throughput vs time chart (with fair-share and capacity lines)
- [ ] Jain's index vs time chart (per flow, per host, utilisation)
- [ ] Per-connection / per-device statistics table
- [ ] Topology view with animated packets (DATA vs ACK), queue bars, drop indication
- [ ] Sliding-window view with a connection selector
- [ ] AIMD convergence phase plot for two selectable connections
- [ ] Live controls: add/remove connections, bottleneck bandwidth and buffer
- [ ] Chart polish: tooltips, loss markers, legends, consistent colours
- [ ] Export chart PNG / metrics CSV
- [ ] Works identically with `MockController` and `/?real=all`; no console errors
- [ ] Responsive layout, keyboard-usable controls
- [ ] Report: screenshots of every scenario; user guide section

---

## Whole team

- [ ] Agree on the interfaces in `src/shared/README.md` before writing module code (first meeting)
- [ ] Weekly integration: merge finished pieces into `main`, run the manual checks in docs/INTEGRATION.md §4
- [ ] Final integration: all modules real, all TODO tests un-`todo`ed, every scenario × {1, 2, 4, 8} flows checked
- [ ] Report: introduction, architecture (docs/ARCHITECTURE.md), one section per module, experiments, conclusion
- [ ] Demo script: scenarios 1 → 2 → 3 → 4 → 8 with live join/leave and bandwidth change
