/**
 * Shared data structures (JSDoc typedefs, no runtime code).
 *
 * UNIT CONVENTIONS — used everywhere, never mixed:
 *   time        milliseconds of SIMULATED time (float)
 *   sizes       bytes
 *   rates       bits per second (bps)
 *   windows     segments (1 segment = flow.mssBytes); cwnd may be fractional
 *   sequence #  segment numbers 0, 1, 2, ... (not byte offsets)
 *   ackNo       cumulative: the next segment the receiver expects
 *
 * Import a type in another file with:
 *   /** @typedef {import('../shared/types.js').FlowConfig} FlowConfig *\/
 */

// ---------------------------------------------------------------------------
// Network configuration
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} NodeConfig
 * @property {string} id                 Unique node id, e.g. "S1", "R1", "D1".
 * @property {'host'|'router'} type      See NodeType.
 * @property {string} [label]
 * @property {{x:number,y:number}} [position]  Layout hint in [0,1]x[0,1] for the topology view.
 */

/**
 * Full-duplex link. The network module models each direction separately
 * (its own queue at the transmitting end).
 * @typedef {Object} LinkConfig
 * @property {string} id
 * @property {string} a                  Node id of one end.
 * @property {string} b                  Node id of the other end.
 * @property {number} bandwidthBps
 * @property {number} propDelayMs        One-way propagation delay.
 * @property {number} bufferPackets      Drop-tail queue capacity at each transmitting end.
 * @property {number} [lossRate]         Random loss probability per packet, 0..1 (default 0).
 */

/**
 * One TCP connection. Several flows may share the same source host
 * (scenario 8: fairness per connection vs per device).
 * @typedef {Object} FlowConfig
 * @property {string} id                 e.g. "F1".
 * @property {string} srcNodeId          Sender host (= the "device").
 * @property {string} dstNodeId          Receiver host.
 * @property {string} [label]
 * @property {string} algorithm          Congestion-control algorithm name, e.g. "reno".
 * @property {number} startMs            When the connection opens.
 * @property {number|null} stopMs        When it closes (null = runs to the end).
 * @property {number} mssBytes           Segment size on the wire (headers included, for simplicity).
 * @property {number} ackBytes           ACK size on the wire.
 * @property {number} initialCwnd        Segments.
 * @property {number} initialSsthresh    Segments.
 * @property {number} rwnd               Receiver window advertised by the receiver, segments.
 * @property {number} [targetRttMs]      Base RTT the scenario was built for (informational).
 * @property {string} [color]            Display colour (assigned by config.js).
 */

/**
 * @typedef {Object} TimelineEntry
 * @property {number} atMs
 * @property {'SET_LINK'|'ADD_FLOW'|'REMOVE_FLOW'} action   See TimelineAction.
 * @property {string} [linkId]
 * @property {Partial<LinkConfig>} [changes]
 * @property {FlowConfig} [flow]
 * @property {string} [flowId]
 * @property {string} [note]             Shown in the event log.
 */

/**
 * @typedef {Object} SimulationSettings
 * @property {number} durationMs
 * @property {number} seed               Seed for the shared RNG (reproducible runs).
 * @property {number} snapshotIntervalMs How often (sim time) a VisualizationSnapshot is published.
 * @property {number} metricsIntervalMs  How often fairness metrics are sampled.
 * @property {number} throughputWindowMs Sliding window for "current" throughput.
 * @property {number} speed              Sim-ms advanced per real ms when running in the browser.
 */

/**
 * The single configuration object every module receives.
 * @typedef {Object} NetworkConfig
 * @property {string} schemaVersion
 * @property {string} scenarioId
 * @property {string} title
 * @property {SimulationSettings} simulation
 * @property {{nodes: NodeConfig[], links: LinkConfig[], bottleneckLinkId: string}} topology
 * @property {FlowConfig[]} flows
 * @property {TimelineEntry[]} timeline
 */

// ---------------------------------------------------------------------------
// Packets
// ---------------------------------------------------------------------------

