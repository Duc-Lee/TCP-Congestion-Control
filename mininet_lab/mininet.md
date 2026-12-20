# Kế hoạch Bổ sung Mininet + Wireshark (ET4230 — Đề 10)

Mục tiêu: Giữ nguyên bộ mô phỏng Python hiện có (làm lõi giải thích thuật toán & đối chiếu toán học tái lập 100%) và bổ sung mô-đun **Mininet + Wireshark** để đo trực tiếp **Linux kernel TCP thật** (`reno`, `cubic`, tùy chọn `bbr`), thu file `.pcap` phục vụ minh chứng bảo vệ và đối chiếu 3 chiều: Lý thuyết ↔ Python Simulator ↔ Linux Kernel (Mininet).

## 1. Hiện trạng môi trường trên máy

Kiểm tra nhanh trên máy hiện tại cho thấy:

* **Đã có sẵn:** `tcpdump`, `ss`, `tc`, và kernel hỗ trợ sẵn thuật toán `reno`, `cubic` (`/proc/sys/net/ipv4/tcp_available_congestion_control`).
* **Chưa cài:** `mininet` (`mn`), `iperf3`, `tshark` / `wireshark`.
* **Cài đặt trên Ubuntu (chỉ cần 1 lệnh):**

```bash
sudo apt update && sudo apt install -y mininet iperf3 tshark wireshark
# Tùy chọn nạp thêm BBR nếu kernel hỗ trợ:
sudo modprobe tcp_bbr
```

## 2. Kiến trúc thư mục bổ sung

Không đụng vào code lõi `src/` hiện có; phần Mininet + Wireshark được tách gọn thành mô-đun riêng:

```text
TCP-Congestion-Control/
├── mininet/
│   ├── topology.py             # Dumbbell topology (TCLink: bw, delay, loss, Drop-Tail queue, per-flow RTT)
│   ├── collectors.py           # Parser đọc log `ss -ti` (cwnd, ssthresh, rtt, rto) & JSON `iperf3`
│   ├── run_experiments.py      # Script chạy tự động 4 kịch bản + quay `tcpdump` xuất .pcap
│   ├── analyze_and_compare.py  # Đối chiếu 3 chiều Python vs Mininet vs Lý thuyết & vẽ biểu đồ PNG
│   └── WIRESHARK_GUIDE.md      # Hướng dẫn lọc gói tin & vẽ đồ thị TCP Stream Graphs trong Wireshark
├── demo/
│   └── traces/                 # File .pcap gọn để mở trực tiếp trên Wireshark khi bảo vệ
├── results/
│   └── mininet/                # Dữ liệu đo thật (CSV từ ss -ti, JSON từ iperf3, bảng đối chiếu)
└── tests/
    └── test_mininet_parsers.py # Unit test cho parser ss/iperf3 & tính toán metric (không cần sudo)
```

## 3. Các kịch bản thực nghiệm trên Mininet

Mỗi kịch bản tạo mạng Dumbbell (`h1..hN — s1 —[bottleneck]— s2 — r1..rN`) bằng `TCLink` (`tc tbf/netem`):

| Kịch bản | Cấu hình mạng | Biến thể Linux TCP | Dữ liệu thu được |
| :--- | :--- | :--- | :--- |
| **`1. light`** | 1 luồng, BW 10 Mbps, RTT 100 ms, Loss 0%, Q = 30 pkts, 15 s | `reno` | `cwnd(t)`, `ssthresh(t)`, `RTT(t)` từ `ss -ti` + `light.pcap` (quan sát Slow Start → CA → Drop-Tail) |
| **`2. medium`** | 2 luồng, BW 10 Mbps, RTT 100 ms, Loss 1%, Q = 30 pkts, 20 s | `reno` | Throughput/luồng, retransmits, Jain's Fairness + `medium.pcap` |
| **`3. rtt_unfairness`** | 2 luồng chung bottleneck 10 Mbps, `h1` RTT 40 ms vs `h2` RTT 160 ms, 20 s | `reno` | Tỷ số $T_0/T_1$ thật trên Linux kernel vs tỷ số Python (`3.87`) & lý thuyết (`4.0`) + `rtt_unfairness.pcap` |
| **`4. variants`** | 1 luồng, High-BDP (50 Mbps, RTT 100 ms, Loss 0.1%, 20 s) và Loss 1% | `reno` vs `cubic` (+ `bbr` nếu bật được) | So sánh throughput, RTT, retransmits giữa các biến thể Linux TCP thật (`iperf3 -C <algo>`) |

