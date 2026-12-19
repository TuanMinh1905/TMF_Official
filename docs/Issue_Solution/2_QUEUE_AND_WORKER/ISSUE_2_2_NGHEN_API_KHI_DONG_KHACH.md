# ISSUE 2.2 — Nghẽn API khi đông khách do xử lý đồng bộ ("Thu ngân tự vào kho")

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=2` |

---

## 1. Mô tả lỗi

Nếu cố xử lý toàn bộ vòng đời đơn hàng **trực tiếp trong API request** (không tách qua Queue & Worker):

- Thu ngân vừa nhận đơn, vừa tự vào kho lấy đồ, kiểm size, đóng gói (`1000ms`), rồi gửi email trước khi quay lại tiếp khách tiếp theo.
- Khi **10 khách bấm đặt hàng cùng một lúc** (ví dụ đợt Flash Sale), khách thứ 10 phải đứng chờ 9 đơn trước xử lý xong mới nhận được phản hồi `HTTP 201`.

```mermaid
flowchart TD
    K1["10 Khach dat mua cung luc (t = 0ms)"] --> API["Thu ngan / API Server (xu ly dong bo 1000ms/don)"]
    API -->|"~1.11s"| R1["Khach #01 nhan HTTP 201"]
    API -->|"~2.10s"| R2["Khach #02 nhan HTTP 201"]
    API -->|"..."| R5["Khach #05 nhan HTTP 201 (~5.14s)"]
    API -->|"~10.20s"| R10["Khach #10 phai cho 10.20s moi nhan HTTP 201"]
```

---

## 2. Từng Step tái hiện lỗi trên Terminal

### Step 1: Kiểm tra điều kiện môi trường (MongoDB & dữ liệu seed)

```powershell
Get-NetTCPConnection -LocalPort 27017 -State Listen | Select-Object LocalAddress,LocalPort,State; node -e "import('mongoose').then(async ({default: m}) => { await m.connect('mongodb://localhost:27017/tmf'); const count = await m.connection.db.collection('products').countDocuments(); console.log('MongoDB OK | products count =', count); await m.disconnect(); })"
```

**Raw Terminal Output thực tế:**

```text
MongoDB OK | products count = 8
LocalAddress LocalPort  State
------------ ---------  -----
127.0.0.1        27017 Listen
```

---

### Step 2: Đoạn code gây lỗi trong kịch bản tái hiện

Trong [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js), endpoint `POST /api/orders-sync` dùng chuỗi tuần tự `cashierBusyChain` mô phỏng 1 thu ngân xử lý đồng bộ từng đơn một (`sleep(1000)` cho bước kiểm hàng + đóng gói) trước khi trả `res.status(201)`:

```javascript
// Endpoint 2: "Thu ngân tự vào kho làm mọi thứ" — Xử lý đồng bộ tuần tự 1000ms/đơn
app.post('/api/orders-sync', (req, res, next) => {
  const { index, customerName, customerEmail } = req.body;

  // Thu ngân chỉ có 1 người: phải đóng gói xong đơn trước mới nhận đơn sau
  cashierBusyChain = cashierBusyChain
    .then(async () => {
      const order = await Order.create({ ... , status: 'pending' });

      order.status = 'processing';
      await order.save();

      // Giả lập thu ngân tự vào kho lấy đồ, kiểm size & đóng gói (1000ms)
      await sleep(1000);

      order.status = 'completed';
      await order.save();

      emailSentSync += 1;
      res.status(201).json({ success: true, data: order });
    })
    .catch(next);
});
```

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.2

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=2
```

