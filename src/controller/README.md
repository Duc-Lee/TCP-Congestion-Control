# `src/controller/`: simulation controller

**Owner:** Member 1 · **Branch:** `feature/controller` · **Also owns:** `src/composition.js`, `src/main.js`,
`src/integration.config.js`, `tests/controller/`, `tests/integration/` (Member 1 is the integration lead).

## Responsibilities

- Own simulated time and the future-event list (`EventScheduler`, a binary min-heap).
- Build the world from a `NetworkConfig`: network, one `TcpSender` per flow, fairness analyzer, RNG.
- Lifecycle: `configure`, `start`, `pause`, `resume`, `step`, `reset`, `runUntil`, `setSpeed`.
- Route every event to its owner (`EventDomain`) and translate between modules:
  `SenderOutput` → DATA packets + RTO timer events; network feedback → sender / fairness.
- Flows joining and leaving: `FLOW_START`/`FLOW_STOP` from the config, `addFlow`/`removeFlow` at run time.
- Dynamic network conditions: `TIMELINE_ACTION` (`SET_LINK`, `ADD_FLOW`, `REMOVE_FLOW`) and `updateLink`.
- Sample fairness every `metricsIntervalMs`. Publish a `VisualizationSnapshot` on `Topic.SNAPSHOT`.

## Interfaces

| Implements | Uses |
|---|---|
| `SimulationControllerAPI` (`simulation-controller.js`) | `NetworkModel`, `TcpSenderInterface`, `FairnessAnalyzerInterface` (injected factories) |
| `SchedulerPort` (`event-scheduler.js`), handed to the network | `EventBus`, `createRng`, `createDataPacket`, `assertValidConfig` |
| `NetworkFeedbackSink` (private `#feedbackSink()`) | |

## Files

| File | State |
|---|---|
| `simulation-controller.js` | Lifecycle state machine **done**; world building, dispatch, feedback, snapshots **TODO** |
| `event-scheduler.js` | Skeleton, **TODO** heap |
| `realtime-driver.js` | Skeleton, **TODO** |

## Working independently

All three dependencies are factories, so you can develop against the mocks:

```js
new SimulationController({
  createNetwork: () => new MockNetwork(),
  createSender: (flow) => new MockTcpSender(flow),
  createFairness: () => new MockFairnessAnalyzer(),
});
```
`tests/controller/simulation-controller.test.js` does exactly this. In the browser: `/?real=controller`.

## Implementation tasks (in order)

1. `EventScheduler`: heap ordered by `(time, id)`, lazy cancel, `size`, `peekTime`, `pop`. Make `tests/controller/event-scheduler.test.js` pass.
2. `#buildWorld`: reset scheduler and packet ids, create RNG, network, fairness; schedule flow starts/stops, timeline, first metrics sample, simulation end.
3. `#advanceTo` + `#dispatch`: the main loop. Stop exactly at `durationMs` → `FINISHED`.
4. `#feedbackSink` + `#applySenderOutput`: one RTO timer per flow (cancel before re-arming); never tell the sender about drops.
5. `getSnapshot`: assemble `VisualizationSnapshot`; collect log entries between snapshots.
6. `addFlow`, `removeFlow`, `updateLink` (and timeline actions reuse them).
7. `RealtimeDriver`: `requestAnimationFrame`, `speed`, cap per-frame step (`MAX_SIM_STEP_PER_FRAME_MS`).
8. Error handling: an exception in a module emits `Topic.ERROR`, pauses the run and does not freeze the page.
9. Integration lead: flip `integration.config.js` defaults as modules land; un-`todo` `tests/integration/end-to-end.test.js`.

Performance target: 8 flows × 10 Mbps × 30 s (~1 M events) runs headless in a few seconds.