/**
 * DATA and ACK share one shape (see packets.js for the factories).
 * @typedef {Object} Packet
 * @property {number} id                 Globally unique.
 * @property {'DATA'|'ACK'} kind
 * @property {string} flowId
 * @property {string} srcNodeId
 * @property {string} dstNodeId
 * @property {number} sizeBytes
 * @property {number} createdAt          Sim time the packet was created.
 * @property {number} [seq]              DATA: segment number.
 * @property {boolean} [isRetransmit]    DATA: true if this seq was sent before.
 * @property {number} [ackNo]            ACK: cumulative ACK, next expected segment.
 * @property {number} [rwnd]             ACK: advertised receiver window (segments).
 * @property {number} [echoTimestamp]    ACK: createdAt of the DATA packet that triggered it (RTT sample).
 * @property {number} [triggerSeq]       ACK: seq of the DATA packet that triggered it.
 */

// ---------------------------------------------------------------------------
// Events and scheduling
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} SimEvent
 * @property {number} id                 Unique, increasing; used for cancel() and as FIFO tie-break.
 * @property {number} time               Absolute sim time (ms).
 * @property {string} type               EventType or a module-private type.
 * @property {'controller'|'network'|'sender'} domain   Who handles it.
 * @property {any} payload
 * @property {boolean} [cancelled]
 */

// ---------------------------------------------------------------------------
// TCP connection state (congestion module -> everyone)
// ---------------------------------------------------------------------------

/**
 * Mutable congestion variables that a CongestionControlAlgorithm reads/writes.
 * The TcpSender owns this object and keeps flightSize/rwnd up to date.
 * @typedef {Object} CongestionState
 * @property {number} cwnd
 * @property {number} ssthresh
 * @property {'SLOW_START'|'CONGESTION_AVOIDANCE'|'FAST_RECOVERY'} phase
 * @property {number} flightSize         sndNxt - sndUna (segments outstanding).
 * @property {number} rwnd
 * @property {number} recover            Highest seq sent when fast recovery began (NewReno).
 */

/**
 * Read-only view of one connection, used by controller, fairness and visualization.
 * @typedef {Object} TcpConnectionState
 * @property {string} flowId
 * @property {string} hostId             = FlowConfig.srcNodeId
 * @property {string} algorithm
 * @property {boolean} active
 * @property {string} phase
 * @property {number} cwnd
 * @property {number} ssthresh
 * @property {number} rwnd
 * @property {number} flightSize
 * @property {number} sndUna             Oldest unacknowledged segment.
 * @property {number} sndNxt             Next new segment to send.
 * @property {number} dupAcks
 * @property {number|null} srttMs
 * @property {number|null} rttvarMs
 * @property {number} rtoMs
 * @property {number} segmentsSent       Including retransmissions.
 * @property {number} retransmits
 * @property {number} timeouts
 * @property {number} fastRetransmits
 */

/**
 * One segment the sender wants transmitted now.
 * @typedef {Object} SegmentToSend
 * @property {number} seq
 * @property {boolean} isRetransmit
 */

/**
 * What a TcpSender asks the controller to do after an input.
 * @typedef {Object} SenderOutput
 * @property {SegmentToSend[]} segments
 * @property {{action:'SET'|'CLEAR'|'NONE', deadlineMs?: number}} timer
 */

// ---------------------------------------------------------------------------
// Network feedback (network -> controller)
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} DeliveryInfo
 * @property {string} flowId
 * @property {number} seq
 * @property {number} sizeBytes
 * @property {boolean} duplicate         Segment had already been received.
 * @property {number} newlyInOrderSegments  How many segments became deliverable in order (goodput).
 * @property {number} ackNo              Cumulative ACK the receiver is about to send.
 */

/**
 * @typedef {Object} DropInfo
 * @property {string} reason             DropReason.
 * @property {string|null} linkId
 * @property {string|null} nodeId
 */

