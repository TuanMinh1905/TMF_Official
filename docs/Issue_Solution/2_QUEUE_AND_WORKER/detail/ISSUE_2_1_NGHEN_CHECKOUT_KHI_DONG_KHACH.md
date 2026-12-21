# ISSUE 2.1 — Nghẽn Checkout khi đông khách do xử lý đồng bộ trên Baseline V1

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../ISSUE_2_1_NGHEN_CHECKOUT_KHI_DONG_KHACH.md)

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế trên Baseline V1 — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=1` |

---

## 1. Mô tả lỗi

Trên **Baseline V1** (`ENABLE_ASYNC_INFRA=false`, đã hoàn thiện đầy đủ Auth, tồn kho theo size, giỏ hàng DB, đặt hàng, trừ kho, gửi email xác nhận đồng bộ):

- Với **1 khách đặt lẻ**, chức năng cơ bản chạy **hoàn hảo** (`HTTP 201`, `status: "completed"`, `emailSent: true`, tồn kho trừ đúng), nhưng khách phải chờ ~1 giây chỉ để API gửi email xác nhận xong.
- Khi có **10 khách bấm đặt hàng cùng một lúc** qua 1 kênh xử lý hậu cần/SMTP đồng bộ (1000ms/đơn), độ trễ phản hồi tăng tuyến tính — **Khách #10 phải chờ hơn 10.2 giây** mới nhận được xác nhận đặt hàng.

```mermaid
flowchart TD
    K1["10 Khach dat mua cung luc (t = 0ms)"] --> API["API Baseline V1 (createOrder dong bo 1000ms/don)"]
    API -->|"~1.04s"| R1["Khach #01 nhan HTTP 201 (completed)"]
    API -->|"~2.08s"| R2["Khach #02 nhan HTTP 201 (completed)"]
    API -->|"..."| R5["Khach #05 nhan HTTP 201 (~5.13s)"]
    API -->|"~10.24s"| R10["Khach #10 phai cho 10.24s moi nhan HTTP 201"]
```

---

## 2. Từng Step tái hiện lỗi trên Terminal

### Step 1: Kiểm tra điều kiện môi trường (MongoDB & dữ liệu seed)

Chạy lệnh từ thư mục gốc `c:\Users\GP\Desktop\Learn`:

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

> Xác nhận MongoDB đang lắng nghe ở `127.0.0.1:27017` và collection `products` có sẵn 8 sản phẩm thật (đã kèm tồn kho theo size).

---

### Step 2: Đoạn code gây lỗi trong Baseline V1

Trong [orderController.js](../../../../packages/server/src/controllers/orderController.js), khi `ENABLE_ASYNC_INFRA=false`, `createOrder` xử lý gửi email đồng bộ ngay trước khi trả `res.status(201)`:

```javascript
if (!config.enableAsyncInfra) {
  // Baseline V1: xu ly don hang dong bo tron ven trong API (chua dung Redis/Queue/Worker)
  order.status = 'processing';
  await order.save();

  const mailRes = await sendOrderConfirmationEmail(order);
  order.status = 'completed';
  order.emailSent = mailRes.sent;
  order.emailSentAt = mailRes.sentAt;
  await order.save();
}
```

Và trong [repro-issue2-no-queue.js](../../../../packages/server/scripts/repro-issue2-no-queue.js), script gửi 1 đơn lẻ tới `POST /api/orders`, sau đó bắn đồng loạt 10 request tới `POST /api/orders-serial-channel` (gọi trực tiếp hàm `createOrder` thật tuần tự qua 1 kênh SMTP/kho).

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.1

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=1
```

Script thực hiện tuần tự:
1. Kết nối MongoDB thật (`mongodb://localhost:27017/tmf`), lấy sản phẩm mẫu `"Áo thun Boxy Cotton"` (Size `M`, tồn kho ban đầu `18`).
2. Gửi 1 đơn lẻ tới `POST /api/orders` (Baseline V1, `ORDER_PROCESS_DELAY_MS=1000`) để xác nhận chức năng cơ bản chạy đúng.
3. Gửi đồng loạt 10 request bằng `Promise.all` tại `t = 0ms` và đo thời gian chờ phản hồi thực tế của từng khách `#01` → `#10`.
4. Xóa sạch 11 đơn test (`repro-v1-*`) và khôi phục tồn kho Size `M = 18`.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ TRÊN BASELINE V1 — VẤN ĐỀ 2: QUEUE & WORKER
  Chế độ chạy: CHỈ KỊCH BẢN 1 (--case=1)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sản phẩm mẫu thật: "Áo thun Boxy Cotton" | Size M tồn kho ban đầu: 18 | Giá: 249.000đ

[API] Server Baseline V1 thật đang chạy tại http://localhost:5099 (ENABLE_ASYNC_INFRA=false)

------------------------------------------------------------------------
KỊCH BẢN 1: Nghẽn Checkout khi đông khách (Xử lý đồng bộ trong API)
------------------------------------------------------------------------

