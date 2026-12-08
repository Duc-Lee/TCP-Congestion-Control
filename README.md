# TCP Congestion Control Simulator

Mô phỏng rời rạc theo sự kiện (discrete-event simulation) cho cơ chế TCP Congestion Control, triển khai hoàn chỉnh **TCP Reno** (Slow Start, Congestion Avoidance, Fast Retransmit/Recovery, RTO Timeout).

---

## Yêu cầu hệ thống

- **Python:** ≥ 3.10
- **Thư viện:** (tùy chọn cho vẽ biểu đồ)
  - `matplotlib` (để chạy `plots/plot_all.py`)

---

## Cài đặt

```bash
git clone <repo-url>
cd TCP-Congestion-Control
```

Nếu muốn vẽ biểu đồ, cài matplotlib:
```bash
pip install matplotlib
```

---

## Cấu trúc thư mục

```
TCP-Congestion-Control/
├── src/
│   ├── tcp_variants/       # TCP Reno
│   ├── network/            # BottleneckLink, Packet
│   ├── simulator/          # EventScheduler, Simulation
│   ├── metrics/            # MetricsCollector
│   └── experiments/        # Script chạy kịch bản
├── configs/                # Cấu hình YAML các kịch bản
├── results/                # Kết quả mô phỏng (JSON)
├── plots/                  # Script vẽ biểu đồ + ảnh PNG
├── tests/                  # Unit tests
├── demo/                   # Script demo nhanh
├── pyproject.toml          # Phụ thuộc
└── README.md
```

---

## Chạy mô phỏng

### 1. Chạy toàn bộ kịch bản thực nghiệm

```bash
python3 src/experiments/run_all.py
```

Kết quả lưu vào:
- `results/*_summary.json` — tổng hợp throughput, goodput, Jain's Fairness
- `results/*_timeseries.json` — chuỗi thời gian cwnd, ssthresh, RTT

### 2. Vẽ biểu đồ

```bash
python3 plots/plot_all.py
```

Biểu đồ PNG xuất ra `plots/scenario_*.png` với:
- Cwnd theo thời gian
- Ssthresh theo thời gian
- RTT theo thời gian
- Throughput vs Goodput (bar chart)

### 3. Chạy unit tests

```bash
python3 -m pytest tests/
```

Hoặc chạy thủ công từng test:
```bash
python3 -c "
import sys
sys.path.insert(0, '.')
from tests.test_tcp_reno import test_slow_start_exponential_growth
test_slow_start_exponential_growth()
print('PASS')
"
```

---

## Kịch bản thực nghiệm

### Scenario Light
- 1 luồng, băng thông 10 Mbps, RTT 100ms, không mất gói
- Mục tiêu: quan sát Slow Start → Congestion Avoidance

### Scenario Medium
- 2 luồng, băng thông 10 Mbps, RTT 100ms, mất gói 1%
- Mục tiêu: đánh giá fairness giữa 2 flows

### Scenario Heavy
- 4 luồng, băng thông 10 Mbps, RTT 200ms, mất gói 5%, hàng đợi nhỏ
- Mục tiêu: quan sát timeout, retransmission, fairness kém hơn

---

## Tái lập kết quả

Với cùng `seed`, kết quả hoàn toàn tái lập được:

```python
from src.simulator.simulation import Simulation

sim = Simulation(
    num_flows=1,
    bandwidth_mbps=10,
    propagation_delay_ms=50,
    queue_size_packets=50,
    packet_loss_rate=0.0,
    seed=42
)
sim.run(duration=10.0)
results = sim.get_results()
```

---

## Giả định và giới hạn

1. **Simplified receiver:** ACK trả về ngay khi packet đến receiver (không mô phỏng delayed ACK)
2. **Perfect clock:** không có jitter hay drift
3. **Single bottleneck:** chỉ có 1 link bottleneck, không mô phỏng routing phức tạp
4. **Drop-Tail queue:** không có AQM (RED, CoDel, etc.)
5. **TCP Reno only:** chưa có CUBIC, BBR (có thể mở rộng bằng cách thêm class trong `src/tcp_variants/`)

---

## Chỉ tiêu đánh giá

- **cwnd (segments):** congestion window theo thời gian
- **ssthresh (segments):** slow start threshold
- **RTT (ms):** round-trip time thực đo
- **Throughput (Mbps):** tổng bytes gửi / thời gian
- **Goodput (Mbps):** tổng bytes ACK thành công / thời gian
- **Jain's Fairness Index:** (∑xi)² / (n·∑xi²) với xi là throughput của flow i

---

## Tác giả

Đề 10: TCP Congestion Control — Mô phỏng rời rạc theo sự kiện

Phiên bản Python: 3.14.4

---

## Tham khảo

- RFC 5681: TCP Congestion Control
- RFC 6298: Computing TCP's Retransmission Timer
- RFC 2001: TCP Slow Start, Congestion Avoidance, Fast Retransmit, and Fast Recovery
