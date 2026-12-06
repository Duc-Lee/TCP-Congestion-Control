/**
 * MockTcpSender: a deliberately simple AIMD sender ("Tahoe-lite").
 *   - slow start / congestion avoidance growth
 *   - 3 duplicate ACKs: retransmit sndUna, ssthresh = cwnd = flight/2 (NO fast recovery / window inflation)
 *   - timeout: go-back-N from sndUna with cwnd = 1, fixed 1 s RTO with backoff (NO RTT estimation)
 * Lets the network and controller teams test without the real Reno.
 */
import { CongestionPhase, TimerAction } from '../constants.js';
import { TcpSenderInterface } from '../interfaces.js';

const INITIAL_RTO_MS = 1000;

export class MockTcpSender extends TcpSenderInterface {
  /** @param {import('../types.js').FlowConfig} flow */
  constructor(flow) {
    super();
    this.flowId = flow.id;
    this.flow = flow;
    this.cwnd = flow.initialCwnd;
    this.ssthresh = flow.initialSsthresh;
    this.rwnd = flow.rwnd;
    this.sndUna = 0;
    this.sndNxt = 0;
    this.highestSent = -1;
    this.dupAcks = 0;
    this.rtoMs = INITIAL_RTO_MS;
    this.timerRunning = false;
    this.counters = { segmentsSent: 0, retransmits: 0, timeouts: 0, fastRetransmits: 0 };
  }

  get flightSize() {
    return this.sndNxt - this.sndUna;
  }

  start(now) {
    return this.#output(now, [], true);
  }

  onAck(ack, now) {
    this.rwnd = ack.rwnd ?? this.rwnd;
    if (ack.ackNo > this.sndUna) {
      const acked = ack.ackNo - this.sndUna;
      this.sndUna = ack.ackNo;
      this.sndNxt = Math.max(this.sndNxt, this.sndUna);
      this.dupAcks = 0;
      this.rtoMs = INITIAL_RTO_MS;
      this.cwnd += this.cwnd < this.ssthresh ? acked : acked / this.cwnd;
      return this.#output(now, [], true);
    }
    if (ack.ackNo === this.sndUna && this.flightSize > 0) {
      this.dupAcks++;
      if (this.dupAcks === 3) {
        this.ssthresh = Math.max(this.flightSize / 2, 2);
        this.cwnd = this.ssthresh;
        this.counters.fastRetransmits++;
        this.counters.retransmits++;
        this.counters.segmentsSent++;
        return this.#output(now, [{ seq: this.sndUna, isRetransmit: true }], true);
      }
    }
    return this.#output(now, [], false);
  }

  onRetransmissionTimeout(now) {
    this.counters.timeouts++;
    this.ssthresh = Math.max(this.flightSize / 2, 2);
    this.cwnd = 1;
    this.sndNxt = this.sndUna; // go-back-N
    this.dupAcks = 0;
    this.rtoMs = Math.min(this.rtoMs * 2, 60_000);
    this.timerRunning = false;
    return this.#output(now, [], true);
  }

  getState() {
    return {
      flowId: this.flowId,
      algorithm: 'mock-aimd',
      phase: this.cwnd < this.ssthresh ? CongestionPhase.SLOW_START : CongestionPhase.CONGESTION_AVOIDANCE,
      cwnd: this.cwnd, ssthresh: this.ssthresh, rwnd: this.rwnd, flightSize: this.flightSize,
      sndUna: this.sndUna, sndNxt: this.sndNxt, dupAcks: this.dupAcks,
      srttMs: null, rttvarMs: null, rtoMs: this.rtoMs,
      ...this.counters,
    };
  }

  /** Fill the window, then decide what to do with the RTO timer. */
  #output(now, segments, restartTimer) {
    const limit = this.sndUna + Math.floor(Math.min(this.cwnd, this.rwnd));
    while (this.sndNxt < limit) {
      const isRetransmit = this.sndNxt <= this.highestSent;
      segments.push({ seq: this.sndNxt, isRetransmit });
      if (isRetransmit) this.counters.retransmits++;
      this.counters.segmentsSent++;
      this.highestSent = Math.max(this.highestSent, this.sndNxt);
      this.sndNxt++;
    }
    let timer = { action: TimerAction.NONE };
    if (this.flightSize === 0) {
      timer = { action: TimerAction.CLEAR };
      this.timerRunning = false;
    } else if (restartTimer || !this.timerRunning) {
      timer = { action: TimerAction.SET, deadlineMs: now + this.rtoMs };
      this.timerRunning = true;
    }
    return { segments, timer };
  }
}
