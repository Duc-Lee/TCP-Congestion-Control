# TCP Congestion Control: Congestion Window Adjustment and Fairness

An interactive, browser-based simulator that shows how several TCP connections
compete for a shared bottleneck link, how TCP Reno adjusts its congestion
window (slow start, congestion avoidance, fast retransmit / fast recovery,
timeouts), and how fair the resulting bandwidth allocation is (Jain's Fairness
Index, AIMD convergence, per-connection vs per-device fairness).

Plain HTML, CSS and JavaScript modules. No framework, no build step, no runtime dependencies.

> **Status: architecture and starter code.** Every module has its interfaces,
> a skeleton and acceptance tests. The app already runs end to end on **mock**
> implementations; each team member replaces one mock with the real module on
> their branch.

---

## Quick start

Requirements: a modern browser and Node.js ≥ 18 (only for the dev server and tests).
Python 3 works as an alternative server.

```bash
npm start                       # serves the project at http://localhost:8080
# or: python3 -m http.server 8080
```

Open <http://localhost:8080>. Opening `index.html` directly from disk does **not** work,
because browsers block ES modules on `file://`.

| URL | What runs |
|---|---|
| `/` | the defaults in `src/integration.config.js` (all mocks today) |
| `/?real=all` | every real module |
| `/?real=controller,congestion` | only those two real, the others mocked |
| `/?real=all&mock=fairness` | everything real except fairness |
| `/?autostart` | start the simulation as soon as the page loads |

The browser console exposes the running controller as `window.simulation`.

```bash
npm test                        # all tests (Node's built-in test runner)
npm test -- congestion          # only test files whose path contains "congestion"
npm run check-ownership         # on a feature branch: did I edit only my own folder?
```

Tests marked **TODO** are the acceptance criteria of unfinished modules: they run
but do not fail the suite. Remove a test's `todo` option when it passes.

---

## Team roles and tasks

| Member | Role | Branch | Main tasks |
|---|---|---|---|
| Member 1 | Simulation controller & integration lead | `feature/controller` | • Event scheduler (binary min-heap, FIFO ties, cancel)<br>• Simulation lifecycle: start, pause, resume, step, reset, `runUntil`<br>• Build the world from a config; route events to modules; RTO timers<br>• Flows joining/leaving, timeline actions, `addFlow` / `removeFlow` / `updateLink`<br>• Publish visualization snapshots; real-time driver with speed control<br>• Merge the modules in order and switch them from mock to real |
| Member 2 | TCP congestion control | `feature/congestion-control` | • TCP Reno: slow start, congestion avoidance, fast retransmit, fast recovery<br>• Duplicate ACKs and retransmission timeouts<br>• RTO estimation (RFC 6298) with backoff and Karn's rule<br>• Track `cwnd`, `ssthresh`, `rwnd`, FlightSize per connection<br>• Algorithm registry so new algorithms (Tahoe, CUBIC, …) can be added |
| Member 3 | Fairness & performance analysis | `feature/fairness` | • Per-flow throughput (sliding window) and average throughput<br>• Bandwidth utilisation and theoretical fair share<br>• Jain's Fairness Index per connection and per device<br>• AIMD convergence (phase plot values, convergence time)<br>• Throughput vs RTT, Mathis model; experiment result tables |
| Member 4 | Network simulator | `feature/network-simulator` | • Senders, receivers, routers, shared bottleneck link<br>• Link capacity, propagation delay, buffer size<br>• Drop-tail queues, transmission timing, buffer-overflow and random loss<br>• Receivers with cumulative ACKs and out-of-order buffering<br>• Link changes during a run; link states and packets in flight for the UI |
| Member 5 | Visualization & user interface | `feature/visualization` | • Topology view with animated packets/ACKs and queue bars<br>• Sliding-window view for one connection<br>• Charts: cwnd, throughput, Jain's index vs time; AIMD phase plot<br>• Simulation controls, scenario selection, network parameters<br>• Live controls: add/remove connections, change bandwidth/buffer |

The full checklists are in [docs/TASKS.md](docs/TASKS.md); design notes are in each module README.
Replace "Member 1–5" with real names.

## Branches and ownership

