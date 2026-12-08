from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent.parent))

from src.simulator.simulation import Simulation


sim = Simulation(
    num_flows=1,
    bandwidth_mbps=10,
    propagation_delay_ms=50,
    queue_size_packets=50,
    packet_loss_rate=0.0,
    seed=42
)

print('Running 10-second TCP Reno simulation...')
sim.run(duration=10.0)

results = sim.get_results()
flow = results['flows'][0]

print(f'\n✓ Simulation complete')
print(f'  Throughput: {flow["throughput_mbps"]:.3f} Mbps')
print(f'  Goodput: {flow["goodput_mbps"]:.3f} Mbps')
print(f'  Bytes sent: {flow["total_bytes_sent"]}')
print(f'  Bytes acked: {flow["total_bytes_acked"]}')

cwnd_history = flow['cwnd_history']
print(f'\ncwnd progression (first 15 samples):')
for t, c in cwnd_history[:15]:
    print(f'  t={t:.4f}s  cwnd={c:.2f} segments')