/**
 * Implemented by the controller, called by the network.
 * @typedef {Object} NetworkFeedbackSink
 * @property {(ack: Packet, now: number) => void} onAckArrived           ACK reached the sender host.
 * @property {(packet: Packet, info: DeliveryInfo, now: number) => void} onDataDelivered  DATA reached the receiver host.
 * @property {(packet: Packet, info: DropInfo, now: number) => void} onPacketDropped
 */

/**
 * State of one direction of a link (network -> visualization).
 * @typedef {Object} LinkState
 * @property {string} linkId
 * @property {string} from
 * @property {string} to
 * @property {number} bandwidthBps
 * @property {number} propDelayMs
 * @property {number} bufferPackets
 * @property {number} queueLength        Packets waiting (excluding the one being transmitted).
 * @property {number} utilization        0..1, fraction of time busy over the recent window.
 * @property {number} bytesTransmitted   Cumulative.
 * @property {number} packetsDropped     Cumulative.
 */

/**
 * A packet currently on a wire, for animation.
 * @typedef {Object} PacketView
 * @property {number} packetId
 * @property {string} flowId
 * @property {'DATA'|'ACK'} kind
 * @property {number|null} seq
 * @property {number|null} ackNo
 * @property {string} linkId
 * @property {string} from
 * @property {string} to
 * @property {number} progress           0 = leaving `from`, 1 = arriving at `to`.
 * @property {boolean} isRetransmit
 */

// ---------------------------------------------------------------------------
// Metrics (fairness module -> controller -> visualization)
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} FlowThroughputMetrics
 * @property {string} flowId
 * @property {string} hostId
 * @property {boolean} active
 * @property {number} throughputBps      Goodput over the last throughputWindowMs.
 * @property {number} averageThroughputBps  Goodput averaged over the flow's active lifetime.
 * @property {number} bytesDelivered     Cumulative in-order bytes at the receiver.
 * @property {number} fairShareBps       capacity / number of active flows (0 if inactive).
 * @property {number} shareOfFair        throughputBps / fairShareBps (1 = exactly fair).
 * @property {number|null} baseRttMs
 */

/**
 * @typedef {Object} HostThroughputMetrics
 * @property {string} hostId
 * @property {string[]} flowIds          Active flows of this host.
 * @property {number} throughputBps
 * @property {number} fairShareBps       capacity / number of active hosts.
 */

/**
 * @typedef {Object} FairnessMetrics
 * @property {number} time
 * @property {number} windowMs
 * @property {number} activeFlowCount
 * @property {number} activeHostCount
 * @property {number} capacityBps        Current bottleneck capacity.
 * @property {number} totalThroughputBps
 * @property {number} utilization        totalThroughputBps / capacityBps.
 * @property {number} fairShareBps       Theoretical equal allocation per flow.
 * @property {number|null} jainIndexFlows   Over active flows (null if none).
 * @property {number|null} jainIndexHosts   Over active hosts (null if none).
 * @property {FlowThroughputMetrics[]} perFlow
 * @property {HostThroughputMetrics[]} perHost
 */

// ---------------------------------------------------------------------------
// Visualization
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} LogEntry
 * @property {number} time
 * @property {'info'|'warn'|'error'} level
 * @property {string} source             Module name.
 * @property {string} message
 */

/**
 * Everything the UI needs to draw one frame. Published on Topic.SNAPSHOT.
 * The visualization keeps its own time-series history from successive snapshots.
 * @typedef {Object} VisualizationSnapshot
 * @property {string} schemaVersion
 * @property {number} time
 * @property {string} state              SimState.
 * @property {string} scenarioId
 * @property {NetworkConfig['topology']} topology
 * @property {FlowConfig[]} flows        Every flow configured so far (labels, colours, start/stop).
 * @property {TcpConnectionState[]} connections   Flows that have started (active or finished).
 * @property {LinkState[]} links
 * @property {PacketView[]} packets
 * @property {FairnessMetrics|null} fairness   Latest sample (may be older than `time`).
 * @property {LogEntry[]} log           Entries since the previous snapshot.
 */

export {};
