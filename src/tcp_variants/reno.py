from typing import Optional
from ..simulator.scheduler import EventScheduler
from ..network.link import BottleneckLink
from ..network.packet import Packet
from ..metrics.collector import MetricsCollector


class TCPReno:
    def __init__(self,
                 flow_id: int,
                 scheduler: EventScheduler,
                 link: BottleneckLink,
                 metrics: MetricsCollector,
                 initial_cwnd: int = 1,
                 initial_ssthresh: int = 64,
                 mss: int = 1460):
        self.flow_id = flow_id
        self.scheduler = scheduler
        self.link = link
        if self.link.scheduler is None:
            self.link.scheduler = scheduler
        self.metrics = metrics
        self.mss = mss

        self.cwnd = float(initial_cwnd)
        self.ssthresh = float(initial_ssthresh)
        self.next_seq = 0
        self.last_ack = 0
        self.receiver_expected_seq = 0
        self.dup_ack_count = 0

        self.rto = 1.0
        self.srtt: Optional[float] = None
        self.rttvar: Optional[float] = None
        self._rto_timer_id: Optional[int] = None
        self._timer_generation = 0
        self.in_fast_recovery = False
        self.recovery_point = 0

        self.total_bytes_sent = 0
        self.total_bytes_acked = 0
        self.send_times = {}
        self.retransmitted_seqs = set()
        self.received_packets = set()

    def start(self):
        self._send_data()

    def _send_data(self):
        while self.next_seq < self.last_ack + int(self.cwnd):
            seq = self.next_seq
            packet = Packet(seq_num=seq, size=self.mss)
            if seq in self.send_times:
                self.retransmitted_seqs.add(seq)
            else:
                self.send_times[seq] = self.scheduler.current_time
            self.total_bytes_sent += self.mss

            self.link.enqueue(
                packet,
                on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
            )

            self.next_seq += 1
            if self._rto_timer_id is None:
                self._start_rto_timer()

        self.metrics.record_cwnd(self.flow_id, self.scheduler.current_time, self.cwnd)
        self.metrics.record_ssthresh(self.flow_id, self.scheduler.current_time, self.ssthresh)

    def _on_packet_delivered(self, seq_num: int):
        self.received_packets.add(seq_num)

        while self.receiver_expected_seq in self.received_packets:
            self.receiver_expected_seq += 1

        ack_seq = self.receiver_expected_seq
        self.scheduler.schedule(
            self.link.propagation_delay,
            self._handle_ack_arrival,
            ack_seq
        )

    def _handle_ack_arrival(self, ack_seq: int):
        current_time = self.scheduler.current_time

        if ack_seq < self.last_ack:
            return

        if ack_seq == self.last_ack:
            if self.last_ack >= self.next_seq:
                return
            self.dup_ack_count += 1
            if not self.in_fast_recovery and self.dup_ack_count == 3:
                self._fast_retransmit()
            elif self.in_fast_recovery:
                self.cwnd += 1.0
                self._send_data()
            return

        # New cumulative ACK (ack_seq > self.last_ack)
        newly_acked = ack_seq - self.last_ack
        self.total_bytes_acked += newly_acked * self.mss

        # Karn's algorithm: only sample RTT if acked range wasn't retransmitted
        highest_acked_seq = ack_seq - 1
        any_retransmitted = any(
            s in self.retransmitted_seqs for s in range(self.last_ack, ack_seq)
        )
        if not any_retransmitted and highest_acked_seq in self.send_times:
            rtt_sample = current_time - self.send_times[highest_acked_seq]
            self._update_rto(rtt_sample)
            self.metrics.record_rtt(self.flow_id, current_time, rtt_sample)

        for s in list(self.send_times.keys()):
            if s < ack_seq:
                del self.send_times[s]
        self.retransmitted_seqs = {s for s in self.retransmitted_seqs if s >= ack_seq}

        self.last_ack = ack_seq
        if self.next_seq < self.last_ack:
            self.next_seq = self.last_ack
        self.dup_ack_count = 0

        if self.in_fast_recovery:
            self.in_fast_recovery = False
            self.cwnd = self.ssthresh
        else:
            if self.cwnd < self.ssthresh:
                self.cwnd += 1.0
            else:
                self.cwnd += 1.0 / self.cwnd

        if self.last_ack < self.next_seq:
            self._start_rto_timer()
        else:
            self._cancel_rto_timer()

        self._send_data()

    def _fast_retransmit(self):
        self.ssthresh = max(self.cwnd / 2.0, 2.0)
        self.cwnd = self.ssthresh + 3.0
        self.in_fast_recovery = True
        self.recovery_point = self.next_seq

        seq = self.last_ack
        self.retransmitted_seqs.add(seq)
        self.total_bytes_sent += self.mss
        packet = Packet(seq_num=seq, size=self.mss)
        self.link.enqueue(
            packet,
            on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
        )

        self._send_data()

    def _handle_timeout(self, timer_id: int):
        if timer_id != self._rto_timer_id:
            return
        if self.last_ack >= self.next_seq:
            self._cancel_rto_timer()
            return

        self.ssthresh = max(self.cwnd / 2.0, 2.0)
        self.cwnd = 1.0
        self.in_fast_recovery = False
        self.dup_ack_count = 0

        self.rto = min(self.rto * 2.0, 60.0)

        seq = self.last_ack
        self.retransmitted_seqs.add(seq)
        self.next_seq = seq + 1
        self.total_bytes_sent += self.mss
        packet = Packet(seq_num=seq, size=self.mss)
        self.link.enqueue(
            packet,
            on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
        )

        self._start_rto_timer()
        self._send_data()

    def _start_rto_timer(self):
        self._timer_generation += 1
        timer_id = self._timer_generation
        self._rto_timer_id = timer_id
        self.scheduler.schedule(self.rto, self._handle_timeout, timer_id)

    def _cancel_rto_timer(self):
        self._rto_timer_id = None

    def _update_rto(self, rtt_sample: float):
        if self.srtt is None:
            self.srtt = rtt_sample
            self.rttvar = rtt_sample / 2.0
        else:
            alpha = 0.125
            beta = 0.25
            self.rttvar = (1 - beta) * self.rttvar + beta * abs(self.srtt - rtt_sample)
            self.srtt = (1 - alpha) * self.srtt + alpha * rtt_sample

        self.rto = max(self.srtt + 4 * self.rttvar, 0.2)

    def get_throughput_mbps(self, duration: float) -> float:
        if duration <= 0:
            return 0.0
        return (self.total_bytes_sent * 8) / (duration * 1e6)

    def get_goodput_mbps(self, duration: float) -> float:
        if duration <= 0:
            return 0.0
        return (self.total_bytes_acked * 8) / (duration * 1e6)
