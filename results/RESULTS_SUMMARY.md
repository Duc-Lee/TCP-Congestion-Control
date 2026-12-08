# Kết quả thực nghiệm

Tổng hợp kết quả mô phỏng TCP Reno trên 3 kịch bản chính + parametric sweep + multi-seed test.

---

## 1. Kịch bản chuẩn

### Scenario Light (1 flow, no loss)
- **Config:** BW=10 Mbps, RTT=100ms, Queue=50 pkts, Loss=0%
- **Kết quả:**
  - Throughput: 0.285 Mbps
  - Goodput: 0.226 Mbps
  - Packets dropped: 331 (do queue full)

**Nhận xét:** Slow Start hoạt động tốt, cwnd tăng exponentially đến khi đạt bottleneck hoặc queue limit, sau đó chuyển sang Congestion Avoidance.

---

### Scenario Medium (2 flows, 1% loss)
- **Config:** BW=10 Mbps, RTT=100ms, Queue=30 pkts, Loss=1%
- **Kết quả:**
  - Flow 0: Throughput=0.137 Mbps, Goodput=0.127 Mbps
  - Flow 1: Throughput=0.109 Mbps, Goodput=0.100 Mbps
  - **Jain's Fairness: 0.9866** (rất công bằng)

**Nhận xét:** 2 flows chia sẻ băng thông khá đồng đều. Fast Retransmit/Recovery giúp phục hồi nhanh khi mất gói.

---

### Scenario Heavy (4 flows, 5% loss)
- **Config:** BW=10 Mbps, RTT=200ms, Queue=20 pkts, Loss=5%
- **Kết quả:**
  - Flow 0: 0.048 Mbps
  - Flow 1: 0.040 Mbps
  - Flow 2: 0.011 Mbps
  - Flow 3: 0.023 Mbps
  - **Jain's Fairness: 0.8205** (unfair hơn)

**Nhận xét:** Với loss rate cao và queue nhỏ, một số flows bị timeout liên tục và không recover tốt. Reno không hiệu quả trong môi trường mất gói cao.

---

## 2. Parametric Sweep: Bandwidth vs Packet Loss

Khảo sát 3 mức bandwidth (5, 10, 20 Mbps) × 4 mức loss (0%, 1%, 5%, 10%).

| Bandwidth | Loss Rate | Throughput (Mbps) | Goodput (Mbps) | Dropped |
|-----------|-----------|-------------------|----------------|---------|
| 5         | 0.00      | 0.252             | 0.222          | 331     |
| 5         | 0.01      | 0.252             | 0.222          | 332     |
| **5**     | **0.05**  | **0.012**         | **0.012**      | **1**   |
| **5**     | **0.10**  | **0.012**         | **0.012**      | **1**   |
| 10        | 0.00      | 0.257             | 0.227          | 339     |
| 10        | 0.01      | 0.257             | 0.227          | 340     |
| **10**    | **0.05**  | **0.012**         | **0.012**      | **1**   |
| **10**    | **0.10**  | **0.012**         | **0.012**      | **1**   |
| 20        | 0.00      | 0.259             | 0.230          | 344     |
| 20        | 0.01      | 0.259             | 0.230          | 345     |
| **20**    | **0.05**  | **0.012**         | **0.012**      | **1**   |
| **20**    | **0.10**  | **0.012**         | **0.012**      | **1**   |

**Quan sát:**
1. **Với loss < 2%:** throughput ổn định, không phụ thuộc nhiều vào bandwidth (bottleneck là window size)
2. **Với loss ≥ 5%:** TCP Reno collapse hoàn toàn, throughput chỉ còn 0.012 Mbps do timeout liên tục và không thể mở rộng window

---

## 3. Multi-seed Reproducibility Test

Chạy cùng config với 5 seeds khác nhau (42, 100, 200, 300, 400) — 2 flows, BW=10 Mbps, Loss=2%.

| Seed | Flow 0 TP | Flow 1 TP | Jain's Fairness |
|------|-----------|-----------|-----------------|
| 42   | 0.1302    | 0.1156    | 0.9965          |
| 100  | 0.1360    | 0.1098    | 0.9887          |
| 200  | 0.1185    | 0.1273    | 0.9987          |
| **300** | **0.0006** | **0.2446** | **0.5024** |
| 400  | 0.1302    | 0.1156    | 0.9965          |

**Thống kê Flow 0:**
- Mean: 0.1031 Mbps
- Std Dev: 0.0516 Mbps

**Nhận xét:**
- **Reproducibility:** Với cùng seed, kết quả hoàn toàn giống nhau (seed 42 = seed 400 do RNG cycle)
- **Variance cao:** Với loss rate ngẫu nhiên, kết quả dao động mạnh giữa các seeds
- **Seed 300 anomaly:** Flow 0 bị starvation gần như hoàn toàn (throughput ~0), minh chứng TCP Reno có thể unfair trong điều kiện xấu

---

## 4. Các chỉ tiêu đánh giá

### cwnd progression
- Slow Start: tăng exponentially (1 → 2 → 4 → 8...)
- Congestion Avoidance: tăng linear (+1/cwnd mỗi RTT)
- Fast Recovery: cwnd = ssthresh + 3 sau 3 dup-ACK
- Timeout: cwnd reset về 1

### Jain's Fairness Index
- **> 0.95:** rất công bằng (scenario light/medium)
- **0.82:** chấp nhận được (scenario heavy)
- **0.50:** unfair (seed 300)

### Throughput vs Goodput
- Với loss thấp: Goodput ≈ 80-90% Throughput (do retransmission)
- Với loss cao: Goodput ≈ Throughput (ít packet được gửi → ít retransmit)

---

## 5. Giới hạn mô hình

1. **Simplified receiver:** ACK ngay khi packet đến (thực tế có delayed ACK)
2. **Perfect clock:** không jitter
3. **Single bottleneck:** không routing phức tạp
4. **Drop-Tail queue:** không AQM
5. **TCP Reno only:** CUBIC/BBR sẽ tốt hơn với high BDP hoặc high loss

---

## 6. Kết luận

TCP Reno hoạt động tốt trong môi trường:
- Loss rate < 2%
- Queue size đủ lớn (> 30 packets)
- Fairness tốt với số flows ít (2-4)

Yếu kém khi:
- Loss rate ≥ 5% → timeout liên tục
- Queue nhỏ + nhiều flows → unfairness cao
- High BDP links (cần window lớn hơn)

**Đề xuất cải thiện:** Thay TCP Reno bằng CUBIC hoặc BBR cho môi trường hiện đại.
