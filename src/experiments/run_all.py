import sys
import json
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent.parent))

from src.simulator.simulation import Simulation


def load_flat_yaml(path: Path) -> dict:
    """Parse simple flat key: value YAML scenario configs using stdlib."""
    config = {}
    int_keys = {'queue_size_packets', 'num_flows', 'seed'}
    for line in path.read_text(encoding='utf-8').splitlines():
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        key, raw_val = [part.strip() for part in line.split(':', 1)]
        if key in int_keys:
            config[key] = int(raw_val)
        else:
            config[key] = float(raw_val)
    return config


def run_scenario(name: str, config: dict, results_dir: Path) -> None:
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

    with open(results_dir / f'{name}_summary.json', 'w', encoding='utf-8') as f:
        json.dump(summary, f, indent=2)

    with open(results_dir / f'{name}_timeseries.json', 'w', encoding='utf-8') as f:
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
    project_root = Path(__file__).parent.parent.parent
    configs_dir = project_root / 'configs'
    results_dir = project_root / 'results'

    scenario_order = ['scenario_light', 'scenario_medium', 'scenario_heavy']
    for name in scenario_order:
        cfg_path = configs_dir / f'{name}.yaml'
        if cfg_path.exists():
            run_scenario(name, load_flat_yaml(cfg_path), results_dir)
