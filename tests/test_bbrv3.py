"""Unit and integration tests for TCP BBRv3 (draft-ietf-ccwg-bbr)."""

import random
from src.constants import BBR_MIN_RTT_FILTER_S, BBR_PROBE_RTT_CWND_SEGMENTS
from src.metrics.collector import MetricsCollector
from src.network.link import BottleneckLink
from src.simulator.scheduler import EventScheduler
from src.simulator.simulation import Simulation
from src.tcp_variants import TCPBBRv3


def test_bbrv3_startup_exits_to_drain_on_plateau():
    sim = Simulation(
        num_flows=1,
        bandwidth_mbps=10.0,
        propagation_delay_ms=50.0,
        queue_size_packets=50,
        packet_loss_rate=0.0,
        seed=42,
        variant='bbrv3',
    )
    sim.run(duration=5.0)
    flow = sim.flows[0]
    assert isinstance(flow, TCPBBRv3)

    modes = [m for _, m in flow.mode_history]
    assert modes[0] == 'STARTUP'
    assert 'DRAIN' in modes
    assert 'PROBE_BW' in modes
    assert modes.index('DRAIN') < modes.index('PROBE_BW')
    assert flow.filled_pipe is True


def test_bbrv3_startup_exits_on_high_loss():
    scheduler = EventScheduler()
    link = BottleneckLink(10.0, 50.0, 50, packet_loss_rate=0.0, rng=random.Random(1), scheduler=scheduler)
    metrics = MetricsCollector()
    bbr = TCPBBRv3(0, scheduler, link, metrics)

    bbr.mode = 'STARTUP'
    bbr.max_bw = 1_250_000.0
    bbr.min_rtt = 0.1
    bbr.delivered_bytes = 50 * bbr.mss
    bbr._round_start_delivered = 0
    bbr._round_lost_bytes = 3 * bbr.mss  # ~5.7% > 2% loss_thresh

    bbr._advance_state_machine(round_started=True, current_time=1.0)
    assert bbr.filled_pipe is True
    assert bbr.mode == 'DRAIN'
    assert bbr.last_round_loss_rate > 0.02


def test_bbrv3_drain_transitions_to_probe_bw():
    scheduler = EventScheduler()
    link = BottleneckLink(10.0, 50.0, 50, packet_loss_rate=0.0, rng=random.Random(1), scheduler=scheduler)
    metrics = MetricsCollector()
    bbr = TCPBBRv3(0, scheduler, link, metrics)

    bbr.max_bw = 1_250_000.0
    bbr.min_rtt = 0.1  # BDP ~= 85.6 segments
    bbr.filled_pipe = True
    bbr._enter_drain(1.0)

    bbr.last_ack = 0
    bbr.next_seq = 120  # flight_size > BDP -> remain in DRAIN
    bbr._advance_state_machine(round_started=False, current_time=1.05)
    assert bbr.mode == 'DRAIN'

    bbr.last_ack = 50  # flight_size = 70 <= BDP -> enter PROBE_BW
    bbr._advance_state_machine(round_started=False, current_time=1.10)
    assert bbr.mode == 'PROBE_BW'
    assert bbr.probe_bw_phase == 'cruise'


def test_bbrv3_probe_rtt_clamps_cwnd_and_recovers():
    sim = Simulation(
        num_flows=1,
        bandwidth_mbps=10.0,
        propagation_delay_ms=50.0,
        queue_size_packets=50,
        packet_loss_rate=0.0,
        seed=42,
        variant='bbrv3',
    )
    sim.run(duration=BBR_MIN_RTT_FILTER_S + 3.0)
    flow = sim.flows[0]
    assert isinstance(flow, TCPBBRv3)

    modes = [m for _, m in flow.mode_history]
    assert 'PROBE_RTT' in modes
    probe_idx = modes.index('PROBE_RTT')
    assert probe_idx + 1 < len(modes)
    assert modes[probe_idx + 1] == 'PROBE_BW'

    probe_start = flow.mode_history[probe_idx][0]
    probe_end = flow.mode_history[probe_idx + 1][0]
    assert (probe_end - probe_start) >= 0.19

    cwnd_during_probe = [
        c for t, c in sim.metrics.get_cwnd_history(0)
        if probe_start <= t <= probe_end
    ]
    assert any(c == float(BBR_PROBE_RTT_CWND_SEGMENTS) for c in cwnd_during_probe)


