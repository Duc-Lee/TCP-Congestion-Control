/**
 * TCP Reno window arithmetic (RFC 5681), with a hook for NewReno (RFC 6582).
 * OWNER: feature/congestion-control
 *
 * Only cwnd / ssthresh / phase are changed here. The TcpSender handles
 * sequence numbers, duplicate-ACK counting, retransmissions and timers.
 * Units: segments (cwnd may be fractional during congestion avoidance).
 */
import { CongestionPhase } from '../shared/constants.js';
import { CongestionControlAlgorithm, NotImplementedError } from '../shared/interfaces.js';

export const DUP_ACK_THRESHOLD = 3;

export class TcpReno extends CongestionControlAlgorithm {
  constructor() {
    super();
    this.name = 'reno';
  }

  init(cc, flow) {
    cc.cwnd = flow.initialCwnd;
    cc.ssthresh = flow.initialSsthresh;
    cc.phase = CongestionPhase.SLOW_START;
    cc.recover = -1;
  }

  onNewAck(cc, { ackedSegments }) {
    // TODO(congestion):
    //  SLOW_START:            cwnd += ackedSegments  (≈ doubles every RTT); switch phase when cwnd >= ssthresh
    //  CONGESTION_AVOIDANCE:  cwnd += ackedSegments / cwnd  (≈ +1 segment every RTT)
    throw new NotImplementedError('TcpReno.onNewAck');
  }

  onDuplicateAck(cc, { dupAckCount }) {
    // TODO(congestion):
    //  dupAckCount === 3 (not already in recovery):
    //      ssthresh = max(flightSize / 2, 2); cwnd = ssthresh + 3; phase = FAST_RECOVERY
    //      return { fastRetransmit: true }
    //  dupAckCount > 3 in FAST_RECOVERY: cwnd += 1 (window inflation)
    throw new NotImplementedError('TcpReno.onDuplicateAck');
  }

  onRecoveryAck(cc, { partial }) {
    // TODO(congestion):
    //  Reno:     any new ACK ends recovery: cwnd = ssthresh (deflate); phase = CONGESTION_AVOIDANCE
    //  NewReno (optional, recommended): if `partial`, stay in recovery, retransmit next hole,
    //            deflate cwnd by ackedSegments then add 1. Return { retransmit: true }.
    throw new NotImplementedError('TcpReno.onRecoveryAck');
  }

  onTimeout(cc) {
    // TODO(congestion): ssthresh = max(flightSize / 2, 2); cwnd = 1 (loss window); phase = SLOW_START
    throw new NotImplementedError('TcpReno.onTimeout');
  }
}
