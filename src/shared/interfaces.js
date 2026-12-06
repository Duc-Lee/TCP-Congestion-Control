/**
 * Module contracts. Each module's real implementation (and each mock in
 * ./mocks) `extends` one of these classes and overrides every method.
 * A method that is not overridden throws NotImplementedError, so a missing
 * piece fails loudly instead of silently returning undefined.
 *
 * `assertImplements(obj, Interface)` checks the shape at runtime; the
 * contract tests in tests/shared/contracts.test.js run it on every module.
 *
 * Changing a signature here is a shared-interface change: see src/shared/README.md.
 *
 * @typedef {import('./types.js').NetworkConfig} NetworkConfig
 * @typedef {import('./types.js').FlowConfig} FlowConfig
 * @typedef {import('./types.js').LinkConfig} LinkConfig
 * @typedef {import('./types.js').Packet} Packet
 * @typedef {import('./types.js').SimEvent} SimEvent
 * @typedef {import('./types.js').CongestionState} CongestionState
 * @typedef {import('./types.js').TcpConnectionState} TcpConnectionState
 * @typedef {import('./types.js').SenderOutput} SenderOutput
 * @typedef {import('./types.js').NetworkFeedbackSink} NetworkFeedbackSink
 * @typedef {import('./types.js').LinkState} LinkState
 * @typedef {import('./types.js').PacketView} PacketView
 * @typedef {import('./types.js').FairnessMetrics} FairnessMetrics
 * @typedef {import('./types.js').VisualizationSnapshot} VisualizationSnapshot
 */

export class NotImplementedError extends Error {
  /** @param {string} what e.g. "TcpReno.onNewAck" */
  constructor(what) {
    super(`${what} is not implemented yet`);
    this.name = 'NotImplementedError';
  }
}

function notImplemented(self, method) {
  throw new NotImplementedError(`${self.constructor.name}.${method}`);
}

// ---------------------------------------------------------------------------
// Controller -> other modules: scheduling
// ---------------------------------------------------------------------------

/**
 * The only way modules schedule work. Implemented by controller/EventScheduler
 * (and by mocks/MockScheduler for independent testing).
 * Events at equal times fire in the order they were scheduled (FIFO).
 */
export class SchedulerPort {
  /** @returns {number} current simulation time (ms) */
  now() { return notImplemented(this, 'now'); }

  /**
   * @param {number} timeMs absolute time, must be >= now()
   * @param {string} type EventType (or a private type of the domain)
   * @param {string} domain EventDomain that will handle the event
   * @param {any} [payload]
   * @returns {number} event id (for cancel)
   */
  schedule(timeMs, type, domain, payload) { return notImplemented(this, 'schedule'); }

  /** Same as schedule(now() + delayMs, ...). @returns {number} */
  scheduleIn(delayMs, type, domain, payload) { return notImplemented(this, 'scheduleIn'); }

  /** @param {number} eventId @returns {boolean} true if a pending event was cancelled */
  cancel(eventId) { return notImplemented(this, 'cancel'); }
}

// ---------------------------------------------------------------------------
// Congestion module
// ---------------------------------------------------------------------------

/**
 * A pluggable congestion-control algorithm (Reno now; CUBIC, BBR, ... later).
 * It only does window arithmetic on a CongestionState; sequence numbers,
 * duplicate-ACK counting and timers belong to the TcpSender that calls it.
 * One instance per connection; `name` must be set in the constructor.
 */
export class CongestionControlAlgorithm {
  static requiredProperties = ['name'];

  /** Set initial cwnd/ssthresh/phase. @param {CongestionState} cc @param {FlowConfig} flow */
  init(cc, flow) { return notImplemented(this, 'init'); }

  /**
   * Cumulative ACK advanced while NOT in fast recovery.
   * @param {CongestionState} cc
   * @param {{ackedSegments:number, rttSampleMs:number|null, now:number}} info
   */
  onNewAck(cc, info) { return notImplemented(this, 'onNewAck'); }

  /**
   * A duplicate ACK arrived (dupAckCount = 1, 2, 3, ... including while in recovery).
   * @param {CongestionState} cc
   * @param {{dupAckCount:number, now:number}} info
   * @returns {{fastRetransmit:boolean}} true => sender retransmits sndUna now
   */
  onDuplicateAck(cc, info) { return notImplemented(this, 'onDuplicateAck'); }

