/**
 * SimulationController — central coordinator of the simulator.
 * OWNER: feature/controller
 *
 * Responsibilities (see README.md in this folder):
 *  - own the EventScheduler and simulation clock
 *  - build the network, one TcpSender per flow, and the fairness analyzer
 *  - route events by domain, turn SenderOutput into packets + RTO timers
 *  - apply flow start/stop and timeline actions (dynamic join/leave, link changes)
 *  - publish VisualizationSnapshots on the EventBus
 *
 * Dependencies are injected as factories so any module can be a mock:
 *   new SimulationController({ createNetwork, createSender, createFairness })
 *
 * The lifecycle state machine below is done; the TODO(controller) parts are yours.
 */
import { assertValidConfig, cloneConfig } from '../shared/config.js';
import { SimState, Topic } from '../shared/constants.js';
import { EventBus } from '../shared/event-bus.js';
import { NotImplementedError, SimulationControllerAPI } from '../shared/interfaces.js';
import { EventScheduler } from './event-scheduler.js';
import { RealtimeDriver } from './realtime-driver.js';

/**
 * @typedef {Object} ControllerDeps
 * @property {() => import('../shared/interfaces.js').NetworkModel} createNetwork
 * @property {(flow: import('../shared/types.js').FlowConfig) => import('../shared/interfaces.js').TcpSenderInterface} createSender
 * @property {() => import('../shared/interfaces.js').FairnessAnalyzerInterface} createFairness
 * @property {EventBus} [bus]
 * @property {object} [driverEnv]  passed to RealtimeDriver (tests inject fake timers)
 */

/** Allowed transitions: action -> states it may be called from. */
const TRANSITIONS = {
  start: [SimState.IDLE],
  pause: [SimState.RUNNING],
  resume: [SimState.PAUSED],
};

