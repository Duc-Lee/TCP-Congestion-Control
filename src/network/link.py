from collections import deque
from typing import Optional, Callable
import random
from .packet import Packet


class BottleneckLink:
    def __init__(self,
                 bandwidth_mbps: float,
                 propagation_delay_ms: float,
                 queue_size_packets: int,
                 packet_loss_rate: float = 0.0,
                 rng: Optional[random.Random] = None,
                 scheduler=None):
        self.bandwidth_mbps = bandwidth_mbps
        self.propagation_delay = propagation_delay_ms / 1000.0
        self.queue_size = queue_size_packets
        self.packet_loss_rate = packet_loss_rate
        self.rng = rng or random.Random()
        self.scheduler = scheduler

        self.queue = deque()
        self.packets_dropped = 0
        self.packets_sent = 0
        self.is_transmitting = False
        self.on_packet_delivered: Optional[Callable] = None

    def enqueue(self, packet: Packet, on_delivered: Optional[Callable] = None) -> bool:
        if self.rng.random() < self.packet_loss_rate:
            self.packets_dropped += 1
            return False

        if len(self.queue) >= self.queue_size:
            self.packets_dropped += 1
            return False

        self.queue.append((packet, on_delivered))

        if not self.is_transmitting:
            self._start_transmission()

        return True

    def _start_transmission(self):
        if not self.queue or self.is_transmitting:
            return

        self.is_transmitting = True
        packet, on_delivered = self.queue.popleft()

        trans_delay = self.transmission_delay(packet.size)

        if self.scheduler:
            self.scheduler.schedule(trans_delay, self._finish_serialization, None)
            self.scheduler.schedule(
                trans_delay + self.propagation_delay,
                self._deliver_packet,
                (packet, on_delivered)
            )

    def _finish_serialization(self, _data):
        self.is_transmitting = False
        self._start_transmission()

    def _deliver_packet(self, data):
        packet, on_delivered = data
        self.packets_sent += 1

        if on_delivered:
            on_delivered(packet)

    def transmission_delay(self, packet_size_bytes: int) -> float:
        bits = packet_size_bytes * 8
        return bits / (self.bandwidth_mbps * 1e6)

    def total_delay(self, packet_size_bytes: int) -> float:
        return self.transmission_delay(packet_size_bytes) + self.propagation_delay
