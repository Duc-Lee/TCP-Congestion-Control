"""Dumbbell Mininet topology with shared bottleneck and per-flow access delays."""

from typing import List, Optional
from mininet.topo import Topo


class DumbbellTopo(Topo):
    """Dumbbell topology: N senders -> s1 ==[bottleneck]== s2 -> N receivers."""

    def build(self,
              num_flows: int = 1,
              bw_mbps: float = 10.0,
              delay_ms: float = 50.0,
              loss_pct: float = 0.0,
              queue_pkts: int = 50,
              access_delays_ms: Optional[List[float]] = None) -> None:
        s1 = self.addSwitch('s1')
        s2 = self.addSwitch('s2')

        # Use TBF instead of HTB to avoid kernel sch_htb quantum warnings at >= 5 Mbps,
        # and pass full params to both interfaces because Mininet skips **params otherwise.
        base_link = {
            'bw': bw_mbps,
            'delay': f'{delay_ms}ms',
            'max_queue_size': queue_pkts,
            'use_tbf': True,
            'latency_ms': 1000.0,
        }
        params1 = {**base_link, 'loss': loss_pct} if loss_pct > 0.0 else dict(base_link)
        params2 = dict(base_link)
        self.addLink(s1, s2, params1=params1, params2=params2)

        delays = access_delays_ms or [0.0] * num_flows
        if len(delays) != num_flows:
            raise ValueError(f'Expected {num_flows} access delays, got {len(delays)}')

        for i in range(num_flows):
            sender = self.addHost(f'h{i + 1}', ip=f'10.0.0.{i + 1}/24')
            receiver = self.addHost(f'r{i + 1}', ip=f'10.0.0.{100 + i + 1}/24')

            if delays[i] > 0.0:
                self.addLink(sender, s1, delay=f'{delays[i]}ms')
            else:
                self.addLink(sender, s1)
            self.addLink(receiver, s2)


topos = {'dumbbell': DumbbellTopo}
