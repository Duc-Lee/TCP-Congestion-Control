"""Cross-validate Mininet Linux kernel TCP results against the Python simulator and theory."""

import csv
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from src.constants import MSS_BYTES, RTO_MIN_S
from src.experiments.common import write_csv
from src.metrics.theory import padhye_throughput_mbps, relative_error_pct


def _read_json(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding='utf-8'))


def _read_ss_csv(path: Path) -> List[Dict[str, Any]]:
    if not path.exists():
        return []
    rows = []
    with path.open(encoding='utf-8', newline='') as handle:
        for row in csv.DictReader(handle):
            rows.append({
                'flow_id': int(row['flow_id']),
                'time_s': float(row['time_s']),
                'cwnd': int(row['cwnd']),
                'ssthresh': int(row['ssthresh']) if row.get('ssthresh') else None,
                'rtt_ms': float(row['rtt_ms']) if row.get('rtt_ms') else None,
            })
    return rows


def _find_variant_tp(py_cmp: Optional[Dict[str, Any]], benchmark: str, algo: str) -> Optional[float]:
    if not py_cmp:
        return None
    for item in py_cmp.get('results', []):
        if item['benchmark'] == benchmark and item['variant'] == algo:
            return item['tp_mean_mbps']
    return None


def build_comparison_rows(py_results_dir: Path, mn_results_dir: Path) -> List[Dict[str, Any]]:
    """Pair matching Mininet and Python simulator scenarios with analytical bounds."""
    rows: List[Dict[str, Any]] = []

    py_light = _read_json(py_results_dir / 'scenario_light_summary.json')
    mn_light = _read_json(mn_results_dir / 'light_summary.json')
    if mn_light:
        py_tp = py_light['flows'][0]['throughput_mbps'] if py_light else None
        mn_tp = mn_light['total_throughput_mbps']
        rows.append({
            'scenario': 'light (1 flow, 10M, 0% loss)',
            'metric': 'throughput',
            'unit': 'Mbps',
            'python_sim': py_tp,
            'mininet_linux': mn_tp,
            'theory': 10.0,
            'diff_py_vs_mn_pct': relative_error_pct(py_tp, mn_tp) if py_tp is not None else None,
        })

    py_med = _read_json(py_results_dir / 'scenario_medium_summary.json')
    mn_med = _read_json(mn_results_dir / 'medium_summary.json')
    if mn_med:
        py_tp = sum(f['throughput_mbps'] for f in py_med['flows']) if py_med else None
        mn_tp = mn_med['total_throughput_mbps']
        padhye_2f = 2.0 * padhye_throughput_mbps(0.10, 0.01, RTO_MIN_S, MSS_BYTES, b=1)
        rows.append({
            'scenario': 'medium (2 flows, 10M, 1% loss)',
            'metric': 'throughput',
            'unit': 'Mbps',
            'python_sim': py_tp,
            'mininet_linux': mn_tp,
            'theory': padhye_2f,
            'diff_py_vs_mn_pct': relative_error_pct(py_tp, mn_tp) if py_tp is not None else None,
        })

    py_cmp = _read_json(py_results_dir / 'compare_variants.json')
    for bm_key, mn_prefix, loss, label_suffix in [
        ('high_bdp', 'variant_high_bdp', 0.001, '50M, 0.1%'),
        ('moderate_loss', 'variant_loss1pct', 0.01, '10M, 1%'),
    ]:
        for algo in ['reno', 'cubic', 'bbr']:
            mn_v = _read_json(mn_results_dir / f'{mn_prefix}_{algo}_summary.json')
            if not mn_v:
                continue
            py_tp = _find_variant_tp(py_cmp, bm_key, algo)
            theory_val = padhye_throughput_mbps(0.10, loss, RTO_MIN_S, MSS_BYTES, b=1) if algo == 'reno' else None
            mn_tp = mn_v['total_throughput_mbps']
            rows.append({
                'scenario': f'{bm_key}_{algo} (1 flow, {label_suffix})',
                'metric': 'throughput',
                'unit': 'Mbps',
                'python_sim': py_tp,
                'mininet_linux': mn_tp,
                'theory': theory_val,
                'diff_py_vs_mn_pct': relative_error_pct(py_tp, mn_tp) if py_tp is not None else None,
            })

    mn_unfair = _read_json(mn_results_dir / 'rtt_unfairness_summary.json')
    py_fair = _read_json(py_results_dir / 'fairness_study.json')
    if mn_unfair and len(mn_unfair.get('flows', [])) >= 2:
        mn_f0 = mn_unfair['flows'][0]['throughput_mbps']
        mn_f1 = mn_unfair['flows'][1]['throughput_mbps']
        mn_ratio = mn_f0 / mn_f1 if mn_f1 > 0 else 0.0
        py_ratio = py_fair['rtt_unfairness']['tp_ratio']['mean'] if py_fair else None
        rows.append({
            'scenario': 'rtt_unfairness T0/T1 (40ms vs 160ms)',
            'metric': 'throughput_ratio',
            'unit': 'ratio',
            'python_sim': py_ratio,
            'mininet_linux': mn_ratio,
            'theory': 4.0,
            'diff_py_vs_mn_pct': relative_error_pct(py_ratio, mn_ratio) if py_ratio is not None else None,
        })

    return rows