export class SimulationController extends SimulationControllerAPI {
  /** @param {ControllerDeps} deps */
  constructor(deps) {
    super();
    for (const key of ['createNetwork', 'createSender', 'createFairness']) {
      if (typeof deps?.[key] !== 'function') throw new TypeError(`SimulationController needs deps.${key}()`);
    }
    this.deps = deps;
    this.bus = deps.bus ?? new EventBus();
    this.scheduler = new EventScheduler();
    this.driver = new RealtimeDriver((simDelta) => this.#onFrame(simDelta), deps.driverEnv);
    this.state = SimState.IDLE;
    this.config = null;
  }

  // ---- public API: lifecycle ------------------------------------------------

  configure(config) {
    assertValidConfig(config);
    this.config = cloneConfig(config);
    this.driver.setSpeed(this.config.simulation.speed);
    this.bus.emit(Topic.CONFIG_CHANGED, this.config);
    this.reset();
  }

  reset() {
    this.#requireConfig();
    if (this.state === SimState.RUNNING) this.driver.stop();
    this.#buildWorld();
    this.#setState(SimState.IDLE);
    this.#publishSnapshot();
  }

  start() {
    if (!this.#can('start')) return;
    this.#setState(SimState.RUNNING);
    this.driver.start();
  }

  pause() {
    if (!this.#can('pause')) return;
    this.driver.stop();
    this.#setState(SimState.PAUSED);
  }

  resume() {
    if (!this.#can('resume')) return;
    this.#setState(SimState.RUNNING);
    this.driver.start();
  }

  step(deltaMs = this.config.simulation.snapshotIntervalMs) {
    if (this.state === SimState.FINISHED) return;
    if (this.state === SimState.RUNNING) this.pause();
    if (this.state === SimState.IDLE) this.#setState(SimState.PAUSED);
    this.#advanceTo(this.scheduler.now() + deltaMs);
    this.#publishSnapshot();
  }

  runUntil(timeMs) {
    if (this.state === SimState.IDLE) this.#setState(SimState.PAUSED);
    this.#advanceTo(timeMs);
    return this.#publishSnapshot();
  }

  setSpeed(multiplier) {
    this.driver.setSpeed(multiplier);
  }

  // ---- public API: dynamic changes ----------------------------------------------

  addFlow(flow) {
    // TODO(controller): validate, add to config.flows with startMs = now, start it immediately
    //   (network.attachFlow, createSender, sender.start, fairness.onFlowStarted), emit FLOW_ADDED.
    throw new NotImplementedError('SimulationController.addFlow');
  }

  removeFlow(flowId) {
    // TODO(controller): cancel its RTO timer, network.detachFlow, fairness.onFlowStopped,
    //   mark inactive (keep its last state for the charts), emit FLOW_REMOVED.
    throw new NotImplementedError('SimulationController.removeFlow');
  }

  updateLink(linkId, changes) {
    // TODO(controller): network.updateLink(...); if it is the bottleneck,
    //   fairness.recordCapacity(network.getBottleneckCapacityBps(), now); log it.
    throw new NotImplementedError('SimulationController.updateLink');
  }

  // ---- public API: queries --------------------------------------------------

  getState() {
    return this.state;
  }

  getConfig() {
    return this.config;
  }

  on(topic, handler) {
    return this.bus.on(topic, handler);
  }

  getSnapshot() {
    // TODO(controller): assemble a VisualizationSnapshot (see shared/types.js):
    //   flows = config.flows; connections = sender.getState() + {hostId, active}; links/packets from network;
    //   fairness = latest computeMetrics() result; log = entries since last snapshot.
    throw new NotImplementedError('SimulationController.getSnapshot');
  }

  // ---- internals (TODO) -----------------------------------------------------------

  /** Create fresh scheduler, RNG, network, fairness analyzer; schedule flow starts/stops, timeline, metrics, end. */
  #buildWorld() {
    // TODO(controller):
    //  1. this.scheduler.clear(); resetPacketIds(); this.rng = createRng(config.simulation.seed)
    //  2. this.network = deps.createNetwork(); network.build(config, scheduler, this.#feedbackSink(), rng)
    //  3. this.fairness = deps.createFairness(); fairness.reset(config)
    //  4. schedule FLOW_START / FLOW_STOP for every flow, TIMELINE_ACTION for every entry,
    //     the first METRICS_SAMPLE, and SIMULATION_END at durationMs
    this.scheduler.clear();
  }

  /** Process every event with time <= timeMs, then set the clock to timeMs. */
  #advanceTo(timeMs) {
    // TODO(controller): while scheduler.peekTime() <= target: dispatch(scheduler.pop());
    //   stop at SIMULATION_END (state FINISHED, driver.stop()). Then scheduler.advanceTo(target).
    throw new NotImplementedError('SimulationController.#advanceTo');
  }

  /**
   * Route one event by its domain:
   *   NETWORK    -> network.handleEvent(event)
   *   SENDER     -> RTO_TIMEOUT: sender.onRetransmissionTimeout(now) -> #applySenderOutput
   *   CONTROLLER -> FLOW_START / FLOW_STOP / TIMELINE_ACTION / METRICS_SAMPLE / SIMULATION_END
   */
  #dispatch(event) {
    // TODO(controller)
    throw new NotImplementedError('SimulationController.#dispatch');
  }

  /**
   * NetworkFeedbackSink given to the network:
   *   onAckArrived(ack, now)          -> sender.onAck -> #applySenderOutput
   *   onDataDelivered(pkt, info, now) -> fairness.recordDelivery(flowId, info.newlyInOrderSegments * mss, now)
   *   onPacketDropped(pkt, info, now) -> count + log (TCP must NOT be told directly!)
   */
  #feedbackSink() {
    // TODO(controller)
    throw new NotImplementedError('SimulationController.#feedbackSink');
  }

  /** Turn a SenderOutput into createDataPacket(...) + network.sendPacket(...) and RTO timer (re)scheduling. */
  #applySenderOutput(flowId, output, now) {
    // TODO(controller): one pending RTO_TIMEOUT event per flow: SET cancels the old one first.
    throw new NotImplementedError('SimulationController.#applySenderOutput');
  }

  #onFrame(simDeltaMs) {
    this.#advanceTo(this.scheduler.now() + simDeltaMs);
    this.#publishSnapshot();
  }

  #publishSnapshot() {
    let snapshot;
    try {
      snapshot = this.getSnapshot();
    } catch (error) {
      if (error instanceof NotImplementedError) return null; // starter code: nothing to publish yet
      throw error;
    }
    this.bus.emit(Topic.SNAPSHOT, snapshot);
    return snapshot;
  }

  #can(action) {
    return TRANSITIONS[action].includes(this.state);
  }

  #setState(state) {
    if (state === this.state) return;
    const previous = this.state;
    this.state = state;
    this.bus.emit(Topic.STATE_CHANGED, { state, previous });
  }

  #requireConfig() {
    if (!this.config) throw new Error('configure(config) must be called first');
  }
}