**Cơ chế đo thực tế trong mỗi kịch bản:**

* **Lưu lượng thật:** `iperf3 -s` trên receiver và `iperf3 -c ... -C <algo> -J` trên sender.
* **Chuỗi thời gian `cwnd`, `ssthresh`, `RTT`:** lấy mẫu `ss -tin` mỗi `50 ms` trên host gửi → parse chuẩn sang CSV.
* **Gói tin Wireshark:** chạy `tcpdump -i s1-eth... -s 96 -w demo/traces/<scenario>.pcap` (cắt snaplen 96 bytes để chỉ giữ Ethernet/IP/TCP header, file `.pcap` rất nhẹ vài trăm KB–vài MB, đủ mở trọn bộ TCP Stream Graphs trên Wireshark mà không làm phình file zip nộp bài).

## 4. Phân tích, Biểu đồ & Hướng dẫn Wireshark

1. **Biểu đồ từ Mininet (`plots/mininet_*.png`):**
   * `plots/mininet_cwnd_rtt.png`: diễn biến `cwnd`, `ssthresh`, `RTT` thật của Linux TCP Reno (Light & Medium).
   * `plots/cross_validation_python_mininet.png`: đối chiếu **Python Simulator vs Mininet (Linux Kernel) vs Lý thuyết (Mathis/Padhye)** — đồng thời giải thích rõ nguyên nhân sai khác giữa mô phỏng lý thuyết và Linux thực tế (IW10 theo RFC 6928, SACK, Delayed ACK, PRR, HyStart++).

2. **Hướng dẫn Wireshark (`mininet/WIRESHARK_GUIDE.md`):**
   * Bộ filter chuẩn để trình diễn trước giảng viên:
     * `tcp.analysis.duplicate_ack` (bắt 3 Dup-ACK)
     * `tcp.analysis.fast_retransmission` (Fast Retransmit)
     * `tcp.analysis.retransmission` (RTO Retransmission)
   * Các bước mở 3 đồ thị trực tiếp trong Wireshark: *Statistics → TCP Stream Graphs → Time-Sequence (Stevens), Round Trip Time, và Throughput*.

3. **Cập nhật tài liệu (`README.md`, `results/RESULTS_SUMMARY.md`):**
   * Thêm mục hướng dẫn chạy Mininet + Wireshark và bảng đối chiếu 3 chiều sau khi có số liệu chạy thật.

## 5. Kiểm thử & Xác minh

* **Không cần sudo (`pytest`):** Viết `tests/test_mininet_parsers.py` kiểm thử parser `ss -ti`, parser `iperf3 -J`, và bộ tính Jain's Fairness/cross-validation; đảm bảo toàn bộ `pytest tests/ -v` đều pass.
* **Chạy thực tế (cần `sudo` trên Linux):** Sau khi cài `mininet`, `iperf3`, `tshark`, chạy `sudo python3 mininet/run_experiments.py` → kiểm tra CSV, JSON, `.pcap` (xác nhận gói tin bằng `tshark`) → chạy `.venv/bin/python mininet/analyze_and_compare.py` để sinh biểu đồ đối chiếu.

## 6. Điểm cần bạn xác nhận trước khi triển khai

1. **Phạm vi thực hiện ngay lúc này:**
   * (1) Viết toàn bộ code Mininet + parser + script phân tích/vẽ đối chiếu + `WIRESHARK_GUIDE.md` + unit test (sẵn sàng để bạn chạy `sudo apt install` và `sudo python3 mininet/run_experiments.py` trên terminal của bạn), hay
   * (2) Làm cả (1) và thử cài `mininet` / `iperf3` / `tshark` rồi chạy thực tế luôn (*lưu ý: `sudo` cần bạn nhập mật khẩu ở terminal ngoài hoặc cấp quyền*)?

2. Có muốn bật thêm **`bbr`** (ngoài `reno` và `cubic`) trong kịch bản so sánh biến thể của Mininet nếu kernel hỗ trợ `modprobe tcp_bbr` không? (*Khuyến nghị: Có, vì Đề 10 nhắc trực tiếp Reno/CUBIC/BBR và Linux kernel có sẵn BBR luôn!*)