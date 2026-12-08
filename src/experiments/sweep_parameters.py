import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from src.simulator.simulation import Simulation


results_dir = Path(__file__).parent.parent.parent / 'results'
results_dir.mkdir(parents=True, exist_ok=True)

print('=== Parametric Sweep: Bandwidth vs Packet Loss ===\n')

bandwidths = [5, 10, 20]
loss_rates = [0.0, 0.01, 0.05, 0.1]

sweep_results = []

for bw in bandwidths:
    for loss in loss_rates:
        config = {
            'bandwidth_mbps': bw,
            'propagation_delay_ms': 50,
            'queue_size_packets': 50,
            'packet_loss_rate': loss,
            'num_flows': 1,
            'duration': 20.0,
            'seed': 42
        }

        duration = config.pop('duration')
        sim = Simulation(**config)
        sim.run(duration=duration)
        results = sim.get_results()

        flow = results['flows'][0]
        sweep_results.append({
            'bandwidth_mbps': bw,
            'packet_loss_rate': loss,
            'throughput_mbps': flow['throughput_mbps'],
            'goodput_mbps': flow['goodput_mbps'],
            'packets_dropped': results['link']['packets_dropped']
        })

        print(f'BW={bw:2d} Mbps, Loss={loss:.2f}: '
              f'Throughput={flow["throughput_mbps"]:.3f} Mbps, '
              f'Goodput={flow["goodput_mbps"]:.3f} Mbps, '
              f'Dropped={results["link"]["packets_dropped"]}')

with open(results_dir / 'sweep_bandwidth_loss.json', 'w') as f:
    json.dump(sweep_results, f, indent=2)

print(f'\n✓ Sweep results saved to results/sweep_bandwidth_loss.json')
