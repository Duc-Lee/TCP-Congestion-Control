from collections import defaultdict
from typing import Dict, List, Tuple
import math


class MetricsCollector:
    def __init__(self):
        self.cwnd_history: Dict[int, List[Tuple[float, float]]] = defaultdict(list)
        self.ssthresh_history: Dict[int, List[Tuple[float, float]]] = defaultdict(list)
        self.rtt_history: Dict[int, List[Tuple[float, float]]] = defaultdict(list)

    def record_cwnd(self, flow_id: int, time: float, cwnd: float):
        self.cwnd_history[flow_id].append((time, cwnd))

    def record_ssthresh(self, flow_id: int, time: float, ssthresh: float):
        self.ssthresh_history[flow_id].append((time, ssthresh))

    def record_rtt(self, flow_id: int, time: float, rtt: float):
        self.rtt_history[flow_id].append((time, rtt))

    def get_cwnd_history(self, flow_id: int) -> List[Tuple[float, float]]:
        return self.cwnd_history[flow_id]

    def get_ssthresh_history(self, flow_id: int) -> List[Tuple[float, float]]:
        return self.ssthresh_history[flow_id]

    def get_rtt_history(self, flow_id: int) -> List[Tuple[float, float]]:
        return self.rtt_history[flow_id]

    def compute_jains_fairness(self, throughputs: List[float]) -> float:
        if not throughputs or len(throughputs) == 0:
            return 0.0
        n = len(throughputs)
        sum_x = sum(throughputs)
        sum_x2 = sum(x * x for x in throughputs)
        if sum_x2 == 0:
            return 0.0
        return (sum_x ** 2) / (n * sum_x2)