Script thực hiện:
1. Khởi chạy Express server tại port `5099`.
2. Dùng `Promise.all` bắn đồng loạt **10 request `POST /api/orders-sync` tại cùng thời điểm `t = 0ms`**.
3. Đo thời gian chờ phản hồi thực tế (ms) của từng khách từ #01 đến #10.
4. Tính min, trung bình, max và dọn sạch 10 đơn hàng test khỏi MongoDB.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ — VẤN ĐỀ 2: KHÔNG CÓ QUEUE & WORKER (TMF)
  Chế độ chạy: CHỈ KỊCH BẢN 2 (--case=2)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sử dụng sản phẩm mẫu thật: "Ao thun Boxy Cotton" (249.000đ)

[API] Server mô phỏng trạng thái TRƯỚC Giai đoạn 2 đang chạy tại http://localhost:5099

------------------------------------------------------------------------
KỊCH BẢN 2: Thu ngân tự vào kho (Xử lý đồng bộ — 10 khách đặt cùng lúc)
------------------------------------------------------------------------
Đang gửi đồng loạt 10 request POST /api/orders-sync cùng 1 thời điểm (t = 0ms)...

  [Khách #01] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 1110ms (1.11s)
  [Khách #02] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 2101ms (2.10s)
  [Khách #03] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 3111ms (3.11s)
  [Khách #04] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 4132ms (4.13s)
  [Khách #05] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 5145ms (5.14s)
  [Khách #06] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 6161ms (6.16s)
  [Khách #07] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 7171ms (7.17s)
  [Khách #09] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 8178ms (8.18s)
  [Khách #08] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 9197ms (9.20s)
  [Khách #10] HTTP 201 | status: "completed" | Thời gian chờ phản hồi: 10203ms (10.20s)

Thống kê độ trễ API:
  - Nhanh nhất (Khách #1):  1110ms (~1.1s)
  - Trung bình:             5651ms (~5.7s)
  - Chậm nhất (Khách #10):  10203ms (~10.2s)
  - Tổng thời gian xả 10 đơn: 10230ms
❌ KẾT LUẬN LỖI 2: Khách #10 phải chờ ~10.2s mới nhận được xác nhận đặt hàng! Nếu 1,000 khách mua cùng lúc, khách cuối phải chờ ~1,000 giây (~16.7 phút) -> Timeout toàn tập!

------------------------------------------------------------------------
[Cleanup] Đã dọn dẹp 10 đơn hàng test (prefix DEMO-ISSUE2-) khỏi MongoDB.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Bảng tổng hợp số liệu thực tế đo được:**

| Chỉ số | Kết quả thực tế |
|---|---|
| Khách #01 (nhanh nhất) | `1110ms` (`1.11s`) |
| Trung bình 10 khách | `5651ms` (`5.65s`) |
| Khách #10 (chậm nhất) | `10203ms` (`10.20s`) |
| Tổng thời gian xử lý 10 đơn | `10230ms` |

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** API ghép chung việc nhận HTTP request với công việc xử lý hậu cần tốn thời gian (kiểm kho, đóng gói, gửi mail) trong cùng luồng đồng bộ. Độ trễ phản hồi tăng tuyến tính theo số người đặt cùng lúc (`O(N)`).
- **Hậu quả thực tế:** Khi Flash Sale có 100–1,000 khách đặt cùng lúc, trình duyệt/load balancer/reverse proxy bị quá thời gian chờ (`Gateway Timeout` 30s–60s), khách tưởng chưa đặt được nên bấm đặt lại nhiều lần gây trùng đơn hoặc bỏ giỏ hàng.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. Tách việc nhận đơn khỏi việc xử lý đơn: API chỉ lưu `Order` + `Outbox` và đẩy job vào Redis Queue `order-processing` (vài mili-giây) rồi trả `HTTP 201` ngay lập tức cho tất cả 10 khách.
  2. `Order Worker` và `Email Worker` chạy nền ở phía sau xử lý từng job mà không làm khách phải treo màn hình checkout.
- **Kỳ vọng khi Retest với Redis Queue:** Cả 10 request đồng thời đều nhận `HTTP 201` trong khoảng `< 100ms`, sau đó Worker xử lý toàn bộ 10 đơn về `completed` và gửi đủ 10 email ở background.