  /**
   * Cumulative ACK advanced while IN fast recovery.
   * `partial` = ack does not cover cc.recover (NewReno partial ACK).
   * @param {CongestionState} cc
   * @param {{ackedSegments:number, partial:boolean, now:number}} info
   * @returns {{retransmit:boolean}} true => sender retransmits the new sndUna
   */
  onRecoveryAck(cc, info) { return notImplemented(this, 'onRecoveryAck'); }

  /** Retransmission timeout fired. @param {CongestionState} cc @param {{now:number}} info */
  onTimeout(cc, info) { return notImplemented(this, 'onTimeout'); }
}

/**
 * Sender side of one TCP connection. Owns sndUna/sndNxt, duplicate-ACK
 * counting, RTO estimation and the CongestionControlAlgorithm.
 * It never touches the scheduler: it returns what it wants done and the
 * controller turns that into packets and timer events.
 */
export class TcpSenderInterface {
  static requiredProperties = ['flowId'];

  /** Connection opens: send the initial window. @returns {SenderOutput} */
  start(now) { return notImplemented(this, 'start'); }

  /** @param {Packet} ack @param {number} now @returns {SenderOutput} */
  onAck(ack, now) { return notImplemented(this, 'onAck'); }

  /** The RTO timer the controller armed has fired. @returns {SenderOutput} */
  onRetransmissionTimeout(now) { return notImplemented(this, 'onRetransmissionTimeout'); }

  /** @returns {Omit<TcpConnectionState,'hostId'|'active'>} */
  getState() { return notImplemented(this, 'getState'); }
}

// ---------------------------------------------------------------------------
// Network module
// ---------------------------------------------------------------------------

export class NetworkModel {
  /**
   * Build nodes, links, routes and receivers from the config. Called on every reset.
   * @param {NetworkConfig} config
   * @param {SchedulerPort} scheduler
   * @param {NetworkFeedbackSink} feedback
   * @param {import('./rng.js').Rng} rng
   */
  build(config, scheduler, feedback, rng) { return notImplemented(this, 'build'); }

  /** Create the receiver for a flow (flow joins). @param {FlowConfig} flow */
  attachFlow(flow) { return notImplemented(this, 'attachFlow'); }

  /** Flow leaves: drop its queued/in-flight packets. @param {string} flowId */
  detachFlow(flowId) { return notImplemented(this, 'detachFlow'); }

  /** Inject a DATA packet at its source host. @param {Packet} packet @param {number} now */
  sendPacket(packet, now) { return notImplemented(this, 'sendPacket'); }

  /** Handle an event whose domain is NETWORK. @param {SimEvent} event */
  handleEvent(event) { return notImplemented(this, 'handleEvent'); }

  /** Change link parameters at run time. @param {string} linkId @param {Partial<LinkConfig>} changes */
  updateLink(linkId, changes, now) { return notImplemented(this, 'updateLink'); }

  /** @returns {number} current capacity of the bottleneck link */
  getBottleneckCapacityBps() { return notImplemented(this, 'getBottleneckCapacityBps'); }

  /** @returns {LinkState[]} one entry per link direction */
  getLinkStates(now) { return notImplemented(this, 'getLinkStates'); }

  /** @returns {PacketView[]} packets currently propagating */
  getPacketsInFlight(now) { return notImplemented(this, 'getPacketsInFlight'); }
}

// ---------------------------------------------------------------------------
// Fairness module
// ---------------------------------------------------------------------------

/**
 * Measures what the simulation actually delivered. It must never feed back
 * into the simulation or force equal shares.
 */
export class FairnessAnalyzerInterface {
  /** Forget everything; read throughputWindowMs etc. @param {NetworkConfig} config */
  reset(config) { return notImplemented(this, 'reset'); }

  /** @param {{flowId:string, hostId:string, baseRttMs:number|null}} flow */
  onFlowStarted(flow, now) { return notImplemented(this, 'onFlowStarted'); }

  onFlowStopped(flowId, now) { return notImplemented(this, 'onFlowStopped'); }

