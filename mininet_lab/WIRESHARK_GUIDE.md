# Hướng dẫn Phân tích Gói tin TCP trên Wireshark

Tài liệu này hướng dẫn mở và phân tích các file `.pcap` thu được từ Mininet (`demo/traces/*.pcap`) để minh chứng cơ chế **Slow Start, Congestion Avoidance, 3 Dup-ACK Fast Retransmit, RTO Timeout** và **RTT Unfairness** khi viết báo cáo hoặc bảo vệ Đề 10.

---

## 1. Cài đặt và chạy thu trace

```bash
# Cài đặt công cụ trên Ubuntu
sudo apt update && sudo apt install -y mininet iperf3 tshark wireshark

# Tùy chọn nạp thêm BBR nếu kernel hỗ trợ
sudo modprobe tcp_bbr

# Chạy toàn bộ kịch bản Mininet và tự động ghi .pcap vào demo/traces/
sudo python3 mininet_lab/run_experiments.py

# Phân tích và vẽ biểu đồ đối chiếu 3 chiều (Python vs Mininet vs Lý thuyết)
.venv/bin/python mininet_lab/analyze_and_compare.py
```

Các file trace sinh ra trong `demo/traces/`:
- `light.pcap`: 1 luồng TCP Reno, 10 Mbps, RTT 100 ms, mất gói 0%, Drop-Tail 50 gói.
- `medium.pcap`: 2 luồng TCP Reno, 10 Mbps, RTT 100 ms, mất gói 1%, Drop-Tail 30 gói.
- `rtt_unfairness.pcap`: 2 luồng TCP Reno dùng chung bottleneck (RTT 40 ms vs 160 ms).
- `variant_high_bdp_<algo>.pcap` và `variant_loss1pct_<algo>.pcap`: đối chứng `reno`, `cubic` (và `bbr`).

---

## 2. Bộ lọc Display Filter chuẩn trên Wireshark

Mở file `.pcap` bằng lệnh `wireshark demo/traces/medium.pcap &` rồi nhập các filter sau vào thanh lọc:

| Mục tiêu kiểm chứng | Display Filter trong Wireshark | Ý nghĩa quan sát |
|---|---|---|
| Chỉ xem luồng dữ liệu iperf3 (luồng 0) | `tcp.port == 5201` | Tách riêng từng luồng TCP (`5201` = Flow 0, `5202` = Flow 1) |
| Bắt gói Duplicate ACK | `tcp.analysis.duplicate_ack` | Xác nhận phía nhận gửi liên tiếp `Dup ACK #1, #2, #3` |
| Bắt sự kiện Fast Retransmit | `tcp.analysis.fast_retransmission` | Xác nhận phía gửi phát lại ngay gói mất sau 3 Dup-ACK mà không chờ RTO |
| Bắt sự kiện truyền lại do Timeout | `tcp.analysis.retransmission && !tcp.analysis.fast_retransmission` | Xác nhận gói được gửi lại sau khoảng nghỉ RTO |
| Xem giai đoạn bắt tay & MSS/SACK | `tcp.flags.syn == 1` | Kiểm tra MSS (`1460`), Window Scaling và SACK Permitted của Linux TCP |

---

## 3. Xuất 3 đồ thị kinh điển trong Wireshark (đưa vào báo cáo / demo)

1. Nhấp chọn 1 gói dữ liệu bất kỳ thuộc luồng muốn phân tích (ví dụ gói từ `10.0.0.1` → `10.0.0.101`, cổng đích `5201`).
2. Vào menu **Statistics → TCP Stream Graphs**:
   - **Time-Sequence (Stevens) / tcptrace:**
     - Quan sát đường cong dốc tăng dần theo hàm mũ ở đầu kết nối (**Slow Start**), chuyển sang tăng tuyến tính (**Congestion Avoidance**), và các đoạn phẳng/bậc thang khi xảy ra mất gói & Fast Retransmit.
   - **Round Trip Time:**
     - Với `light.pcap`, thấy rõ RTT giữ ổn định ~`100 ms` rồi tăng dần do hàng đợi Drop-Tail tích tụ cho tới khi tràn buffer và rớt gói.
   - **Throughput:**
     - Quan sát tốc độ tức thời dao động dạng răng cưa (sawtooth) của AIMD quanh băng thông bottleneck.

---

## 4. Lưu ý khi giải thích chênh lệch giữa Linux TCP (Mininet) và Mô phỏng Python / Lý thuyết

Khi đối chiếu số liệu trong `results/mininet/cross_validation.csv`, kết quả Linux TCP thật thường khác mô hình lý thuyết đơn giản (Mathis/Padhye) và simulator Python vì các cơ chế chuẩn hiện đại trong nhân Linux:

1. **Initial Window = 10 segments (RFC 6928):** Linux bắt đầu với `IW10` thay vì `IW1` như mô hình giáo trình.
2. **SACK (RFC 2018) và PRR (RFC 6937):** Linux mặc định bật Selective ACK và Proportional Rate Reduction nên phục hồi nhiều gói mất trong 1 cửa sổ tốt hơn Reno thuần.
3. **Delayed ACK (RFC 5681 §4.2):** Phía nhận Linux gộp 1 ACK cho mỗi 2 phân đoạn (`b = 2`), làm tốc độ tăng cửa sổ khác nhẹ so với giả định `b = 1`.
4. **HyStart++ & Pacing:** CUBIC và BBR trong nhân Linux có cơ chế thoát Slow Start sớm và điều tốc gói tin (pacing), giúp giảm burst tràn hàng đợi Drop-Tail.
