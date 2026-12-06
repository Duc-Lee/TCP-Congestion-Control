/**
 * TcpSender — sender side of one TCP connection.
 * OWNER: feature/congestion-control
 *
 * Owns sequence state (sndUna, sndNxt), duplicate-ACK counting, the RTO
 * estimator and a pluggable CongestionControlAlgorithm. It never schedules
 * anything: every method returns a SenderOutput that the controller executes.
 *
 * Usable window = min(cwnd, rwnd) - flightSize   (segments; floor before sending)
 */
import { CongestionPhase, TimerAction } from '../shared/constants.js';
import { NotImplementedError, TcpSenderInterface } from '../shared/interfaces.js';
import { createAlgorithm } from './registry.js';
import { RtoEstimator } from './rto-estimator.js';

export class TcpSender extends TcpSenderInterface {
  /**
   * @param {import('../shared/types.js').FlowConfig} flow
   * @param {{algorithm?: import('../shared/interfaces.js').CongestionControlAlgorithm, rto?: RtoEstimator}} [deps]
   */
  constructor(flow, deps = {}) {
    super();
    this.flowId = flow.id;
    this.flow = flow;
    this.algorithm = deps.algorithm ?? createAlgorithm(flow.algorithm);
    this.rto = deps.rto ?? new RtoEstimator();

    /** @type {import('../shared/types.js').CongestionState} */
    this.cc = { cwnd: 0, ssthresh: 0, phase: CongestionPhase.SLOW_START, flightSize: 0, rwnd: flow.rwnd, recover: -1 };
    this.algorithm.init(this.cc, flow);

    this.sndUna = 0; // oldest unacknowledged segment
    this.sndNxt = 0; // next new segment
    this.dupAcks = 0;
    this.counters = { segmentsSent: 0, retransmits: 0, timeouts: 0, fastRetransmits: 0 };
  }

  start(now) {
    // TODO(congestion): send min(cwnd, rwnd) new segments; arm the RTO timer.
    throw new NotImplementedError('TcpSender.start');
  }

  onAck(ack, now) {
    // TODO(congestion):
    //  1. update rwnd from ack.rwnd
    //  2. ack.ackNo > sndUna  (new data acked):
    //       - RTT sample from now - ack.echoTimestamp (skip if it acked a retransmission: Karn)
    //       - if phase === FAST_RECOVERY -> algorithm.onRecoveryAck(...) (partial = ackNo <= cc.recover)
    //         else -> algorithm.onNewAck(...)
    //       - sndUna = ackNo, dupAcks = 0, restart timer (CLEAR if nothing outstanding)
    //  3. ack.ackNo === sndUna && flightSize > 0  (duplicate):
    //       - dupAcks++; algorithm.onDuplicateAck(...); fastRetransmit -> resend sndUna, set cc.recover = sndNxt - 1
    //  4. older ACK: ignore
    //  5. send as many new segments as the window allows; keep cc.flightSize in sync
    throw new NotImplementedError('TcpSender.onAck');
  }

  onRetransmissionTimeout(now) {
    // TODO(congestion): algorithm.onTimeout; rto.backoff(); retransmit sndUna
    //   (go-back-N: sndNxt = sndUna + 1, or keep sndNxt — document your choice); timer SET.
    throw new NotImplementedError('TcpSender.onRetransmissionTimeout');
  }

  getState() {
    return {
      flowId: this.flowId,
      algorithm: this.algorithm.name,
      phase: this.cc.phase,
      cwnd: this.cc.cwnd,
      ssthresh: this.cc.ssthresh,
      rwnd: this.cc.rwnd,
      flightSize: this.sndNxt - this.sndUna,
      sndUna: this.sndUna,
      sndNxt: this.sndNxt,
      dupAcks: this.dupAcks,
      srttMs: this.rto.srttMs,
      rttvarMs: this.rto.rttvarMs,
      rtoMs: this.rto.rtoMs,
      ...this.counters,
    };
  }

  /** @returns {{action: string, deadlineMs?: number}} helper for building SenderOutput.timer */
  timerSet(now) {
    return { action: TimerAction.SET, deadlineMs: now + this.rto.rtoMs };
  }
}
