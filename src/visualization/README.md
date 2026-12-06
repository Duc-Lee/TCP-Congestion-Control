# `src/visualization/`: user interface

**Owner:** Member 5 · **Branch:** `feature/visualization` · **Also owns:** `index.html`

## Responsibilities

- Interactive page: simulation controls, scenario selection, network parameters.
- Network topology with animated DATA/ACK packets and queue occupancy.
- Sliding window of a selected connection.
- Charts: cwnd vs time, throughput vs time, Jain's Fairness Index vs time, AIMD convergence (phase plot of two connections).
- Per-connection and per-device statistics, event log.
- Run-time changes: add/remove connections, change bottleneck bandwidth or buffer.

## Interfaces

| Implements | Uses |
|---|---|
| `ViewInterface` (every view) | `SimulationControllerAPI` (the only way to control the simulation) |
| | `VisualizationSnapshot` from `Topic.SNAPSHOT`, `Topic.STATE_CHANGED`, `Topic.CONFIG_CHANGED` |
| | `SCENARIOS`, `buildScenario`, `COMMON_PARAMS` from `shared/scenarios.js` |

Views are pure consumers: `render(snapshot)` reads the snapshot and keeps its own
history for charts. `reset()` clears it. The app calls `reset()` whenever time goes
backwards (reset/reconfigure).

## Files

| File | State |
|---|---|
| `app.js` | **Done**: layout, wiring, card list |
| `components/control-bar.js`, `components/scenario-panel.js` | **Done** (basic) |
| `charts/time-series-chart.js` | **Done** (basic): reuse it for every time chart |
| `views/cwnd-chart-view.js` | **Done**: reference implementation for the other views |
| `views/event-log-view.js` | **Done** |
| `views/topology-view.js`, `sliding-window-view.js`, `throughput-chart-view.js`, `fairness-chart-view.js`, `aimd-view.js`, `flow-table-view.js`, `live-controls-view.js` | Placeholder that lists its TODOs in the page |
| `styles.css` | Base theme |

## Working independently

The default page (`npm start`, then <http://localhost:8080>) runs on **`MockController`**: synthetic
but realistic-looking data for every snapshot field, all 8 scenarios, join/leave, and timeline changes.
You can build the whole UI before any other module exists. The same UI must work unchanged with `/?real=all`.

## Implementation tasks (in order)

1. Throughput chart, Jain chart: copy the `CwndChartView` pattern.
2. Flow table with per-host rows.
3. Topology view: canvas or SVG; nodes at `node.position`; packets interpolated by `progress`; queue bars; drop flashes.
4. Sliding-window view with a flow selector.
5. AIMD phase plot (two selectable flows, fairness and efficiency lines, trail).
6. Live controls: `addFlow`, `removeFlow`, `updateLink` sliders.
7. Chart polish: tooltips, loss markers, consistent flow colours (`flow.color`), legends.
8. Export: download chart PNG / metrics CSV (uses the fairness history).
9. Performance: rendering 8 flows at 60 fps must not slow the simulation (throttle heavy views, cap points).
10. Accessibility: keyboard-usable controls, readable colours, labels on every input.
