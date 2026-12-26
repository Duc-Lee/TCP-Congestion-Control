"""Compare TCP Tahoe, Reno (RFC 5681), CUBIC (RFC 9438), and BBRv3 (draft-ietf-ccwg-bbr)."""

import sys
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).parents[2]))

from src.experiments.common import RESULTS_DIR, aggregate_samples, run_multiseed, write_csv, write_json
from src.experiments.config import load_experiment_config
from src.metrics.collector import compute_mean_std_ci
from src.simulator.simulation import Simulation
from src.tcp_variants import TCPBBRv3


def run_variant_benchmarks(variant_cfg: dict[str, Any], seeds: list[int]) -> list[dict[str, Any]]:
    """Run multi-seed benchmarks across all configured TCP variants."""
    variants = variant_cfg['variants']
    rows = []
    for benchmark in variant_cfg['benchmarks']:
        print(f'[{benchmark["name"]}]')
        sim_cfg = {
            'num_flows': benchmark['num_flows'],
            'bandwidth_mbps': benchmark['bandwidth_mbps'],
            'propagation_delay_ms': benchmark['propagation_delay_ms'],
            'queue_size_packets': benchmark['queue_size_packets'],
            'packet_loss_rate': benchmark['packet_loss_rate'],
        }
        for variant in variants:
            run = run_multiseed({**sim_cfg, 'variant': variant}, seeds, benchmark['duration'])
            agg = aggregate_samples(run['samples'])
            row = {
                'benchmark': benchmark['name'],
                'variant': variant,
                'throughput_mbps_mean': agg['total_throughput']['mean'],
                'throughput_mbps_std': agg['total_throughput']['std'],
                'throughput_mbps_ci95': agg['total_throughput']['ci95'],
                'goodput_mbps_mean': agg['total_goodput']['mean'],
                'utilization_pct_mean': agg['utilization']['mean'] * 100.0,
                'avg_rtt_ms_mean': agg['avg_rtt_ms']['mean'],
                'jains_fairness_mean': agg['fairness']['mean'],
                'jains_fairness_std': agg['fairness']['std'],
                'fast_retransmits_mean': agg['fast_retransmits']['mean'],
                'timeouts_mean': agg['timeouts']['mean'],
            }
            rows.append(row)
            print(
                f'  {variant:5s}: tp={row["throughput_mbps_mean"]:6.3f} +/- {row["throughput_mbps_std"]:5.3f} Mbps, '
                f'gp={row["goodput_mbps_mean"]:6.3f} Mbps, rtt={row["avg_rtt_ms_mean"]:5.1f} ms, '
                f'fair={row["jains_fairness_mean"]:.4f}, '
                f'fr={row["fast_retransmits_mean"]:4.1f}, to={row["timeouts_mean"]:4.1f}'
            )
    return rows


def run_bbrv3_profile(profile_cfg: dict[str, Any]) -> dict[str, Any]:
    """Capture BBRv3 mode/pacing/cwnd dynamics and compare queuing delay against Reno and CUBIC."""
    sim_kwargs = {
        'num_flows': profile_cfg['num_flows'],
        'bandwidth_mbps': profile_cfg['bandwidth_mbps'],
        'propagation_delay_ms': profile_cfg['propagation_delay_ms'],
        'queue_size_packets': profile_cfg['queue_size_packets'],
        'packet_loss_rate': profile_cfg['packet_loss_rate'],
        'seed': profile_cfg['seed'],
    }
    duration = profile_cfg['duration']
    traces: dict[str, Any] = {}

    print('[bbrv3_profile]')
    for variant in ('bbrv3', 'reno', 'cubic'):
        sim = Simulation(**sim_kwargs, variant=variant)
        sim.run(duration=duration)
        res = sim.get_results()
        flow_res = res['flows'][0]
        entry: dict[str, Any] = {
            'throughput_mbps': flow_res['throughput_mbps'],
            'goodput_mbps': flow_res['goodput_mbps'],
            'avg_rtt_ms': flow_res['avg_rtt_ms'],
            'base_rtt_ms': flow_res['base_rtt_ms'],
            'queue_drops': res['link']['queue_drops'],
            'cwnd_history': flow_res['cwnd_history'],
            'rtt_history': flow_res['rtt_history'],
        }
        if variant == 'bbrv3':
            flow_obj = sim.flows[0]
            assert isinstance(flow_obj, TCPBBRv3)
            entry['mode_history'] = flow_obj.mode_history
            entry['pacing_rate_history'] = flow_obj.pacing_rate_history
        traces[variant] = entry
        print(
            f'  {variant:5s}: tp={entry["throughput_mbps"]:6.3f} Mbps, '
            f'avg_rtt={entry["avg_rtt_ms"]:5.1f} ms (base={entry["base_rtt_ms"]:5.1f} ms), '
            f'qdrops={entry["queue_drops"]}'
        )

    return {'config': profile_cfg, 'traces': traces}


