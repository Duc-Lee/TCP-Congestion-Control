import sys
import json
from pathlib import Path


def plot_scenario(name: str, results_dir: Path, plots_dir: Path):
    with open(results_dir / f'{name}_timeseries.json') as f:
        data = json.load(f)
    with open(results_dir / f'{name}_summary.json') as f:
        summary = json.load(f)

    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
    except ImportError:
        print(f'matplotlib not available, skipping {name}')
        return

    flows = list(data.keys())

    fig, axes = plt.subplots(2, 2, figsize=(14, 10))
    fig.suptitle(f'TCP Reno - {name}', fontsize=16, fontweight='bold')

    for flow_key in flows:
        flow_id = int(flow_key.split('_')[1])
        cwnd_data = data[flow_key]['cwnd']
        ssthresh_data = data[flow_key]['ssthresh']
        rtt_data = data[flow_key]['rtt']

        times_cwnd = [t for t, _ in cwnd_data]
        vals_cwnd = [c for _, c in cwnd_data]
        times_ssth = [t for t, _ in ssthresh_data]
        vals_ssth = [s for _, s in ssthresh_data]
        times_rtt = [t for t, _ in rtt_data]
        vals_rtt = [r for _, r in rtt_data]

        axes[0, 0].plot(times_cwnd, vals_cwnd, label=f'Flow {flow_id}', marker='o', markersize=2)
        axes[0, 1].plot(times_ssth, vals_ssth, label=f'Flow {flow_id}', marker='x', markersize=2)
        axes[1, 0].plot(times_rtt, [r * 1000 for r in vals_rtt], label=f'Flow {flow_id}', marker='.', markersize=1)

    axes[0, 0].set_xlabel('Time (s)')
    axes[0, 0].set_ylabel('cwnd (segments)')
    axes[0, 0].set_title('Congestion Window')
    axes[0, 0].legend()
    axes[0, 0].grid(True, alpha=0.3)

    axes[0, 1].set_xlabel('Time (s)')
    axes[0, 1].set_ylabel('ssthresh (segments)')
    axes[0, 1].set_title('Slow Start Threshold')
    axes[0, 1].legend()
    axes[0, 1].grid(True, alpha=0.3)

    axes[1, 0].set_xlabel('Time (s)')
    axes[1, 0].set_ylabel('RTT (ms)')
    axes[1, 0].set_title('Round Trip Time')
    axes[1, 0].legend()
    axes[1, 0].grid(True, alpha=0.3)

    flow_ids = [f['flow_id'] for f in summary['flows']]
    throughputs = [f['throughput_mbps'] for f in summary['flows']]
    goodputs = [f['goodput_mbps'] for f in summary['flows']]

    x_pos = range(len(flow_ids))
    axes[1, 1].bar([p - 0.2 for p in x_pos], throughputs, width=0.4, label='Throughput', alpha=0.8)
    axes[1, 1].bar([p + 0.2 for p in x_pos], goodputs, width=0.4, label='Goodput', alpha=0.8)
    axes[1, 1].set_xlabel('Flow ID')
    axes[1, 1].set_ylabel('Rate (Mbps)')
    axes[1, 1].set_title('Throughput & Goodput')
    axes[1, 1].set_xticks(x_pos)
    axes[1, 1].set_xticklabels([f'Flow {fid}' for fid in flow_ids])
    axes[1, 1].legend()
    axes[1, 1].grid(True, axis='y', alpha=0.3)

    plt.tight_layout()
    plots_dir.mkdir(parents=True, exist_ok=True)
    output_file = plots_dir / f'{name}.png'
    plt.savefig(output_file, dpi=150)
    plt.close()

    print(f'✓ Plot saved: {output_file}')


if __name__ == '__main__':
    project_root = Path(__file__).parent.parent.parent
    results_dir = project_root / 'results'
    plots_dir = project_root / 'plots'

    for result_file in sorted(results_dir.glob('*_summary.json')):
        scenario_name = result_file.stem.replace('_summary', '')
        plot_scenario(scenario_name, results_dir, plots_dir)
