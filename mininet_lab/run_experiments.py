"""Run real Linux kernel TCP experiments in Mininet with ss -tin polling and tcpdump pcap."""

import argparse
import json
import os
import subprocess
import sys
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

from mininet.link import TCLink
from mininet.net import Mininet
from mininet.node import OVSBridge

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from mininet_lab.collectors import (
    parse_iperf3_json,
    parse_ss_output,
    summarize_pcap,
    try_enable_bbr,
)
from mininet_lab.topology import DumbbellTopo
from src.experiments.common import CONFIGS_DIR, write_csv, write_json
from src.experiments.config import load_experiment_config
from src.experiments.run_all import load_flat_yaml
from src.metrics.collector import MetricsCollector

BASE_PORT = 5201


def _restore_sudo_owner(path: Path) -> None:
    uid = os.environ.get('SUDO_UID')
    gid = os.environ.get('SUDO_GID')
    if uid is None or gid is None or not path.exists():
        return
    u, g = int(uid), int(gid)
    os.chown(path, u, g)
    if path.is_dir():
        for child in path.rglob('*'):
            os.chown(child, u, g)


def _start_capture(switch, intf: str, pcap_path: Path, duration_s: int):
    cmd = [
        'tcpdump', '-Z', 'root', '-i', intf, '-s', '96',
        '-G', str(duration_s + 2), '-W', '1', '-w', str(pcap_path),
    ]
    return switch.popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def _stop_capture(proc) -> None:
    if proc is None:
        return
    try:
        if proc.poll() is None:
            proc.terminate()
        proc.wait(timeout=5)
    except PermissionError:
        # Ubuntu AppArmor confines tcpdump and blocks SIGTERM from parent; wait for -G expiry
        proc.wait(timeout=15)


def _poll_ss(host,
             flow_id: int,
             target_port: int,
             start_t: float,
             stop_event: threading.Event,
             interval_s: float,
             out_rows: List[Dict[str, Any]]) -> None:
    while not stop_event.is_set():
        raw = host.cmd('ss -tinH state established')
        elapsed = time.monotonic() - start_t
        for rec in parse_ss_output(raw, elapsed, target_port=target_port):
            rec['flow_id'] = flow_id
            out_rows.append(rec)
        stop_event.wait(interval_s)