def run_coexistence(coex_cfg: dict[str, Any], seeds: list[int]) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Evaluate 5-seed coexistence between 1 BBRv3 flow and 1 CUBIC flow on a shared bottleneck."""
    sim_cfg = {
        'num_flows': coex_cfg['num_flows'],
        'bandwidth_mbps': coex_cfg['bandwidth_mbps'],
        'propagation_delay_ms': coex_cfg['propagation_delay_ms'],
        'queue_size_packets': coex_cfg['queue_size_packets'],
        'packet_loss_rate': coex_cfg['packet_loss_rate'],
        'flow_configs': coex_cfg['flow_configs'],
    }
    run = run_multiseed(sim_cfg, seeds, coex_cfg['duration'])
    samples = run['samples']

    bbr_tps = [s['flows'][0]['throughput_mbps'] for s in samples]
    cubic_tps = [s['flows'][1]['throughput_mbps'] for s in samples]
    bbr_rtts = [s['flows'][0]['avg_rtt_ms'] for s in samples]
    cubic_rtts = [s['flows'][1]['avg_rtt_ms'] for s in samples]
    jains = [s['jains_fairness'] for s in samples]
    utils = [s['link']['utilization'] * 100.0 for s in samples]

    bbr_stat = compute_mean_std_ci(bbr_tps)
    cubic_stat = compute_mean_std_ci(cubic_tps)
    jain_stat = compute_mean_std_ci(jains)
    util_stat = compute_mean_std_ci(utils)

    print('[coexistence: bbrv3 vs cubic]')
    print(
        f'  bbrv3={bbr_stat["mean"]:.3f} +/- {bbr_stat["std"]:.3f} Mbps, '
        f'cubic={cubic_stat["mean"]:.3f} +/- {cubic_stat["std"]:.3f} Mbps, '
        f'jain={jain_stat["mean"]:.4f} +/- {jain_stat["std"]:.4f}, '
        f'util={util_stat["mean"]:.1f}%'
    )

    csv_rows = [
        {
            'seed': seed,
            'bbrv3_throughput_mbps': bbr_tps[i],
            'cubic_throughput_mbps': cubic_tps[i],
            'bbrv3_avg_rtt_ms': bbr_rtts[i],
            'cubic_avg_rtt_ms': cubic_rtts[i],
            'jains_fairness': jains[i],
            'utilization_pct': utils[i],
        }
        for i, seed in enumerate(seeds)
    ]
    payload = {
        'config': coex_cfg,
        'seeds': seeds,
        'summary': {
            'bbrv3_throughput_mbps': bbr_stat,
            'cubic_throughput_mbps': cubic_stat,
            'bbrv3_avg_rtt_ms': compute_mean_std_ci(bbr_rtts),
            'cubic_avg_rtt_ms': compute_mean_std_ci(cubic_rtts),
            'jains_fairness': jain_stat,
            'utilization_pct': util_stat,
        },
        'per_seed': csv_rows,
    }
    return payload, csv_rows


def main() -> None:
    cfg = load_experiment_config()
    seeds = cfg['seeds']
    variant_cfg = cfg['variants']

    rows = run_variant_benchmarks(variant_cfg, seeds)
    write_json(RESULTS_DIR / 'compare_variants.json', {'seeds': seeds, 'results': rows})
    write_csv(RESULTS_DIR / 'compare_variants.csv', rows)

    profile = run_bbrv3_profile(variant_cfg['bbrv3_profile'])
    write_json(RESULTS_DIR / 'bbrv3_profile.json', profile)

    coex_payload, coex_rows = run_coexistence(variant_cfg['coexistence'], seeds)
    write_json(RESULTS_DIR / 'bbrv3_cubic_coexistence.json', coex_payload)
    write_csv(RESULTS_DIR / 'bbrv3_cubic_coexistence.csv', coex_rows)


if __name__ == '__main__':
    main()
