# Kết quả thực nghiệm

Tổng hợp kết quả mô phỏng TCP Reno trên 3 kịch bản chính + parametric sweep + multi-seed test.

---

## 1. Kịch bản chuẩn

### Scenario Light (1 flow, no loss)
- **Config:** BW=10 Mbps, RTT=100ms, Queue=50 pkts, Loss=0%, Duration=10.0s, Seed=42
- **Kết quả:**
  - Throughput: 9.087 Mbps
  - Goodput: 9.005 Mbps
  - Packets sent: 7741, Packets dropped: 1 (do queue full khi `cwnd` vượt BDP + queue)

**Nhận xét:** Slow Start tăng gấp đôi mỗi RTT (`1 → 2 → 4 → 8 → ...`) đến `ssthresh = 64`, sau đó chuyển sang Congestion Avoidance tăng tuyến tính đến khi chạm ngưỡng hàng đợi, kích hoạt Fast Retransmit / Fast Recovery.

---

### Scenario Medium (2 flows, 1% loss)
- **Config:** BW=10 Mbps, RTT=100ms, Queue=30 pkts, Loss=1%, Duration=20.0s, Seed=123
- **Kết quả:**
  - Flow 0: Throughput=1.204 Mbps, Goodput=1.186 Mbps
  - Flow 1: Throughput=1.308 Mbps, Goodput=1.290 Mbps
  - Packets sent: 4251, Packets dropped: 44
  - **Jain's Fairness: 0.9983**

**Nhận xét:** 2 flows chia sẻ băng thông rất công bằng theo cơ chế AIMD (sawtooth) và phục hồi nhanh qua 3 dup-ACK.

---

### Scenario Heavy (4 flows, 5% loss)
- **Config:** BW=10 Mbps, RTT=200ms, Queue=20 pkts, Loss=5%, Duration=30.0s, Seed=999
- **Kết quả:**
  - Flow 0: Throughput=0.279 Mbps, Goodput=0.242 Mbps
  - Flow 1: Throughput=0.217 Mbps, Goodput=0.183 Mbps
  - Flow 2: Throughput=0.219 Mbps, Goodput=0.186 Mbps
  - Flow 3: Throughput=0.260 Mbps, Goodput=0.222 Mbps
  - Packets sent: 2331, Packets dropped: 155
  - **Jain's Fairness: 0.9881**

**Nhận xét:** Với RTT lớn (200ms) và mất gói 5%, TCP Reno bị giới hạn mạnh bởi cửa sổ (phù hợp công thức Mathis `~1.22·MSS/(RTT·√p)`), thường xuyên giảm `cwnd` và xảy ra timeout.

---

## 2. Parametric Sweep: Bandwidth vs Packet Loss

Khảo sát 3 mức bandwidth (5, 10, 20 Mbps) × 4 mức loss (0%, 1%, 5%, 10%), 1 flow, RTT=100ms, Queue=50 pkts, Duration=20.0s, Seed=42.

| Bandwidth (Mbps) | Loss Rate | Throughput (Mbps) | Goodput (Mbps) | Dropped |
|------------------|-----------|-------------------|----------------|---------|
| 5                | 0.00      | 4.395             | 4.308          | 6       |
| 5                | 0.01      | 1.264             | 1.240          | 22      |
| 5                | 0.05      | 0.506             | 0.466          | 36      |
| 5                | 0.10      | 0.296             | 0.245          | 50      |
| 10               | 0.00      | 9.341             | 9.293          | 2       |
| 10               | 0.01      | 1.273             | 1.247          | 22      |
| 10               | 0.05      | 0.506             | 0.463          | 36      |
| 10               | 0.10      | 0.298             | 0.248          | 51      |
| 20               | 0.00      | 15.232            | 15.154         | 1       |
| 20               | 0.01      | 1.277             | 1.251          | 22      |
| 20               | 0.05      | 0.507             | 0.463          | 36      |
| 20               | 0.10      | 0.298             | 0.248          | 51      |

**Quan sát:**
1. **Khi Loss = 0%:** Throughput tăng tỷ lệ thuận theo băng thông bottleneck (đạt ~86–93% tại 5–10 Mbps; tại 20 Mbps cần BDP lớn hơn nên đạt 15.232 Mbps trong 20s).
2. **Khi Loss ≥ 1%:** Throughput bị chi phối bởi tỷ lệ mất gói và RTT (loss-limited) gần như độc lập với băng thông (5, 10, 20 Mbps đều cho ~1.27 Mbps ở 1%, ~0.51 Mbps ở 5%, ~0.30 Mbps ở 10%).

---

## 3. Multi-seed Reproducibility Test

Chạy cùng cấu hình với 5 seeds khác nhau (42, 100, 200, 300, 400) — 2 flows, BW=10 Mbps, RTT=100ms, Queue=30 pkts, Loss=2%, Duration=20.0s.

| Seed | Flow 0 TP (Mbps) | Flow 1 TP (Mbps) | Jain's Fairness |
|------|------------------|------------------|-----------------|
| 42   | 0.8976           | 0.9367           | 0.9995          |
| 100  | 0.9455           | 0.9315           | 0.9999          |
| 200  | 0.8474           | 0.9052           | 0.9989          |
| 300  | 0.8100           | 0.7031           | 0.9950          |
| 400  | 0.7306           | 0.9572           | 0.9823          |

**Thống kê Flow 0:**
- Mean: `0.8462 Mbps`
- Std Dev: `0.0737 Mbps`

**Nhận xét:**
- **Reproducibility:** Cùng `seed` luôn cho kết quả giống hệt nhau.
- **Độ ổn định & công bằng:** Trên cả 5 seeds, Jain's Fairness Index đạt từ `0.9823` đến `0.9999`.

---

## 4. Giới hạn mô hình

1. **Simplified receiver:** Trả ACK ngay khi gói đến (chưa mô hình hóa delayed ACK hay SACK).
2. **Ideal reverse path:** Đường ACK chỉ tính propagation delay, bỏ qua serialization/queuing trên chiều ngược.
3. **Single bottleneck:** Mô hình 1 liên kết cổ chai với hàng đợi Drop-Tail (chưa có AQM như RED/CoDel).
4. **TCP Reno only:** Chưa so sánh với CUBIC hay BBR trên môi trường BDP cao / loss cao.
