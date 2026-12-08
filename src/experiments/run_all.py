import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from src.simulator.simulation import Simulation


def run_scenario(name, config):
    sim = Simulation(
        num_flows=config['num_flows'],
        bandwidth_mbps=config['bandwidth_mbps'],
        propagation_delay_ms=config['propagation_delay_ms'],
        queue_size_packets=config['queue_size_packets'],
        packet_loss_rate=config['packet_loss_rate'],
        seed=config['seed']
    )

    sim.run(duration=config['duration'])
    results = sim.get_results()

    results_dir = Path(__file__).parent.parent.parent / 'results'
    results_dir.mkdir(parents=True, exist_ok=True)

    summary = {
        'config': config,
        'flows': [
            {
                'flow_id': flow['flow_id'],
                'throughput_mbps': flow['throughput_mbps'],
                'goodput_mbps': flow['goodput_mbps'],
                'total_bytes_sent': flow['total_bytes_sent'],
                'total_bytes_acked': flow['total_bytes_acked']
            }
            for flow in results['flows']
        ],
        'link': results['link']
    }
    if 'jains_fairness' in results:
        summary['jains_fairness'] = results['jains_fairness']

    with open(results_dir / f'{name}_summary.json', 'w') as f:
        json.dump(summary, f, indent=2)

    with open(results_dir / f'{name}_timeseries.json', 'w') as f:
        timeseries = {}
        for flow in results['flows']:
            flow_id = flow['flow_id']
            timeseries[f'flow_{flow_id}'] = {
                'cwnd': [(t, c) for t, c in flow['cwnd_history']],
                'ssthresh': [(t, s) for t, s in flow['ssthresh_history']],
                'rtt': [(t, r) for t, r in flow['rtt_history']]
            }
        json.dump(timeseries, f, indent=2)

    print(f'✓ {name}')
    print(f'  Flows: {config["num_flows"]}, Duration: {config["duration"]}s')
    for flow in summary['flows']:
        print(f'    Flow {flow["flow_id"]}: throughput={flow["throughput_mbps"]:.3f} Mbps, goodput={flow["goodput_mbps"]:.3f} Mbps')
    if 'jains_fairness' in summary:
        print(f'  Jain\'s Fairness: {summary["jains_fairness"]:.4f}')
    print()


if __name__ == '__main__':
    scenarios = {
        'scenario_light': {
            'bandwidth_mbps': 10,
            'propagation_delay_ms': 50,
            'queue_size_packets': 50,
            'packet_loss_rate': 0.0,
            'num_flows': 1,
            'duration': 10.0,
            'seed': 42
        },
        'scenario_medium': {
            'bandwidth_mbps': 10,
            'propagation_delay_ms': 50,
            'queue_size_packets': 30,
            'packet_loss_rate': 0.01,
            'num_flows': 2,
            'duration': 20.0,
            'seed': 123
        },
        'scenario_heavy': {
            'bandwidth_mbps': 10,
            'propagation_delay_ms': 100,
            'queue_size_packets': 20,
            'packet_loss_rate': 0.05,
            'num_flows': 4,
            'duration': 30.0,
            'seed': 999
        }
    }

    for name, config in scenarios.items():
        run_scenario(name, config)