  /** In-order bytes delivered to the receiver of `flowId` (goodput). */
  recordDelivery(flowId, bytes, now) { return notImplemented(this, 'recordDelivery'); }

  /** Bottleneck capacity is (now) `capacityBps`. Called at start and on every change. */
  recordCapacity(capacityBps, now) { return notImplemented(this, 'recordCapacity'); }

  /** Compute a sample, append it to the history and return it. @returns {FairnessMetrics} */
  computeMetrics(now) { return notImplemented(this, 'computeMetrics'); }

  /** @returns {FairnessMetrics[]} */
  getHistory() { return notImplemented(this, 'getHistory'); }
}

// ---------------------------------------------------------------------------
// Controller public API (used by the visualization and by headless tests)
// ---------------------------------------------------------------------------

export class SimulationControllerAPI {
  /** Load a config and reset to time 0 (state IDLE). @param {NetworkConfig} config */
  configure(config) { return notImplemented(this, 'configure'); }

  start() { return notImplemented(this, 'start'); }
  pause() { return notImplemented(this, 'pause'); }
  resume() { return notImplemented(this, 'resume'); }

  /** Advance by `deltaMs` of sim time (default: one snapshot interval) and publish a snapshot. */
  step(deltaMs) { return notImplemented(this, 'step'); }

  /** Back to time 0 with the current config. */
  reset() { return notImplemented(this, 'reset'); }

  /** @param {number} multiplier sim-ms per real-ms */
  setSpeed(multiplier) { return notImplemented(this, 'setSpeed'); }

  /** A device/connection joins now. @param {FlowConfig} flow */
  addFlow(flow) { return notImplemented(this, 'addFlow'); }

  /** A connection leaves now. */
  removeFlow(flowId) { return notImplemented(this, 'removeFlow'); }

  /** Change a link now (e.g. bottleneck bandwidth). */
  updateLink(linkId, changes) { return notImplemented(this, 'updateLink'); }

  /** @returns {string} SimState */
  getState() { return notImplemented(this, 'getState'); }

  /** @returns {NetworkConfig} */
  getConfig() { return notImplemented(this, 'getConfig'); }

  /** @returns {VisualizationSnapshot} */
  getSnapshot() { return notImplemented(this, 'getSnapshot'); }

  /** Subscribe to a Topic. @returns {() => void} unsubscribe */
  on(topic, handler) { return notImplemented(this, 'on'); }

  /** Headless: process all events up to timeMs synchronously. @returns {VisualizationSnapshot} */
  runUntil(timeMs) { return notImplemented(this, 'runUntil'); }
}

// ---------------------------------------------------------------------------
// Visualization views
// ---------------------------------------------------------------------------

export class ViewInterface {
  /** @param {HTMLElement} container */
  mount(container) { return notImplemented(this, 'mount'); }

  /** @param {VisualizationSnapshot} snapshot */
  render(snapshot) { return notImplemented(this, 'render'); }

  /** Clear accumulated history (simulation was reset or reconfigured). */
  reset() { return notImplemented(this, 'reset'); }
}

// ---------------------------------------------------------------------------
// Runtime contract checking
// ---------------------------------------------------------------------------

function interfaceMethods(Iface) {
  return Object.getOwnPropertyNames(Iface.prototype).filter((n) => n !== 'constructor');
}

/**
 * Names of interface methods/properties that `obj` lacks or has not overridden.
 * @param {object} obj
 * @param {Function} Iface one of the classes above
 * @returns {string[]}
 */
export function missingMembers(obj, Iface) {
  const missing = [];
  for (const name of interfaceMethods(Iface)) {
    if (typeof obj[name] !== 'function' || obj[name] === Iface.prototype[name]) missing.push(`${name}()`);
  }
  for (const prop of Iface.requiredProperties ?? []) {
    if (obj[prop] === undefined) missing.push(prop);
  }
  return missing;
}

/** Throw if `obj` does not satisfy `Iface`. */
export function assertImplements(obj, Iface, label = obj?.constructor?.name ?? 'object') {
  const missing = missingMembers(obj, Iface);
  if (missing.length > 0) {
    throw new TypeError(`${label} does not implement ${Iface.name}: missing ${missing.join(', ')}`);
  }
  return obj;
}