def run_scenario(name: str,
                 num_flows: int,
                 bw_mbps: float,
                 delay_ms: float,
                 loss_pct: float,
                 queue_pkts: int,
                 duration_s: int,
                 algos: List[str],
                 results_dir: Path,
                 traces_dir: Path,
                 access_delays_ms: Optional[List[float]] = None,
                 poll_interval_s: float = 0.05,
                 skip_pcap: bool = False) -> Dict[str, Any]:
    """Run one Mininet Dumbbell scenario, collect ss/iperf3 metrics, and capture pcap."""
    print(f'Running [{name}] ({duration_s}s, flows={num_flows}, algos={",".join(algos)})...', flush=True)
    topo = DumbbellTopo(
        num_flows=num_flows,
        bw_mbps=bw_mbps,
        delay_ms=delay_ms,
        loss_pct=loss_pct,
        queue_pkts=queue_pkts,
        access_delays_ms=access_delays_ms,
    )
    net = Mininet(topo=topo, link=TCLink, switch=OVSBridge, controller=None, autoSetMacs=True)
    results_dir.mkdir(parents=True, exist_ok=True)
    traces_dir.mkdir(parents=True, exist_ok=True)

    pcap_path = traces_dir / f'{name}.pcap'
    tcpdump_proc = None
    server_procs = []
    ss_rows: List[Dict[str, Any]] = []
    flow_outputs: List[Dict[str, Any]] = []

    net.start()
    try:
        senders = [net.get(f'h{i + 1}') for i in range(num_flows)]
        receivers = [net.get(f'r{i + 1}') for i in range(num_flows)]
        s1 = net.get('s1')
        s2 = net.get('s2')

        # Warm up ARP so the TCP handshake does not pay ARP resolution delay
        for sender, receiver in zip(senders, receivers):
            sender.cmd(f'ping -c 1 -W 1 {receiver.IP()} >/dev/null 2>&1')

        if not skip_pcap:
            conns = s1.connectionsTo(s2)
            bottleneck_intf = conns[0][0].name if conns else 's1-eth1'
            if pcap_path.exists():
                pcap_path.unlink()
            tcpdump_proc = _start_capture(s1, bottleneck_intf, pcap_path, duration_s)
            time.sleep(0.5)

        for i, receiver in enumerate(receivers):
            port = BASE_PORT + i
            server_procs.append(
                receiver.popen(
                    ['iperf3', '-s', '-p', str(port), '-1'],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            )
        time.sleep(0.5)

        start_t = time.monotonic()
        stop_event = threading.Event()
        poll_threads = []
        client_procs = []

        for i, (sender, receiver) in enumerate(zip(senders, receivers)):
            port = BASE_PORT + i

            t = threading.Thread(
                target=_poll_ss,
                args=(sender, i, port, start_t, stop_event, poll_interval_s, ss_rows),
                daemon=True,
            )
            t.start()
            poll_threads.append(t)

            client_procs.append(
                sender.popen(
                    [
                        'iperf3', '-c', receiver.IP(),
                        '-p', str(port),
                        '-t', str(duration_s),
                        '-C', algos[i],
                        '-J',
                    ],
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                )
            )

        for idx, proc in enumerate(client_procs):
            stdout_bytes, stderr_bytes = proc.communicate(timeout=duration_s + 30)
            if proc.returncode != 0:
                err_msg = stderr_bytes.decode('utf-8', errors='replace').strip()
                raise RuntimeError(f'[{name}] iperf3 flow {idx} exited with {proc.returncode}: {err_msg}')
            flow_outputs.append(parse_iperf3_json(json.loads(stdout_bytes.decode('utf-8'))))

        stop_event.set()
        for t in poll_threads:
            t.join(timeout=2.0)

    finally:
        try:
            _stop_capture(tcpdump_proc)
            for proc in server_procs:
                if proc.poll() is None:
                    proc.terminate()
        finally:
            net.stop()

    ss_rows.sort(key=lambda r: (r['flow_id'], r['time_s']))
    write_csv(results_dir / f'{name}_ss.csv', ss_rows)

    flows_summary = []
    delays = access_delays_ms or [0.0] * num_flows
    for i, parsed in enumerate(flow_outputs):
        flows_summary.append({
            'flow_id': i,
            'algo': algos[i],
            'base_rtt_ms': 2.0 * (delay_ms + delays[i]),
            'throughput_mbps': parsed['throughput_mbps'],
            'goodput_mbps': parsed['goodput_mbps'],
            'retransmits': parsed['retransmits'],
            'mean_rtt_ms': parsed['mean_rtt_ms'],
            'max_snd_cwnd_bytes': parsed['max_snd_cwnd_bytes'],
            'intervals': parsed['intervals'],
        })

    throughputs = [f['throughput_mbps'] for f in flows_summary]
    fairness = MetricsCollector().compute_jains_fairness(throughputs) if num_flows > 1 else 1.0
    pcap_stats = summarize_pcap(pcap_path) if not skip_pcap else None

    summary = {
        'scenario': name,
        'config': {
            'num_flows': num_flows,
            'bw_mbps': bw_mbps,
            'delay_ms': delay_ms,
            'loss_pct': loss_pct,
            'queue_pkts': queue_pkts,
            'duration_s': duration_s,
            'algos': algos,
            'access_delays_ms': delays,
        },
        'flows': flows_summary,
        'total_throughput_mbps': sum(throughputs),
        'jains_fairness': fairness,
        'ss_sample_count': len(ss_rows),
        'pcap_file': str(pcap_path.relative_to(PROJECT_ROOT)) if not skip_pcap else None,
        'pcap_stats': pcap_stats,
    }
    write_json(results_dir / f'{name}_summary.json', summary)

    print(
        f'[{name}] flows={num_flows} algos={",".join(algos)} '
        f'total_tp={summary["total_throughput_mbps"]:.3f} Mbps '
        f'jain={fairness:.4f} ss_samples={len(ss_rows)}'
    )
    for f in flows_summary:
        rtt_str = f'{f["mean_rtt_ms"]:.1f} ms' if f['mean_rtt_ms'] is not None else 'n/a'
        print(
            f'  flow {f["flow_id"]} ({f["algo"]}): tp={f["throughput_mbps"]:.3f} Mbps, '
            f'gp={f["goodput_mbps"]:.3f} Mbps, rtt={rtt_str}, retrans={f["retransmits"]}'
        )
    if pcap_stats:
        print(
            f'  pcap: tcp={pcap_stats["tcp_packets"]}, dup_ack={pcap_stats["dup_acks"]}, '
            f'fast_retrans={pcap_stats["fast_retransmissions"]}, retrans={pcap_stats["retransmissions"]}'
        )
    return summary


def main() -> None:
    parser = argparse.ArgumentParser(description='Run TCP Congestion Control experiments in Mininet.')
    parser.add_argument(
        '--scenarios',
        nargs='+',
        default=['light', 'medium', 'rtt_unfairness', 'variants'],
        choices=['light', 'medium', 'rtt_unfairness', 'variants'],
        help='Scenarios to execute.',
    )
    parser.add_argument('--duration', type=int, default=20, help='Duration per scenario in seconds.')
    parser.add_argument('--skip-pcap', action='store_true', help='Disable tcpdump pcap recording.')
    parser.add_argument('--results-dir', type=Path, default=PROJECT_ROOT / 'results' / 'mininet')
    parser.add_argument('--traces-dir', type=Path, default=PROJECT_ROOT / 'demo' / 'traces')
    args = parser.parse_args()

    if os.geteuid() != 0:
        sys.exit('Run with sudo: sudo python3 mininet_lab/run_experiments.py')

    algos_available = try_enable_bbr()
    print(f'Linux TCP algorithms available: {", ".join(algos_available)}')

    exp_cfg = load_experiment_config()
    summaries = []

    for base_name in ['light', 'medium']:
        if base_name not in args.scenarios:
            continue
        c = load_flat_yaml(CONFIGS_DIR / f'scenario_{base_name}.yaml')
        dur = min(args.duration, int(c['duration'])) if base_name == 'light' else args.duration
        summaries.append(run_scenario(
            name=base_name,
            num_flows=c['num_flows'],
            bw_mbps=c['bandwidth_mbps'],
            delay_ms=c['propagation_delay_ms'],
            loss_pct=c['packet_loss_rate'] * 100.0,
            queue_pkts=c['queue_size_packets'],
            duration_s=dur,
            algos=['reno'] * c['num_flows'],
            results_dir=args.results_dir,
            traces_dir=args.traces_dir,
            skip_pcap=args.skip_pcap,
        ))

    if 'rtt_unfairness' in args.scenarios:
        ru = exp_cfg['fairness']['rtt_unfairness']
        shared_delay = 10.0
        access_delays = [fc['propagation_delay_ms'] - shared_delay for fc in ru['flow_configs']]
        summaries.append(run_scenario(
            name='rtt_unfairness',
            num_flows=ru['num_flows'],
            bw_mbps=ru['bandwidth_mbps'],
            delay_ms=shared_delay,
            loss_pct=ru['packet_loss_rate'] * 100.0,
            queue_pkts=ru['queue_size_packets'],
            duration_s=args.duration,
            algos=['reno'] * ru['num_flows'],
            access_delays_ms=access_delays,
            results_dir=args.results_dir,
            traces_dir=args.traces_dir,
            skip_pcap=args.skip_pcap,
        ))

    if 'variants' in args.scenarios:
        variant_list = [a for a in ['reno', 'cubic', 'bbr'] if a in algos_available]
        benchmarks = {b['name']: b for b in exp_cfg['variants']['benchmarks']}
        for algo in variant_list:
            for bm_key, mn_prefix in [('high_bdp', 'variant_high_bdp'), ('moderate_loss', 'variant_loss1pct')]:
                bm = benchmarks[bm_key]
                summaries.append(run_scenario(
                    name=f'{mn_prefix}_{algo}',
                    num_flows=bm['num_flows'],
                    bw_mbps=bm['bandwidth_mbps'],
                    delay_ms=bm['propagation_delay_ms'],
                    loss_pct=bm['packet_loss_rate'] * 100.0,
                    queue_pkts=bm['queue_size_packets'],
                    duration_s=args.duration,
                    algos=[algo] * bm['num_flows'],
                    results_dir=args.results_dir,
                    traces_dir=args.traces_dir,
                    skip_pcap=args.skip_pcap,
                ))

    flat_rows = [
        {
            'scenario': s['scenario'],
            'flow_id': f['flow_id'],
            'algo': f['algo'],
            'base_rtt_ms': f['base_rtt_ms'],
            'throughput_mbps': f['throughput_mbps'],
            'goodput_mbps': f['goodput_mbps'],
            'mean_rtt_ms': f['mean_rtt_ms'],
            'retransmits': f['retransmits'],
            'jains_fairness': s['jains_fairness'],
        }
        for s in summaries
        for f in s['flows']
    ]
    write_csv(args.results_dir / 'mininet_summary.csv', flat_rows)
    _restore_sudo_owner(args.results_dir)
    if not args.skip_pcap:
        _restore_sudo_owner(args.traces_dir)


if __name__ == '__main__':
    main()