========================================
[Email Service] GUI EMAIL XAC NHAN DON HANG
========================================
Den:       repro-v1-single@tmf.local
Khach:     Khach Don Le
Don hang:  TMF-NA8ONU
San pham:
  - Áo thun Boxy Cotton (Size M) x1 — 249.000d
Tong tien: 279.000d
========================================

[1 khách] HTTP 201 | #TMF-NA8ONU | status: "completed" | emailSent: true | chờ: 1112ms
          -> Với 1 khách, Baseline V1 chạy hoàn chỉnh (đã trừ kho + gửi email), nhưng phải đứng chờ ~1s mới trả response!

[10 khách cùng lúc] Gửi đồng loạt 10 request tại t = 0ms qua POST /api/orders-serial-channel...
  [Khách #01] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 1045ms (1.04s)
  [Khách #02] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 2080ms (2.08s)
  [Khách #03] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 3095ms (3.10s)
  [Khách #04] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 4117ms (4.12s)
  [Khách #05] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 5130ms (5.13s)
  [Khách #06] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 6145ms (6.14s)
  [Khách #07] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 7161ms (7.16s)
  [Khách #08] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 8178ms (8.18s)
  [Khách #09] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 9214ms (9.21s)
  [Khách #10] HTTP 201 | status: "completed" | emailSent: true | Thời gian chờ: 10238ms (10.24s)

Thống kê độ trễ Checkout (Baseline V1 đồng bộ):
  - Nhanh nhất (Khách #1):   1045ms (~1.0s)
  - Trung bình:              5640ms (~5.6s)
  - Chậm nhất (Khách #10):   10238ms (~10.2s)
  - Tổng thời gian xả 10 đơn: 10243ms
❌ KẾT LUẬN LỖI 2.1: Chức năng cơ bản đúng nhưng API bị nghẽn tuyến tính! Khách #10 phải chờ ~10.2s; nếu 1,000 khách mua cùng lúc, người cuối chờ ~1,000 giây (~16.7 phút) -> Timeout toàn tập!

------------------------------------------------------------------------
[Cleanup] Đã xóa 11 đơn test (repro-v1-*) và khôi phục tồn kho "Áo thun Boxy Cotton" Size M = 18.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Bảng tổng hợp số liệu thực tế đo được:**

| Chỉ số | Kết quả thực tế |
|---|---|
| 1 khách đặt lẻ (`POST /api/orders`) | `1112ms` (`1.11s`, `completed`, `emailSent: true`) |
| Khách #01 (nhanh nhất trong 10 khách) | `1045ms` (`1.04s`) |
| Trung bình 10 khách | `5640ms` (`5.64s`) |
| Khách #10 (chậm nhất trong 10 khách) | `10238ms` (`10.24s`) |
| Tổng thời gian xử lý 10 đơn | `10243ms` |

*(Ghi chú: Đã rút gọn các khối lặp lại `[Email Service]` giữa Khách #01–#10 để dễ đọc; số liệu thời gian và mã kết luận giữ nguyên văn từ terminal.)*

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** `createOrder` ghép chung việc nhận HTTP request với công việc hậu cần tốn thời gian (kiểm hàng, đóng gói, gọi SMTP gửi email) trong cùng luồng đồng bộ. Độ trễ phản hồi tăng tuyến tính theo số người đặt cùng lúc (`O(N)`).
- **Hậu quả thực tế:** Khi Flash Sale có 100–1,000 khách đặt cùng lúc, trình duyệt/load balancer/reverse proxy bị quá thời gian chờ (`Gateway Timeout` 30s–60s), khách tưởng chưa đặt được nên bấm đặt lại nhiều lần gây trùng đơn hoặc bỏ giỏ hàng.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. Bật `ENABLE_ASYNC_INFRA=true` cùng Redis (`docker-compose up -d`).
  2. API chỉ kiểm tra/trừ kho, tạo `Order` + `Outbox`, đẩy job vào Redis Queue `order-processing` rồi trả `HTTP 201` ngay lập tức (vài mili-giây).
  3. `Order Worker` và `Email Worker` chạy nền ở phía sau để chuyển `processing -> completed` và gửi email xác nhận.
- **Kỳ vọng khi Retest với Redis Queue:** Cả 10 request đồng thời đều nhận `HTTP 201` trong `< 100ms`, sau đó Worker xử lý toàn bộ 10 đơn về `completed` và gửi đủ 10 email ở background.

---

## 5. Tự thực hành chạy tay từng bước (Step-by-step không dùng script)

> Phần này **tách biệt hoàn toàn** với phần tái hiện bằng script ở trên. Mọi lệnh dưới đây viết chuẩn cho **Windows PowerShell 5.1** để cậu tự bật server thật, tự gọi API, tự đo thời gian và tự kiểm chứng bằng mắt.

### Chuẩn bị
Mở **2 cửa sổ PowerShell** đều đứng ở thư mục gốc `c:\Users\GP\Desktop\Learn`:
- **Terminal 1:** chạy Backend Server thật.
- **Terminal 2:** gõ từng lệnh test.

### Bước 1 — Terminal 1: Bật Server Baseline V1 thật (chờ email 2 giây/đơn)

```powershell
$env:ENABLE_ASYNC_INFRA="false"
$env:ORDER_PROCESS_DELAY_MS="2000"
$env:SIMULATE_EMAIL_ERROR="false"
node packages/server/src/index.js
```

> Đợi tới khi thấy dòng `TMF Server chay tai port 5000` và `[Mode] Baseline V1 (xu ly dong bo trong API, chi can MongoDB)`.

### Bước 2 — Terminal 2: Lấy 1 sản phẩm thật còn tồn kho Size `M`

```powershell
$prod = (Invoke-RestMethod "http://localhost:5000/api/products").data | Where-Object { $_.stock.M -ge 5 } | Select-Object -First 1
$prod | Select-Object _id, name, price, @{Name="stock_M"; Expression={$_.stock.M}}
```

> Ghi nhớ con số `stock_M` hiện tại (ví dụ: `18`).

### Bước 3 — Terminal 2: Thêm sản phẩm vào giỏ hàng thật trên MongoDB

```powershell
$sessionId = "tay_21_$(Get-Date -Format 'HHmmss')"
$cartBody = @{
  sessionId = $sessionId
  productId = $prod._id
  size = "M"
  qty = 1
} | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:5000/api/cart" -Method Post -ContentType "application/json; charset=utf-8" -Body $cartBody | ConvertTo-Json -Depth 4
```

### Bước 4 — Terminal 2: Đặt 1 đơn lẻ và tự đo thời gian phản hồi

```powershell
$orderBody = @{
  sessionId = $sessionId
  customerName = "Khach Chay Tay 2.1"
  customerEmail = "test-tay-21@tmf.local"
  customerPhone = "0900000021"
  shippingAddress = @{ city = "TP.HCM"; ward = "Ben Nghe"; address = "1 Le Loi" }
  paymentMethod = "COD"
} | ConvertTo-Json -Depth 4

$elapsed = Measure-Command {
  $res = Invoke-RestMethod -Uri "http://localhost:5000/api/orders" -Method Post -ContentType "application/json; charset=utf-8" -Body $orderBody
}
Write-Host "Thoi gian cho 1 don: $([math]::Round($elapsed.TotalMilliseconds)) ms"
$res.data | Select-Object orderNumber, status, emailSent, totalAmount
```

> **Điều cậu sẽ tận mắt thấy:**
> - **Terminal 2:** `status = completed`, `emailSent = True` (chức năng cơ bản chạy chuẩn), nhưng `Thoi gian cho 1 don` khoảng **`~2000 ms`** — khách phải đứng nhìn nút quay đúng 2 giây!
> - **Terminal 1:** In khung `[Email Service] GUI EMAIL XAC NHAN DON HANG` **trước khi** dòng `[API] POST /api/orders 201 ...ms` kết thúc.

### Bước 5 — Terminal 2: Tự gửi liên tiếp 5 đơn (cảm nhận độ trễ cộng dồn)

```powershell
$totalMs = 0
1..5 | ForEach-Object {
  $body = @{
    customerName = "Khach #$_"
    customerEmail = "test-tay-21@tmf.local"
    customerPhone = "0900000021"
    shippingAddress = @{ city = "TP.HCM"; ward = "Ben Nghe"; address = "$_ Le Loi" }
    paymentMethod = "COD"
    items = @(@{ productId = $prod._id; name = $prod.name; size = "M"; qty = 1 })
  } | ConvertTo-Json -Depth 4

  $sw = Measure-Command {
    $r = Invoke-RestMethod -Uri "http://localhost:5000/api/orders" -Method Post -ContentType "application/json; charset=utf-8" -Body $body
  }
  $ms = [math]::Round($sw.TotalMilliseconds)
  $totalMs += $ms
  Write-Host "Don #$_ ($($r.data.orderNumber)) -> cho $ms ms | tich luy $totalMs ms"
}
```

> **Điều cậu sẽ tận mắt thấy:** Nếu 1 kênh xử lý hậu cần/SMTP chỉ xử lý được 1 đơn/2s, tổng thời gian chờ cộng dồn lên **~10,000 ms (10 giây)** cho 5 khách. Nhân lên 1,000 khách sẽ thành ~2,000 giây (~33 phút).

### Bước 6 — Dọn dẹp sau khi test xong

1. Ở **Terminal 1**, nhấn `Ctrl + C` để tắt server.
2. Ở **Terminal 2**, xóa các đơn test và reset tồn kho:

```powershell
node -e "import('mongoose').then(async ({default: m}) => { await m.connect('mongodb://localhost:27017/tmf'); const d = await m.connection.db.collection('orders').deleteMany({ customerEmail: 'test-tay-21@tmf.local' }); console.log('Da xoa:', d.deletedCount); await m.disconnect(); })"
npm run seed
```