def plot_ss_traces(mn_results_dir: Path, plots_dir: Path) -> None:
    """Plot Linux kernel cwnd, ssthresh, and RTT timeseries from ss -tin CSV logs."""
    light_rows = _read_ss_csv(mn_results_dir / 'light_ss.csv')
    med_rows = _read_ss_csv(mn_results_dir / 'medium_ss.csv')
    if not light_rows and not med_rows:
        return

    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(2, 2, figsize=(13.5, 9.0))
    fig.suptitle('Mininet Linux Kernel TCP Reno Measurements (ss -tin)', fontsize=14, fontweight='bold')

    def _plot_panel(rows, ax_cwnd, ax_rtt, title_prefix):
        if not rows:
            ax_cwnd.set_title(f'{title_prefix}: no data')
            ax_rtt.set_title(f'{title_prefix}: no data')
            return
        flow_ids = sorted({r['flow_id'] for r in rows})
        for fid in flow_ids:
            frows = [r for r in rows if r['flow_id'] == fid]
            ax_cwnd.plot([r['time_s'] for r in frows], [r['cwnd'] for r in frows], label=f'Flow {fid} cwnd', linewidth=1.3)
            ss_pts = [(r['time_s'], r['ssthresh']) for r in frows if r['ssthresh'] is not None]
            if ss_pts:
                ax_cwnd.plot([t for t, _ in ss_pts], [s for _, s in ss_pts], '--', alpha=0.7, label=f'Flow {fid} ssthresh')
            rtt_pts = [(r['time_s'], r['rtt_ms']) for r in frows if r['rtt_ms'] is not None]
            if rtt_pts:
                ax_rtt.plot([t for t, _ in rtt_pts], [v for _, v in rtt_pts], label=f'Flow {fid} RTT', linewidth=1.2)
        ax_cwnd.set_xlabel('Time (s)')
        ax_cwnd.set_ylabel('Window (segments)')
        ax_cwnd.set_title(f'{title_prefix}: cwnd & ssthresh')
        ax_cwnd.legend(fontsize=8.5)
        ax_cwnd.grid(True, alpha=0.3)

        ax_rtt.set_xlabel('Time (s)')
        ax_rtt.set_ylabel('RTT (ms)')
        ax_rtt.set_title(f'{title_prefix}: Measured RTT')
        ax_rtt.legend(fontsize=8.5)
        ax_rtt.grid(True, alpha=0.3)

    _plot_panel(light_rows, axes[0, 0], axes[0, 1], 'Light (1 flow, 0% loss)')
    _plot_panel(med_rows, axes[1, 0], axes[1, 1], 'Medium (2 flows, 1% loss)')

    plt.tight_layout()
    plots_dir.mkdir(parents=True, exist_ok=True)
    out = plots_dir / 'mininet_cwnd_rtt.png'
    plt.savefig(out, dpi=180)
    plt.close()
    print(f'Saved: {out}')