def test_bbrv3_packet_pacing_avoids_burst():
    sim = Simulation(
        num_flows=1,
        bandwidth_mbps=10.0,
        propagation_delay_ms=50.0,
        queue_size_packets=50,
        packet_loss_rate=0.0,
        seed=42,
        variant='bbrv3',
    )
    flow = sim.flows[0]
    assert isinstance(flow, TCPBBRv3)

    tx_times = []
    orig_enqueue = flow._enqueue_packet

    def spy_enqueue(seq: int) -> None:
        tx_times.append(sim.scheduler.current_time)
        orig_enqueue(seq)

    flow._enqueue_packet = spy_enqueue  # type: ignore[method-assign]
    sim.run(duration=3.0)

    # After STARTUP settles into PROBE_BW, consecutive sends must be spaced in time
    steady_times = [t for t in tx_times if t >= 1.5]
    assert len(steady_times) > 20
    gaps = [b - a for a, b in zip(steady_times, steady_times[1:])]
    zero_gap_ratio = sum(1 for g in gaps if g < 1e-6) / len(gaps)
    assert zero_gap_ratio < 0.05, f'Expected paced sends, got {zero_gap_ratio:.2%} simultaneous bursts'


def test_bbrv3_reproducibility():
    sim1 = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.01, seed=42, variant='bbrv3')
    sim1.run(duration=10.0)
    res1 = sim1.get_results()

    sim2 = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.01, seed=42, variant='bbrv3')
    sim2.run(duration=10.0)
    res2 = sim2.get_results()

    assert res1['flows'][0]['throughput_mbps'] == res2['flows'][0]['throughput_mbps']
    assert res1['flows'][0]['cwnd_history'] == res2['flows'][0]['cwnd_history']
    flow1 = sim1.flows[0]
    flow2 = sim2.flows[0]
    assert isinstance(flow1, TCPBBRv3) and isinstance(flow2, TCPBBRv3)
    assert flow1.pacing_rate_history == flow2.pacing_rate_history


def test_bbrv3_low_queuing_delay_and_loss_resilience():
    # Lossless queue: BBRv3 keeps queuing delay lower than loss-based Reno
    sim_reno = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.0, seed=42, variant='reno')
    sim_reno.run(duration=15.0)
    res_reno = sim_reno.get_results()['flows'][0]

    sim_bbr = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.0, seed=42, variant='bbrv3')
    sim_bbr.run(duration=15.0)
    res_bbr = sim_bbr.get_results()['flows'][0]

    assert res_bbr['throughput_mbps'] > 7.5
    assert res_bbr['avg_rtt_ms'] < res_reno['avg_rtt_ms']

    # 5% random loss: BBRv3 should retain substantially higher throughput than Reno
    sim_reno_loss = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.05, seed=42, variant='reno')
    sim_reno_loss.run(duration=20.0)
    tp_reno_loss = sim_reno_loss.get_results()['flows'][0]['throughput_mbps']

    sim_bbr_loss = Simulation(1, 10.0, 50.0, 50, packet_loss_rate=0.05, seed=42, variant='bbrv3')
    sim_bbr_loss.run(duration=20.0)
    tp_bbr_loss = sim_bbr_loss.get_results()['flows'][0]['throughput_mbps']

    assert tp_bbr_loss > tp_reno_loss * 2.0, (
        f'Expected BBRv3 ({tp_bbr_loss:.2f} Mbps) > 2x Reno ({tp_reno_loss:.2f} Mbps) at 5% loss'
    )
