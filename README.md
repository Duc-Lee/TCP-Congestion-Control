# TCP Congestion Control Simulator

A discrete-event Python simulator for **TCP Reno** congestion control, modeling Slow Start, Congestion Avoidance, Fast Retransmit / Fast Recovery, and RTO Timeout per RFC 5681 and RFC 6298.

## Setup

Requires Python ≥ 3.10. Core simulation uses the Python standard library only; `matplotlib` and `pytest` are optional dependencies for plotting and running tests.

```bash
python3 -m venv .venv
.venv/bin/pip install -e ".[plot,test]"
```

## Usage

```bash
# Quick single-flow demo (10s)
.venv/bin/python demo/quick_demo.py

# Run scenarios from configs/*.yaml, multi-seed (5 seeds), and parameter sweep
.venv/bin/python src/experiments/run_all.py
.venv/bin/python src/experiments/multiseed.py
.venv/bin/python src/experiments/sweep_parameters.py

# Generate PNG plots in plots/
.venv/bin/python plots/plot_all.py

# Run unit tests
.venv/bin/python -m pytest tests/ -v
```

## Scenarios

| Scenario | Config | Flows | Bandwidth | Propagation Delay | Queue Size | Loss | Duration | Seed |
|----------|--------|-------|-----------|-------------------|------------|------|----------|------|
| Light    | `configs/scenario_light.yaml`  | 1 | 10 Mbps | 50 ms  | 50 pkts | 0% | 10 s | 42  |
| Medium   | `configs/scenario_medium.yaml` | 2 | 10 Mbps | 50 ms  | 30 pkts | 1% | 20 s | 123 |
| Heavy    | `configs/scenario_heavy.yaml`  | 4 | 10 Mbps | 100 ms | 20 pkts | 5% | 30 s | 999 |

**Metrics:** `cwnd` (segments, `MSS = 1460 B`), `ssthresh` (segments), `RTT` (ms, Karn's rule), `Throughput` / `Goodput` (Mbps), and `Jain's Fairness Index`.

## Plots

### Scenario Light (1 flow, no loss)

![Scenario Light](plots/scenario_light.png)

### Scenario Medium (2 flows, 1% loss)

![Scenario Medium](plots/scenario_medium.png)

### Scenario Heavy (4 flows, 5% loss)

![Scenario Heavy](plots/scenario_heavy.png)

For full numerical summaries, see [results/RESULTS_SUMMARY.md](results/RESULTS_SUMMARY.md).

## Model Limitations

- Models a single shared bottleneck link with a Drop-Tail queue (no AQM such as RED or CoDel).
- Simplified receiver sends immediate cumulative ACKs (no Delayed ACK or SACK); the reverse ACK path incurs propagation delay only.
- Implements TCP Reno only (no CUBIC or BBR variants).