| Member | Branch | Owns | Module README |
|---|---|---|---|
| Member 1 | `feature/controller` | `src/controller/`, `src/composition.js`, `src/main.js`, `src/integration.config.js`, `tests/controller/`, `tests/integration/` | [src/controller](src/controller/README.md) |
| Member 2 | `feature/congestion-control` | `src/congestion/`, `tests/congestion/` | [src/congestion](src/congestion/README.md) |
| Member 3 | `feature/fairness` | `src/fairness/`, `tests/fairness/` | [src/fairness](src/fairness/README.md) |
| Member 4 | `feature/network-simulator` | `src/network/`, `tests/network/` | [src/network](src/network/README.md) |
| Member 5 | `feature/visualization` | `src/visualization/`, `tests/visualization/`, `index.html` | [src/visualization](src/visualization/README.md) |
| Everyone | via `shared:` pull requests | `src/shared/`, `tests/shared/`, `docs/`, `tools/` | [src/shared](src/shared/README.md) |

All five branches start from the same baseline commit (tag `baseline`).
Ownership is defined in [tools/ownership.json](tools/ownership.json) and checked by `npm run check-ownership`.

---

## Project structure

```
.
├── index.html                    page shell (loads src/main.js)
├── package.json                  npm scripts only, no dependencies
├── src/
│   ├── main.js                   browser entry: picks implementations, mounts the UI
│   ├── composition.js            builds a controller from mock/real modules (also used by tests)
│   ├── integration.config.js     which modules are real by default; URL overrides
│   ├── shared/                   contracts used by every module
│   │   ├── types.js              JSDoc data structures (config, packet, state, metrics, snapshot)
│   │   ├── interfaces.js         abstract classes every module implements + runtime contract check
│   │   ├── constants.js          enums: event types, phases, topics, drop reasons, ...
│   │   ├── config.js             defaults, dumbbell topology builder, validation
│   │   ├── scenarios.js          the 8 experiment scenarios
│   │   ├── event-bus.js · rng.js · units.js · packets.js · topology.js
│   │   └── mocks/                mock of every module + a mini event loop for module tests
│   ├── controller/               Member 1: scheduler, lifecycle, coordination
│   ├── congestion/               Member 2: TcpSender, TCP Reno, RTO estimator, algorithm registry
│   ├── fairness/                 Member 3: throughput meters, Jain's index, run analysis
│   ├── network/                  Member 4: links, queues, routers, receivers, loss
│   └── visualization/            Member 5: app shell, controls, charts, views, CSS
├── tests/                        node:test suites, one folder per module + shared + integration
├── tools/                        dev server, test runner, ownership checker
└── docs/
    ├── ARCHITECTURE.md           diagrams, event flow, design decisions
    ├── INTEGRATION.md            Git workflow, integrating the modules, test plan
    └── TASKS.md                  checklist for each team member
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system diagram (Mermaid), how one packet travels through the modules, unit conventions, scenario coverage.
- [src/shared/README.md](src/shared/README.md): the shared interfaces in detail. Read this before writing code.
- [docs/INTEGRATION.md](docs/INTEGRATION.md): branching rules, changing shared interfaces, merge order, the integration test plan.
- [docs/TASKS.md](docs/TASKS.md): what each member has to deliver, as checklists.

## Experiment scenarios

| # | Scenario id | What it shows | Connections |
|---|---|---|---|
| 1 | `single-flow` | Slow start, first loss, AIMD sawtooth | 1 |
| 2 | `equal-rtt` | Staggered flows with the same RTT converge to equal shares | 2, 4, 8 |
| 3 | `different-rtt` | RTT unfairness: short-RTT flows get more | 2, 4, 8 |
| 4 | `join-leave` | Flows join one by one and later leave; shares re-converge | 2, 4, 8 |
| 5 | `loss-retransmission` | Random loss: fast retransmit, fast recovery, timeouts | 1, 2, 4, 8 |
| 6 | `bandwidth-change` | Bottleneck drops then rises during the run | 1, 2, 4, 8 |
| 7 | `buffer-size` | Tiny vs BDP vs bloated router buffer | 1, 2, 4, 8 |
| 8 | `per-device` | Device A: 1 connection, device B: the rest. Per-flow vs per-device fairness | 2, 4, 8 |

Every scenario also accepts bottleneck bandwidth, delay, buffer, random loss rate, duration and seed.
The same seed always gives the same run.