def plot_comparison(rows: List[Dict[str, Any]], plots_dir: Path) -> None:
    """Plot bar comparison between Python simulator, Mininet Linux TCP, and analytical model."""
    tp_rows = [r for r in rows if r['metric'] == 'throughput']
    if not tp_rows:
        return

    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt

    labels = [r['scenario'] for r in tp_rows]
    py_vals = [r['python_sim'] or 0.0 for r in tp_rows]
    mn_vals = [r['mininet_linux'] or 0.0 for r in tp_rows]
    th_vals = [r['theory'] or 0.0 for r in tp_rows]

    x = list(range(len(labels)))
    width = 0.25

    fig, ax = plt.subplots(figsize=(12.5, 5.5))
    ax.bar([i - width for i in x], py_vals, width=width, label='Python Simulator', alpha=0.88)
    ax.bar(x, mn_vals, width=width, label='Mininet (Linux Kernel TCP)', alpha=0.88)
    ax.bar([i + width for i in x], th_vals, width=width, label='Analytical (Padhye / Link Cap)', alpha=0.88)

    ax.set_xticks(x)
    ax.set_xticklabels(labels, rotation=18, ha='right', fontsize=9)
    ax.set_ylabel('Throughput (Mbps)')
    ax.set_title('Cross-Validation: Python Simulator vs Mininet Linux Kernel vs Theory', fontweight='bold')
    ax.legend()
    ax.grid(True, axis='y', alpha=0.3)

    plt.tight_layout()
    plots_dir.mkdir(parents=True, exist_ok=True)
    out = plots_dir / 'cross_validation_python_mininet.png'
    plt.savefig(out, dpi=180)
    plt.close()
    print(f'Saved: {out}')


def main() -> None:
    py_results_dir = PROJECT_ROOT / 'results'
    mn_results_dir = PROJECT_ROOT / 'results' / 'mininet'
    plots_dir = PROJECT_ROOT / 'plots'

    if not mn_results_dir.exists() or not list(mn_results_dir.glob('*_summary.json')):
        sys.exit(
            f'No Mininet results found in {mn_results_dir}.\n'
            f'Run experiments first with:\n'
            f'  sudo python3 mininet_lab/run_experiments.py'
        )

    rows = build_comparison_rows(py_results_dir, mn_results_dir)
    write_csv(mn_results_dir / 'cross_validation.csv', rows)

    print('Cross-Validation Summary (Python Simulator vs Mininet Linux Kernel vs Theory):')
    print(f'{"scenario":42s}  {"unit":>5}  {"python":>8}  {"mininet":>8}  {"theory":>8}  {"diff%":>7}')
    for r in rows:
        py_s = f'{r["python_sim"]:8.3f}' if r['python_sim'] is not None else '     n/a'
        mn_s = f'{r["mininet_linux"]:8.3f}' if r['mininet_linux'] is not None else '     n/a'
        th_s = f'{r["theory"]:8.3f}' if r['theory'] is not None else '     n/a'
        df_s = f'{r["diff_py_vs_mn_pct"]:6.1f}%' if r['diff_py_vs_mn_pct'] is not None else '    n/a'
        print(f'{r["scenario"]:42s}  {r["unit"]:>5}  {py_s}  {mn_s}  {th_s}  {df_s}')

    plot_ss_traces(mn_results_dir, plots_dir)
    plot_comparison(rows, plots_dir)


if __name__ == '__main__':
    main()
