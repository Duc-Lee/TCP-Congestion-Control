import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from src.simulator.simulation import Simulation


results_dir = Path(__file__).parent.parent.parent / 'results'
results_dir.mkdir(parents=True, exist_ok=True)

print('=== Multi-seed reproducibility test ===\n')

seeds = [42, 100, 200, 300, 400]
config_base = {
    'bandwidth_mbps': 10,
    'propagation_delay_ms': 50,
    'queue_size_packets': 30,
    'packet_loss_rate': 0.02,
    'num_flows': 2,
}

results_per_seed = []

for seed in seeds:
    sim = Simulation(**config_base, seed=seed)
    sim.run(duration=20.0)
    results = sim.get_results()

    flows_summary = []
    for flow in results['flows']:
        flows_summary.append({
            'flow_id': flow['flow_id'],
            'throughput_mbps': flow['throughput_mbps'],
            'goodput_mbps': flow['goodput_mbps']
        })

    results_per_seed.append({
        'seed': seed,
        'flows': flows_summary,
        'jains_fairness': results.get('jains_fairness', None)
    })

    print(f'Seed {seed}:')
    for f in flows_summary:
        print(f'  Flow {f["flow_id"]}: throughput={f["throughput_mbps"]:.4f}, goodput={f["goodput_mbps"]:.4f}')
    if 'jains_fairness' in results:
        print(f'  Fairness: {results["jains_fairness"]:.4f}')
    print()

with open(results_dir / 'multiseed_results.json', 'w') as f:
    json.dump(results_per_seed, f, indent=2)

throughputs_flow0 = [r['flows'][0]['throughput_mbps'] for r in results_per_seed]
mean_tp = sum(throughputs_flow0) / len(throughputs_flow0)
variance = sum((x - mean_tp)**2 for x in throughputs_flow0) / len(throughputs_flow0)
std_dev = variance ** 0.5

print(f'\nFlow 0 throughput across {len(seeds)} seeds:')
print(f'  Mean: {mean_tp:.4f} Mbps')
print(f'  Std Dev: {std_dev:.4f} Mbps')
print(f'  Values: {[f"{x:.4f}" for x in throughputs_flow0]}')

print(f'\n✓ Multi-seed results saved to results/multiseed_results.json')
