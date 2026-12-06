/**
 * Shared enumerations. Every module refers to these constants instead of
 * hard-coding strings, so a typo becomes an `undefined` that tests catch.
 *
 * Changing a value here is a shared-interface change: see src/shared/README.md.
 */

export const SCHEMA_VERSION = '1.0.0';

/** Lifecycle state of the simulation (owned by the controller). */
export const SimState = Object.freeze({
  IDLE: 'idle', // configured, time = 0, not started
  RUNNING: 'running',
  PAUSED: 'paused',
  FINISHED: 'finished', // reached simulation.durationMs
});

export const PacketKind = Object.freeze({
  DATA: 'DATA',
  ACK: 'ACK',
});

/** Congestion-control phase of one TCP connection. */
export const CongestionPhase = Object.freeze({
  SLOW_START: 'SLOW_START',
  CONGESTION_AVOIDANCE: 'CONGESTION_AVOIDANCE',
  FAST_RECOVERY: 'FAST_RECOVERY',
});

/**
 * Which module handles a scheduled event. The controller's dispatcher routes
 * each event by its domain.
 */
export const EventDomain = Object.freeze({
  CONTROLLER: 'controller',
  NETWORK: 'network',
  SENDER: 'sender',
});

/** Discrete-event types. Modules may add private types inside their own domain. */
export const EventType = Object.freeze({
  // domain: controller
  FLOW_START: 'FLOW_START',
  FLOW_STOP: 'FLOW_STOP',
  TIMELINE_ACTION: 'TIMELINE_ACTION',
  METRICS_SAMPLE: 'METRICS_SAMPLE',
  SIMULATION_END: 'SIMULATION_END',
  // domain: sender
  RTO_TIMEOUT: 'RTO_TIMEOUT',
  // domain: network
  TRANSMISSION_COMPLETE: 'TRANSMISSION_COMPLETE', // last bit of a packet has left a link's sender side
  PACKET_ARRIVAL: 'PACKET_ARRIVAL', // packet has fully arrived at the far end of a link
});

/** Actions allowed in NetworkConfig.timeline (dynamic network conditions). */
export const TimelineAction = Object.freeze({
  SET_LINK: 'SET_LINK', // { linkId, changes: Partial<LinkConfig> }
  ADD_FLOW: 'ADD_FLOW', // { flow: FlowConfig }
  REMOVE_FLOW: 'REMOVE_FLOW', // { flowId }
});

export const DropReason = Object.freeze({
  BUFFER_OVERFLOW: 'BUFFER_OVERFLOW',
  RANDOM_LOSS: 'RANDOM_LOSS',
  FLOW_REMOVED: 'FLOW_REMOVED',
  NO_ROUTE: 'NO_ROUTE',
});

export const NodeType = Object.freeze({
  HOST: 'host',
  ROUTER: 'router',
});

/** Timer instruction a TCP sender returns to the controller. */
export const TimerAction = Object.freeze({
  SET: 'SET', // (re)arm the RTO timer at `deadlineMs`
  CLEAR: 'CLEAR', // stop the RTO timer
  NONE: 'NONE', // leave it as it is
});

/** Event-bus topics published by the controller (consumed by visualization). */
export const Topic = Object.freeze({
  SNAPSHOT: 'snapshot', // payload: VisualizationSnapshot
  STATE_CHANGED: 'state-changed', // payload: { state, previous }
  CONFIG_CHANGED: 'config-changed', // payload: NetworkConfig
  FLOW_ADDED: 'flow-added', // payload: FlowConfig
  FLOW_REMOVED: 'flow-removed', // payload: { flowId }
  LOG: 'log', // payload: LogEntry
  ERROR: 'error', // payload: { message, error }
});

/** Flow counts every scenario must support. */
export const SUPPORTED_FLOW_COUNTS = Object.freeze([1, 2, 4, 8]);
