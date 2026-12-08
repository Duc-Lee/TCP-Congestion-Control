import random
from typing import List
from ..simulator.scheduler import EventScheduler
from ..network.link import BottleneckLink
from ..network.packet import Packet
from ..tcp_variants.reno import TCPReno
from ..metrics.collector import MetricsCollector


class Simulation:
    def __init__(self,
                 num_flows: int,
                 bandwidth_mbps: float,
                 propagation_delay_ms: float,
                 queue_size_packets: int,
                 packet_loss_rate: float = 0.0,
                 seed: int = None):
        self.rng = random.Random(seed)
        self.scheduler = EventScheduler()
        self.link = BottleneckLink(
            bandwidth_mbps=bandwidth_mbps,
            propagation_delay_ms=propagation_delay_ms,
            queue_size_packets=queue_size_packets,
            packet_loss_rate=packet_loss_rate,
            rng=self.rng,
            scheduler=self.scheduler
        )
        self.metrics = MetricsCollector()
        self.flows: List[TCPReno] = []

        for flow_id in range(num_flows):
            flow = TCPReno(
                flow_id=flow_id,
                scheduler=self.scheduler,
                link=self.link,
                metrics=self.metrics
            )
            self.flows.append(flow)

    def run(self, duration: float):
        for flow in self.flows:
            flow.start()
        self.scheduler.run(until=duration)

    def get_results(self):
        results = {
            'flows': [],
            'link': {
                'packets_dropped': self.link.packets_dropped,
                'packets_sent': self.link.packets_sent
            }
        }

        for flow in self.flows:
            duration = self.scheduler.current_time
            results['flows'].append({
                'flow_id': flow.flow_id,
                'throughput_mbps': flow.get_throughput_mbps(duration),
                'goodput_mbps': flow.get_goodput_mbps(duration),
                'total_bytes_sent': flow.total_bytes_sent,
                'total_bytes_acked': flow.total_bytes_acked,
                'cwnd_history': self.metrics.get_cwnd_history(flow.flow_id),
                'ssthresh_history': self.metrics.get_ssthresh_history(flow.flow_id),
                'rtt_history': self.metrics.get_rtt_history(flow.flow_id)
            })

        if len(self.flows) > 1:
            throughputs = [f.get_throughput_mbps(duration) for f in self.flows]
            results['jains_fairness'] = self.metrics.compute_jains_fairness(throughputs)

        return results
