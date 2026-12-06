# `src/congestion/`: TCP congestion control

**Owner:** Member 2 · **Branch:** `feature/congestion-control`

## Responsibilities

- Sender side of every TCP connection: `sndUna`, `sndNxt`, `flightSize`, `rwnd`, duplicate-ACK counting.
- TCP Reno (RFC 5681): slow start, congestion avoidance, fast retransmit, fast recovery. NewReno partial ACKs (RFC 6582) recommended.
- Retransmission timeout: RTT estimation and backoff (RFC 6298), Karn's rule.
- Keep `cwnd`, `ssthresh`, `rwnd`, `FlightSize` and the phase for each connection, exposed through `getState()`.
- A pluggable algorithm interface + registry, so CUBIC/BBR/Vegas can be added without touching other modules.

## Interfaces

| Implements | Uses |
|---|---|
| `TcpSenderInterface` (`TcpSender`) | `Packet` (ACK fields: `ackNo`, `rwnd`, `echoTimestamp`) |
| `CongestionControlAlgorithm` (`TcpReno`) | `CongestionState`, `CongestionPhase`, `TimerAction` |

The sender **never schedules anything**. Every call returns a `SenderOutput`
(`segments` to transmit + a timer instruction) that the controller executes.

## Files

| File | State |
|---|---|
| `tcp-sender.js` | Constructor and `getState` done; `start`, `onAck`, `onRetransmissionTimeout` **TODO** |
| `reno.js` | `init` done; `onNewAck`, `onDuplicateAck`, `onRecoveryAck`, `onTimeout` **TODO** |
| `rto-estimator.js` | Skeleton, **TODO** |
| `registry.js` | Done. Register new algorithms here |

## Working independently

- Unit tests call `TcpReno` and `TcpSender` directly with hand-made ACK objects (`tests/congestion/`).
- System behaviour: `runMiniSimulation({ network: new MockNetwork(), createSender, ... })`. No controller needed.
- Browser (once the controller works): `/?real=controller,congestion`.

## Implementation tasks (in order)

1. `TcpReno`: the four hooks. Make `tests/congestion/reno.test.js` pass.
2. `RtoEstimator`: RFC 6298 + backoff. Make `rto-estimator.test.js` pass.
3. `TcpSender.start` and the send loop: usable window = `floor(min(cwnd, rwnd)) - flightSize`.
4. `TcpSender.onAck`: new ACK / duplicate ACK / old ACK, RTT samples (skip retransmitted segments), timer rules (restart on new ACK, clear when nothing is outstanding).
5. `TcpSender.onRetransmissionTimeout`: algorithm hook, backoff, retransmit. Document go-back-N vs retransmit-one.
6. Counters (`retransmits`, `timeouts`, `fastRetransmits`) and phase changes must be visible in `getState()`.
7. Run the full-Reno test over `MockNetwork` and compare the sawtooth with the textbook figure.
8. Stretch: NewReno partial ACKs; a second algorithm (e.g. `TcpCubic` or `TcpTahoe`) to show the interface works.
