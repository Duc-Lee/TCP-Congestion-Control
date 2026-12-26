"""TCP BBRv3 congestion control model (draft-ietf-ccwg-bbr) with packet pacing."""

from typing import Dict, List, Optional, Tuple
from ..constants import (
    BBR_BETA,
    BBR_CWND_GAIN,
    BBR_DRAIN_PACING_GAIN,
    BBR_FULL_BW_ROUNDS,
    BBR_HEADROOM,
    BBR_LOSS_THRESH,
    BBR_MIN_RTT_FILTER_S,
    BBR_PROBE_BW_GAINS,
    BBR_PROBE_RTT_CWND_SEGMENTS,
    BBR_PROBE_RTT_DURATION_S,
    BBR_STARTUP_GROWTH_TARGET,
    BBR_STARTUP_PACING_GAIN,
    MIN_CWND_SEGMENTS,
)
from .base import TCPBase


class TCPBBRv3(TCPBase):
    """Model-based, pacing-driven TCP BBRv3 (STARTUP, DRAIN, PROBE_BW, PROBE_RTT)."""

    variant_name = 'bbrv3'

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)

        # Delivery-rate and round-trip estimators
        self.delivered_bytes: int = 0
        self.delivered_time: float = 0.0
        self._pkt_tx_meta: Dict[int, Tuple[float, int, float]] = {}

        self.round_count: int = 0
        self.next_round_delivered: int = 0
        self._round_start_delivered: int = 0
        self._round_lost_bytes: int = 0
        self.last_round_loss_rate: float = 0.0

        self._bw_cycle_max: List[float] = [0.0, 0.0]
        self.max_bw: float = 0.0  # bytes/s
        self.bw_hi: Optional[float] = None
        self.bw_lo: Optional[float] = None
        self.inflight_hi: Optional[float] = None  # segments
        self.inflight_lo: Optional[float] = None  # segments

        self.min_rtt: Optional[float] = None
        self.min_rtt_stamp: float = 0.0
        self._probe_rtt_min: Optional[float] = None

        # State machine
        self.mode: str = 'STARTUP'
        self.probe_bw_phase: str = 'cruise'
        self.pacing_gain: float = BBR_STARTUP_PACING_GAIN
        self.cwnd_gain: float = BBR_CWND_GAIN
        self.filled_pipe: bool = False
        self._full_bw: float = 0.0
        self._full_bw_count: int = 0
        self._phase_stamp: float = 0.0
        self._probe_up_rounds: int = 0
        self._probe_rtt_done_stamp: Optional[float] = None
        self._probe_rtt_enter_stamp: float = 0.0
        self._round_loss_events: int = 0
        self._round_had_timeout: bool = False
        self._consecutive_partial_acks: int = 0

        # Packet pacing state
        self._next_send_time: float = self.start_time
        self._pacing_scheduled: bool = False

        # Telemetry histories
        self.mode_history: List[Tuple[float, str]] = [(self.start_time, self.mode)]
        self.pacing_rate_history: List[Tuple[float, float]] = []

    def _effective_bw(self) -> float:
        """Return bounded operating bandwidth estimate in bytes/s."""
        bw = self.max_bw
        if bw <= 0.0:
            return 0.0
        # Do not cap pacing by bw_hi/bw_lo while actively probing upward
        if self.mode == 'PROBE_BW' and self.probe_bw_phase == 'up':
            return bw
        if self.bw_hi is not None:
            bw = min(bw, self.bw_hi)
        if self.bw_lo is not None:
            bw = min(bw, self.bw_lo)
        return bw

    def _effective_rtt(self) -> float:
        if self.min_rtt is not None:
            return self.min_rtt
        return 2.0 * self.effective_prop_delay()

    def _bdp_segments(self) -> float:
        bw = self._effective_bw()
        if bw <= 0.0:
            return max(self.cwnd, float(BBR_PROBE_RTT_CWND_SEGMENTS))
        return (bw * self._effective_rtt()) / self.mss

    def current_pacing_rate_bps(self) -> float:
        """Return current pacing rate in bytes/s."""
        bw = self._effective_bw()
        if bw > 0.0:
            rate = self.pacing_gain * bw
        else:
            rtt = self._effective_rtt()
            rate = (max(self.cwnd, 2.0) * self.mss / max(rtt, 1e-4)) * self.pacing_gain
        return max(rate, self.mss / 0.2)

    def _set_mode(self, new_mode: str, current_time: float) -> None:
        if new_mode != self.mode:
            self.mode = new_mode
            self._phase_stamp = current_time
            self.mode_history.append((current_time, new_mode))

    def _enter_drain(self, current_time: float) -> None:
        self._set_mode('DRAIN', current_time)
        self.pacing_gain = BBR_DRAIN_PACING_GAIN
        self.cwnd_gain = 1.0

    def _enter_probe_bw(self, phase: str, current_time: float) -> None:
        self._set_mode('PROBE_BW', current_time)
        self.probe_bw_phase = phase
        self._phase_stamp = current_time
        self.pacing_gain = BBR_PROBE_BW_GAINS[phase]
        self.cwnd_gain = BBR_CWND_GAIN
        if phase in ('refill', 'up'):
            self.bw_lo = None
            self.inflight_lo = None
        if phase == 'up':
            self._probe_up_rounds = 0
            # Advance 2-cycle max_bw window at the start of each bandwidth probe
            self._bw_cycle_max = [self._bw_cycle_max[1], 0.0]
            self.max_bw = max(self._bw_cycle_max)

    def _enter_probe_rtt(self, current_time: float) -> None:
        self._set_mode('PROBE_RTT', current_time)
        self.pacing_gain = 1.0
        self.cwnd_gain = 1.0
        self._probe_rtt_done_stamp = None
        self._probe_rtt_enter_stamp = current_time
        self._probe_rtt_min = None

    def _update_target_cwnd(self) -> None:
        if self.mode == 'PROBE_RTT':
            self.cwnd = float(BBR_PROBE_RTT_CWND_SEGMENTS)
            return

        bw = self._effective_bw()
        if bw <= 0.0:
            return

        bdp = self._bdp_segments()
        target = max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self.cwnd_gain * bdp)

        if self.inflight_hi is not None:
            if self.mode == 'PROBE_BW' and self.probe_bw_phase in ('down', 'cruise'):
                headroom_cap = max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self.inflight_hi * (1.0 - BBR_HEADROOM))
                target = min(target, headroom_cap)
            elif self.mode == 'PROBE_BW' and self.probe_bw_phase == 'refill':
                target = min(target, max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self.inflight_hi))

        if self.inflight_lo is not None and not (self.mode == 'PROBE_BW' and self.probe_bw_phase == 'up'):
            target = min(target, max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self.inflight_lo))

        if self.mode == 'STARTUP':
            self.cwnd = max(self.cwnd, target)
        else:
            self.cwnd = target

        self.ssthresh = max(bdp, float(BBR_PROBE_RTT_CWND_SEGMENTS))

    def _on_pacing_timer(self, _data) -> None:
        self._pacing_scheduled = False
        self._send_data()

    def _send_data(self) -> None:
        now = self.scheduler.current_time
        win = self.effective_window()
        pacing_rate = self.current_pacing_rate_bps()
        interval = self.mss / pacing_rate

        while self.next_seq < self.last_ack + win:
            if now < self._next_send_time - 1e-9:
                if not self._pacing_scheduled:
                    self._pacing_scheduled = True
                    self.scheduler.schedule(self._next_send_time - now, self._on_pacing_timer, None)
                break

            seq = self.next_seq
            if seq in self.send_times:
                self.retransmitted_seqs.add(seq)
            else:
                self.send_times[seq] = now
            self._pkt_tx_meta[seq] = (now, self.delivered_bytes, self.delivered_time)
            self.total_bytes_sent += self.mss

            self._enqueue_packet(seq)

            self.next_seq += 1
            if self._rto_timer_id is None:
                self._start_rto_timer()

            self._next_send_time = max(now, self._next_send_time) + interval

        self.metrics.record_cwnd(self.flow_id, now, self.cwnd)
        self.metrics.record_ssthresh(self.flow_id, now, self.ssthresh)
        self.pacing_rate_history.append((now, (pacing_rate * 8.0) / 1e6))

    def _update_delivery_rate(
        self,
        highest_acked_seq: int,
        current_time: float,
        any_retransmitted: bool,
        newly_acked: int,
    ) -> bool:
        """Update 2-cycle max_bw filter and return True if a new RTT round completed."""
        round_started = False
        meta = self._pkt_tx_meta.get(highest_acked_seq)
        if meta is not None:
            tx_time, tx_deliv, tx_deliv_time = meta
            if tx_deliv >= self.next_round_delivered:
                self.next_round_delivered = self.delivered_bytes
                self.round_count += 1
                round_started = True

            # Skip bandwidth sampling on recovery or gap-filling cumulative ACKs
            if (
                newly_acked == 1
                and not any_retransmitted
                and highest_acked_seq not in self.retransmitted_seqs
            ):
                send_elapsed = current_time - tx_time
                ack_elapsed = current_time - tx_deliv_time
                interval = max(send_elapsed, ack_elapsed)
                delivered_delta = self.delivered_bytes - tx_deliv
                if interval > 0.0 and delivered_delta > 0:
                    sample_bw = delivered_delta / interval
                    if sample_bw > self._bw_cycle_max[1]:
                        self._bw_cycle_max[1] = sample_bw
                    self.max_bw = max(self._bw_cycle_max)

        for seq in list(self._pkt_tx_meta.keys()):
            if seq <= highest_acked_seq:
                del self._pkt_tx_meta[seq]

        return round_started

    def _apply_short_term_loss_bounds(self) -> None:
        """Apply BBRv3 short-term beta bounds on lossy rounds during cruise/down."""
        if self.max_bw > 0.0:
            self.bw_lo = self.max_bw * BBR_BETA
        self.inflight_lo = max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self._bdp_segments() * BBR_BETA)

    def _apply_probe_loss_bounds(self, delivered_in_round_segs: float) -> None:
        """Set long-term inflight_hi/bw_hi bounds when probing triggers high loss."""
        bdp = self._bdp_segments()
        if self.max_bw > 0.0:
            self.bw_hi = self.max_bw * BBR_BETA
            self.bw_lo = self.bw_hi

        target_inflight = max(
            float(BBR_PROBE_RTT_CWND_SEGMENTS),
            delivered_in_round_segs,
            max(float(self.flight_size), bdp) * BBR_BETA,
        )
        self.inflight_hi = target_inflight
        self.inflight_lo = target_inflight

    def _advance_state_machine(self, round_started: bool, current_time: float) -> None:
        bdp = self._bdp_segments()
        delivered_in_round_segs = 0.0
        lost_in_round_bytes = 0

        if round_started:
            delivered_in_round = max(self.delivered_bytes - self._round_start_delivered, self.mss)
            delivered_in_round_segs = delivered_in_round / self.mss
            lost_in_round_bytes = self._round_lost_bytes
            round_had_timeout = self._round_had_timeout
            total_in_round = delivered_in_round + lost_in_round_bytes
            self.last_round_loss_rate = lost_in_round_bytes / total_in_round if total_in_round > 0 else 0.0
            self._round_start_delivered = self.delivered_bytes
            self._round_lost_bytes = 0
            self._round_loss_events = 0
            self._round_had_timeout = False

            if self.last_round_loss_rate <= BBR_LOSS_THRESH:
                self.bw_lo = None
                self.inflight_lo = None
            elif self.mode == 'PROBE_BW' and self.probe_bw_phase in ('down', 'cruise'):
                self._apply_short_term_loss_bounds()
        else:
            round_had_timeout = False

        # Enter PROBE_RTT if min_rtt filter window expired
        if (
            self.mode != 'PROBE_RTT'
            and self.min_rtt is not None
            and (current_time - self.min_rtt_stamp) >= BBR_MIN_RTT_FILTER_S
        ):
            self._enter_probe_rtt(current_time)
            self._update_target_cwnd()
            return

        if self.mode == 'STARTUP':
            if round_started:
                high_loss_exit = (
                    self.last_round_loss_rate > BBR_LOSS_THRESH
                    and lost_in_round_bytes >= 3 * self.mss
                )
                if high_loss_exit:
                    self.filled_pipe = True
                    self._apply_probe_loss_bounds(delivered_in_round_segs)
                    self._enter_drain(current_time)
                elif self.max_bw >= self._full_bw * BBR_STARTUP_GROWTH_TARGET:
                    self._full_bw = self.max_bw
                    self._full_bw_count = 0
                elif not round_had_timeout and not self.in_fast_recovery:
                    self._full_bw_count += 1
                    if self._full_bw_count >= BBR_FULL_BW_ROUNDS:
                        self.filled_pipe = True
                        self._enter_drain(current_time)

        elif self.mode == 'DRAIN':
            if self.flight_size <= bdp:
                self._enter_probe_bw('cruise', current_time)

        elif self.mode == 'PROBE_BW':
            elapsed_phase = current_time - self._phase_stamp
            rtt = self._effective_rtt()

            if self.probe_bw_phase == 'down':
                if self.flight_size <= bdp or elapsed_phase >= max(4.0 * rtt, 0.5):
                    self._enter_probe_bw('cruise', current_time)

            elif self.probe_bw_phase == 'cruise':
                if elapsed_phase >= max(12.0 * rtt, 2.0):
                    self._enter_probe_bw('refill', current_time)

            elif self.probe_bw_phase == 'refill':
                if round_started or elapsed_phase >= max(rtt, 0.05):
                    self._enter_probe_bw('up', current_time)

            elif self.probe_bw_phase == 'up':
                if round_started:
                    self._probe_up_rounds += 1
                if round_started and self.last_round_loss_rate > BBR_LOSS_THRESH and lost_in_round_bytes >= 2 * self.mss:
                    self._apply_probe_loss_bounds(delivered_in_round_segs)
                    self._enter_probe_bw('down', current_time)
                elif self.flight_size >= 1.25 * bdp or elapsed_phase >= max(rtt, 0.1):
                    self.inflight_hi = None
                    self.bw_hi = None
                    self._enter_probe_bw('down', current_time)

        elif self.mode == 'PROBE_RTT':
            if self._probe_rtt_done_stamp is None:
                if (
                    self.flight_size <= BBR_PROBE_RTT_CWND_SEGMENTS
                    or (current_time - self._probe_rtt_enter_stamp) >= max(2.0 * self._effective_rtt(), 0.2)
                ):
                    self._probe_rtt_done_stamp = current_time + BBR_PROBE_RTT_DURATION_S
            elif current_time >= self._probe_rtt_done_stamp:
                if self._probe_rtt_min is not None:
                    self.min_rtt = self._probe_rtt_min
                self.min_rtt_stamp = current_time
                if self.filled_pipe:
                    self._enter_probe_bw('cruise', current_time)
                else:
                    self._set_mode('STARTUP', current_time)
                    self.pacing_gain = BBR_STARTUP_PACING_GAIN
                    self.cwnd_gain = BBR_CWND_GAIN

        self._update_target_cwnd()

    def _handle_ack_arrival(self, ack_seq: int) -> None:
        current_time = self.scheduler.current_time

        if ack_seq < self.last_ack:
            return

        if ack_seq == self.last_ack:
            if self.last_ack >= self.next_seq:
                return
            self.dup_ack_count += 1
            if not self.in_fast_recovery and self.dup_ack_count == 3:
                self.fast_retransmit_count += 1
                self._on_three_dup_acks(current_time)
            elif self.in_fast_recovery:
                self._on_additional_dup_ack(current_time)
            return

        newly_acked = ack_seq - self.last_ack
        bytes_acked = newly_acked * self.mss
        self.total_bytes_acked += bytes_acked
        self.delivered_bytes += bytes_acked
        self.delivered_time = current_time
        if hasattr(self.metrics, 'record_ack_bytes'):
            self.metrics.record_ack_bytes(self.flow_id, current_time, bytes_acked)

        # Karn's rule: only update RTT and min_rtt on unambiguous ACKs
        highest_acked_seq = ack_seq - 1
        any_retransmitted = any(
            s in self.retransmitted_seqs for s in range(self.last_ack, ack_seq)
        )
        if not any_retransmitted and highest_acked_seq in self.send_times:
            rtt_sample = current_time - self.send_times[highest_acked_seq]
            self._update_rto(rtt_sample)
            self.metrics.record_rtt(self.flow_id, current_time, rtt_sample)
            if self.mode == 'PROBE_RTT':
                if self._probe_rtt_min is None or rtt_sample < self._probe_rtt_min:
                    self._probe_rtt_min = rtt_sample
            elif self.min_rtt is None:
                self.min_rtt = rtt_sample
                self.min_rtt_stamp = current_time
            elif (
                (current_time - self.min_rtt_stamp) < BBR_MIN_RTT_FILTER_S
                and rtt_sample < self.min_rtt - 1e-9
            ):
                self.min_rtt = rtt_sample
                self.min_rtt_stamp = current_time

        round_started = self._update_delivery_rate(
            highest_acked_seq, current_time, any_retransmitted, newly_acked
        )

        for seq in list(self.send_times.keys()):
            if seq < ack_seq:
                del self.send_times[seq]
        self.retransmitted_seqs = {seq for seq in self.retransmitted_seqs if seq >= ack_seq}

        self.last_ack = ack_seq
        if self.next_seq < self.last_ack:
            self.next_seq = self.last_ack
        self.dup_ack_count = 0

        # Stay in recovery for isolated drops, but break out after repeated
        # partial ACKs (multi-drop burst without SACK) to avoid 1-pkt/RTT stalls.
        if self.in_fast_recovery and ack_seq < self.recovery_point:
            self._consecutive_partial_acks += 1
            if self._consecutive_partial_acks >= 3:
                self.in_fast_recovery = False
                self._consecutive_partial_acks = 0
                self.next_seq = self.last_ack
            else:
                self._round_lost_bytes += self.mss
                self._round_loss_events += 1
                self._retransmit_oldest()
        else:
            self.in_fast_recovery = False
            self._consecutive_partial_acks = 0

        if self.mode == 'STARTUP' and self._effective_bw() <= 0.0:
            self.cwnd += float(newly_acked)

        self._advance_state_machine(round_started, current_time)

        if self.last_ack < self.next_seq:
            self._start_rto_timer()
        else:
            self._cancel_rto_timer()

        self._send_data()

    def _retransmit_oldest(self) -> None:
        now = self.scheduler.current_time
        interval = self.mss / self.current_pacing_rate_bps()
        self._next_send_time = max(now, self._next_send_time) + interval
        super()._retransmit_oldest()

    def _on_three_dup_acks(self, current_time: float) -> None:
        self._round_lost_bytes += self.mss
        self._round_loss_events += 1
        # Exit STARTUP early if Drop-Tail overflow occurs once pipe is already full
        if (
            self.mode == 'STARTUP'
            and self.max_bw > 0.0
            and self.flight_size >= 32
            and self.flight_size > 1.3 * self._bdp_segments()
        ):
            self.filled_pipe = True
            self.inflight_hi = max(float(BBR_PROBE_RTT_CWND_SEGMENTS), self._bdp_segments() * 1.15)
            self._enter_drain(current_time)
            self._update_target_cwnd()
        self.in_fast_recovery = True
        self.recovery_point = self.next_seq
        self._retransmit_oldest()
        self._send_data()

    def _on_additional_dup_ack(self, current_time: float) -> None:
        self._send_data()

    def _on_timeout_cc(self, current_time: float) -> None:
        self._round_lost_bytes += self.mss
        self._round_loss_events += 1
        self._round_had_timeout = True
        self.cwnd = float(MIN_CWND_SEGMENTS)
        self._next_send_time = current_time
