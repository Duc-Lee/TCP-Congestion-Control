/**
 * Retransmission-timeout estimator (RFC 6298).
 * OWNER: feature/congestion-control
 *
 *   first sample R:  SRTT = R, RTTVAR = R/2
 *   later samples:   RTTVAR = (1-beta)*RTTVAR + beta*|SRTT-R|,  SRTT = (1-alpha)*SRTT + alpha*R
 *   RTO = clamp(SRTT + max(G, K*RTTVAR), minRto, maxRto)
 *   on timeout: RTO = min(2*RTO, maxRto)   (exponential backoff)
 *
 * RFC 6298 says minRto = 1 s; we default to 200 ms (like Linux) so that
 * timeouts are visible in short simulations. Document the choice in the report.
 */
import { NotImplementedError } from '../shared/interfaces.js';

export const RTO_DEFAULTS = Object.freeze({
  initialRtoMs: 1000,
  minRtoMs: 200,
  maxRtoMs: 60_000,
  alpha: 1 / 8,
  beta: 1 / 4,
  k: 4,
  clockGranularityMs: 1,
});

export class RtoEstimator {
  constructor(options = {}) {
    this.options = { ...RTO_DEFAULTS, ...options };
    /** @type {number|null} */ this.srttMs = null;
    /** @type {number|null} */ this.rttvarMs = null;
    this.rtoMs = this.options.initialRtoMs;
  }

  /** Feed one RTT measurement (never from a retransmitted segment — Karn's rule). */
  onRttSample(rttMs) {
    // TODO(congestion): RFC 6298 section 2.2 / 2.3.
    throw new NotImplementedError('RtoEstimator.onRttSample');
  }

  /** Timer expired: double the RTO (bounded by maxRtoMs). */
  backoff() {
    // TODO(congestion): RFC 6298 section 5.5.
    throw new NotImplementedError('RtoEstimator.backoff');
  }
}
