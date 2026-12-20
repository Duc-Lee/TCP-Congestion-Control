"""Parsers for Linux ss -tin, iperf3 JSON output, and tshark pcap summaries."""

import shutil
import subprocess
from pathlib import Path
from typing import Any, Dict, List, Optional


TCP_ALGOS = {'reno', 'cubic', 'bbr', 'vegas', 'bic', 'westwood', 'htcp', 'dctcp', 'scalable'}


def _extract_port(endpoint: str) -> Optional[int]:
    _, _, port_str = endpoint.strip().rpartition(':')
    return int(port_str) if port_str.isdigit() else None


def _parse_metrics_line(metrics_line: str) -> Dict[str, Any]:
    fields: Dict[str, Any] = {
        'algo': '',
        'cwnd': None,
        'ssthresh': None,
        'rtt_ms': None,
        'rttvar_ms': None,
        'rto_ms': None,
        'bytes_acked': None,
        'retrans_total': None,
    }
    for tok in metrics_line.split():
        if ':' not in tok:
            if tok in TCP_ALGOS:
                fields['algo'] = tok
            continue
        key, val = tok.split(':', 1)
        if key == 'cwnd':
            fields['cwnd'] = int(val)
        elif key == 'ssthresh':
            fields['ssthresh'] = int(val)
        elif key == 'rto':
            fields['rto_ms'] = float(val)
        elif key == 'bytes_acked':
            fields['bytes_acked'] = int(val)
        elif key == 'rtt' and '/' in val:
            rtt_s, var_s = val.split('/', 1)
            fields['rtt_ms'] = float(rtt_s)
            fields['rttvar_ms'] = float(var_s)
        elif key == 'retrans' and '/' in val:
            fields['retrans_total'] = int(val.split('/', 1)[1])
    return fields


def parse_ss_output(raw_text: str,
                    timestamp_s: float,
                    target_port: Optional[int] = None) -> List[Dict[str, Any]]:
    """Parse `ss -tin` output into per-socket congestion records."""
    lines = [line.rstrip() for line in raw_text.splitlines() if line.strip()]
    records: List[Dict[str, Any]] = []

    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith(('State', 'Netid')) or line.startswith((' ', '\t')):
            i += 1
            continue

        parts = line.split()
        dst_port = _extract_port(parts[-1]) if len(parts) >= 2 else None
        src_port = _extract_port(parts[-2]) if len(parts) >= 2 else None
        metrics_line = lines[i + 1] if (i + 1 < len(lines) and lines[i + 1].startswith((' ', '\t'))) else ''
        i += 2 if metrics_line else 1

        if target_port is not None and dst_port != target_port:
            continue

        parsed = _parse_metrics_line(metrics_line)
        if parsed['cwnd'] is None:
            continue

        records.append({
            'time_s': round(timestamp_s, 4),
            'src_port': src_port,
            'dst_port': dst_port,
            **parsed,
        })

    return records


def parse_iperf3_json(payload: Dict[str, Any]) -> Dict[str, Any]:
    """Extract throughput, goodput, retransmits, mean RTT, and intervals from iperf3 -J."""
    if 'error' in payload:
        raise RuntimeError(f"iperf3 error: {payload['error']}")

    end = payload.get('end', {})
    sum_sent = end.get('sum_sent', {})
    sum_recv = end.get('sum_received', {})
    streams = end.get('streams', [])

    mean_rtt_ms = None
    max_snd_cwnd_bytes = None
    if streams:
        sender = streams[0].get('sender', {})
        if sender.get('mean_rtt') is not None:
            # iperf3 reports mean_rtt in microseconds
            mean_rtt_ms = sender['mean_rtt'] / 1000.0
        max_snd_cwnd_bytes = sender.get('max_snd_cwnd')

    intervals = [
        {
            't_start': item.get('sum', {}).get('start', 0.0),
            't_end': item.get('sum', {}).get('end', 0.0),
            'mbps': item.get('sum', {}).get('bits_per_second', 0.0) / 1e6,
            'retransmits': item.get('sum', {}).get('retransmits', 0),
        }
        for item in payload.get('intervals', [])
    ]

    return {
        'throughput_mbps': sum_sent.get('bits_per_second', 0.0) / 1e6,
        'goodput_mbps': sum_recv.get('bits_per_second', 0.0) / 1e6,
        'bytes_sent': sum_sent.get('bytes', 0),
        'bytes_received': sum_recv.get('bytes', 0),
        'retransmits': sum_sent.get('retransmits', 0),
        'mean_rtt_ms': mean_rtt_ms,
        'max_snd_cwnd_bytes': max_snd_cwnd_bytes,
        'intervals': intervals,
    }


def available_tcp_algorithms() -> List[str]:
    """Return TCP congestion control algorithms enabled in the Linux kernel."""
    proc_path = Path('/proc/sys/net/ipv4/tcp_available_congestion_control')
    if not proc_path.exists():
        return []
    return proc_path.read_text(encoding='utf-8').strip().split()


def try_enable_bbr() -> List[str]:
    """Attempt to load tcp_bbr kernel module if BBR is not yet available."""
    algos = available_tcp_algorithms()
    if 'bbr' in algos:
        return algos
    if shutil.which('modprobe'):
        subprocess.run(['modprobe', 'tcp_bbr'], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    return available_tcp_algorithms()


def summarize_pcap(pcap_path: Path) -> Optional[Dict[str, int]]:
    """Count TCP packets, duplicate ACKs, fast retransmits, and retransmissions via tshark."""
    if not pcap_path.exists() or not shutil.which('tshark'):
        return None

    filters = {
        'tcp_packets': 'tcp',
        'dup_acks': 'tcp.analysis.duplicate_ack',
        'fast_retransmissions': 'tcp.analysis.fast_retransmission',
        'retransmissions': 'tcp.analysis.retransmission',
    }
    counts: Dict[str, int] = {}
    for key, display_filter in filters.items():
        proc = subprocess.run(
            ['tshark', '-r', str(pcap_path), '-Y', display_filter, '-T', 'fields', '-e', 'frame.number'],
            capture_output=True,
            text=True,
            check=False,
        )
        if proc.returncode != 0:
            return None
        counts[key] = len([ln for ln in proc.stdout.splitlines() if ln.strip()])
    return counts
