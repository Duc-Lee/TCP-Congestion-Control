"""Physical and RFC protocol constants."""

MSS_BYTES = 1460

# RFC 6298 retransmission timer parameters
ALPHA_RTO = 0.125
BETA_RTO = 0.25
K_RTO = 4.0
RTO_INITIAL_S = 1.0
RTO_MIN_S = 0.2
RTO_MAX_S = 60.0

# RFC 9438 TCP CUBIC parameters (BETA_CUBIC is the window retention factor)
C_CUBIC = 0.4
BETA_CUBIC = 0.7
ALPHA_CUBIC = 3.0 * (1.0 - BETA_CUBIC) / (1.0 + BETA_CUBIC)

# draft-ietf-ccwg-bbr (BBRv3) parameters
BBR_STARTUP_PACING_GAIN = 2.77
BBR_DRAIN_PACING_GAIN = 0.35
BBR_PROBE_BW_GAINS = {
    'down': 0.90,
    'cruise': 1.00,
    'refill': 1.00,
    'up': 1.25,
}
BBR_CWND_GAIN = 2.0
BBR_LOSS_THRESH = 0.02
BBR_BETA = 0.7
BBR_HEADROOM = 0.15
BBR_STARTUP_GROWTH_TARGET = 1.25
BBR_FULL_BW_ROUNDS = 3
BBR_PROBE_RTT_CWND_SEGMENTS = 4
BBR_PROBE_RTT_DURATION_S = 0.2
BBR_MIN_RTT_FILTER_S = 10.0

# Initial and floor congestion window parameters (in MSS segments)
INITIAL_CWND_SEGMENTS = 1
INITIAL_SSTHRESH_SEGMENTS = 64
MIN_SSTHRESH_SEGMENTS = 2
MIN_CWND_SEGMENTS = 1
