# `src/fairness/`: throughput and fairness analysis

**Owner:** Member 3 · **Branch:** `feature/fairness`

## Responsibilities

- Per-flow throughput (sliding window) and average throughput over each flow's lifetime.
- Bottleneck utilisation, using the capacity at that moment (it can change, scenario 6).
- Jain's Fairness Index over active **connections** and over active **devices** (hosts), for scenario 8.
- Comparison with the theoretical equal allocation (`fairShareBps`, `shareOfFair`).
- AIMD convergence: Chiu–Jain phase-plot quantities, time to converge after a join or leave.
- RTT dependence: throughput vs RTT, comparison with the Mathis model (scenarios 3 and 5).

**Fairness is measured, never imposed.** This module only observes deliveries;
nothing it computes feeds back into the simulation.

## Interfaces

| Implements | Input | Output |
|---|---|---|
| `FairnessAnalyzerInterface` (`FairnessAnalyzer`) | `recordDelivery` (in-order bytes at the receiver), `recordCapacity`, flow start/stop | `FairnessMetrics` (with `FlowThroughputMetrics[]`, `HostThroughputMetrics[]`) |

Pure functions in `metrics.js` (`jainIndex`, `fairShareBps`, `utilization`,
`maxMinRatio`, `aimdPhasePoint`, `mathisThroughputBps`) and whole-run analysis
in `run-summary.js` (`convergenceTimeMs`, `throughputByRtt`, `summarizeRun`).

## Files

| File | State |
|---|---|
| `metrics.js` | Signatures + formulas in comments, **TODO** |
| `throughput-meter.js` | Skeleton, **TODO** |
| `fairness-analyzer.js` | Skeleton, **TODO** |
| `run-summary.js` | Skeleton, **TODO** |

## Working independently

- `metrics.js` is pure: test against hand-computed values (`tests/fairness/metrics.test.js`).
- Feed the analyzer synthetic deliveries (`tests/fairness/fairness-analyzer.test.js`).
- Realistic input without the controller: `runMiniSimulation({ fairness: new FairnessAnalyzer(), network: new MockNetwork(), createSender: (f) => new MockTcpSender(f), ... })`.

## Implementation tasks (in order)

1. `metrics.js` formulas. Make `metrics.test.js` pass.
2. `ThroughputMeter`: O(1) amortised `record`, correct for flows younger than the window.
3. `FairnessAnalyzer`: per-flow, per-host, Jain (flows and hosts), utilisation, history.
4. Edge cases: no active flow (nulls, not NaN), a flow that stopped, a capacity change, a flow re-added with the same host.
5. `run-summary.js`: convergence time, throughput by RTT, run summary.
6. Experiment support: export the history as CSV (a function here; the button belongs to visualization).
7. For the report: run scenarios 2, 3, 4 and 8 with 2, 4 and 8 flows; tabulate mean Jain, utilisation, convergence time.
