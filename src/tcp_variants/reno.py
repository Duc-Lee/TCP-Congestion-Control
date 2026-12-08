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
        self.metrics = metrics
        self.mss = mss

        self.cwnd = float(initial_cwnd)
        self.ssthresh = float(initial_ssthresh)
        self.next_seq = 0
        self.last_ack = 0
        self.dup_ack_count = 0

        self.rto = 1.0
        self.srtt = None
        self.rttvar = None
        self.rto_timer_seq = None
        self.in_fast_recovery = False
        self.recovery_point = 0

        self.total_bytes_sent = 0
        self.total_bytes_acked = 0
        self.send_times = {}
        self.received_packets = set()

    def start(self):
        self._send_data()

    def _send_data(self):
        while self.next_seq < self.last_ack + int(self.cwnd):
            packet = Packet(seq_num=self.next_seq, size=self.mss)
            self.send_times[self.next_seq] = self.scheduler.current_time

            seq = self.next_seq
            enqueued = self.link.enqueue(
                packet,
                on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
            )

            if enqueued:
                self.total_bytes_sent += self.mss
                if self.rto_timer_seq is None:
                    self._start_rto_timer()
            else:
                break

            self.next_seq += 1

        self.metrics.record_cwnd(self.flow_id, self.scheduler.current_time, self.cwnd)
        self.metrics.record_ssthresh(self.flow_id, self.scheduler.current_time, self.ssthresh)

    def _on_packet_delivered(self, seq_num: int):
        self.received_packets.add(seq_num)

        expected_ack = self.last_ack
        while expected_ack in self.received_packets:
            expected_ack += 1

        if expected_ack > self.last_ack:
            rtt = self.link.propagation_delay
            self.scheduler.schedule(rtt, self._handle_ack_arrival, expected_ack - 1)
        else:
            rtt = self.link.propagation_delay
            self.scheduler.schedule(rtt, self._handle_ack_arrival, self.last_ack)

    def _handle_ack_arrival(self, ack_num: int):
        current_time = self.scheduler.current_time

        if ack_num < self.last_ack:
            return

        if ack_num in self.send_times:
            rtt_sample = current_time - self.send_times[ack_num]
            self._update_rto(rtt_sample)
            self.metrics.record_rtt(self.flow_id, current_time, rtt_sample)
            del self.send_times[ack_num]

        if ack_num >= self.last_ack:
            bytes_acked = (ack_num - self.last_ack + 1) * self.mss
            self.total_bytes_acked += bytes_acked

            self.last_ack = ack_num + 1
            self.dup_ack_count = 0
            self._cancel_rto_timer()

            if self.in_fast_recovery:
                if ack_num >= self.recovery_point:
                    self.in_fast_recovery = False
                    self.cwnd = self.ssthresh
                else:
                    self.cwnd = self.ssthresh
            else:
                if self.cwnd < self.ssthresh:
                    self.cwnd += 1.0
                else:
                    self.cwnd += 1.0 / self.cwnd

            self._send_data()
            if self.last_ack < self.next_seq:
                self._start_rto_timer()

    def _fast_retransmit(self):
        self.ssthresh = max(self.cwnd / 2.0, 2.0)
        self.cwnd = self.ssthresh + 3.0
        self.in_fast_recovery = True
        self.recovery_point = self.next_seq

        self.send_times[self.last_ack] = self.scheduler.current_time
        packet = Packet(seq_num=self.last_ack, size=self.mss)
        seq = self.last_ack
        self.link.enqueue(
            packet,
            on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
        )

        self._send_data()

    def _handle_timeout(self, seq_num: int):
        if seq_num < self.last_ack:
            return

        self.ssthresh = max(self.cwnd / 2.0, 2.0)
        self.cwnd = 1.0
        self.in_fast_recovery = False
        self.dup_ack_count = 0

        self.rto = min(self.rto * 2, 60.0)

        self.send_times[self.last_ack] = self.scheduler.current_time
        packet = Packet(seq_num=self.last_ack, size=self.mss)
        seq = self.last_ack
        self.link.enqueue(
            packet,
            on_delivered=lambda pkt, s=seq: self._on_packet_delivered(s)
        )

        self._start_rto_timer()
        self._send_data()

    def _start_rto_timer(self):
        self._cancel_rto_timer()
        self.rto_timer_seq = self.last_ack
        self.scheduler.schedule(self.rto, self._handle_timeout, self.last_ack)

    def _cancel_rto_timer(self):
        self.rto_timer_seq = None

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
