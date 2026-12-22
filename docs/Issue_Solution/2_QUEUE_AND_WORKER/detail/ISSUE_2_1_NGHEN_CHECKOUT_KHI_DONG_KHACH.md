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
> Gửi yêu cầu đến Backend → Lấy danh sách sản phẩm → Lọc sản phẩm → Tồn kho Size M ≥ 5 → Chọn sản phẩm đầu tiên thỏa điều kiện → Biến lưu thông tin sản phẩm vừa chọn → Hiển thị thông tin cần thiết để test.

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

---

## 6. Tự thực hành chạy tay ở phía ngoài trên Cloud (Website + DevTools + MongoDB VPS)

> Phần này giúp cậu **nhìn lỗi trực tiếp bằng mắt trên hạ tầng Cloud thật**: thao tác mua hàng trên Website công khai (**`https://tmf.34-142-154-149.sslip.io`** — Google Cloud VM `learntmf`, Singapore `asia-southeast1-b`), theo dõi request treo trên **Chrome DevTools (Network)**, soi trực tiếp **MongoDB chạy trong Docker trên VPS**, và đối chiếu trên **Admin Dashboard**.
>
> *(Nếu muốn chạy ở Local thay vì Cloud: đổi URL về `http://localhost:3000`, tự bật `node packages/server/src/index.js` + `npm run dev:client`, và xem DB trực tiếp ở `mongodb://localhost:27017/tmf` hoặc Mongo Express `http://localhost:8081`.)*
>
> Ở bài test này ta tạm đặt `ORDER_PROCESS_DELAY_MS=8000` (**8 giây**) trên VPS để cậu có dư thời gian chuyển cửa sổ soi dữ liệu **ngay trong lúc nút đặt hàng đang bị treo**. *(Nhớ chạy **Bước 7** ở cuối để đưa Cloud về lại `async-infra` bình thường nhé!)*

### Chuẩn bị (3 nơi quan sát)

1. **Trình duyệt Website thật:** mở **`https://tmf.34-142-154-149.sslip.io`** (có thể test bằng cả laptop lẫn điện thoại bật 4G!).
2. **Cửa sổ SSH vào Google Cloud VM (`learntmf` — `34.142.154.149`):**
   - Vào **Google Cloud Console → Compute Engine → VM instances** → bấm nút **`SSH`** ở dòng `learntmf`.
   - Lên quyền root và chuyển file `.env` sang **Baseline V1** (`ORDER_PROCESS_DELAY_MS=8000`):

```bash
sudo -i
cd /var/www/TMF_Official
sed -i 's/^ENABLE_ASYNC_INFRA=.*/ENABLE_ASYNC_INFRA=false/' .env
sed -i 's/^ORDER_PROCESS_DELAY_MS=.*/ORDER_PROCESS_DELAY_MS=8000/' .env
sed -i '/^SIMULATE_EMAIL_ERROR=/d' .env
pm2 restart tmf-api
curl -s https://tmf.34-142-154-149.sslip.io/api/health
```

> Đợi tới khi thấy dòng JSON trả về có **`"mode":"baseline-v1"`** là sẵn sàng. *(Chỉnh thẳng `.env` rồi `pm2 restart tmf-api` giúp tránh bị PM2 cache biến môi trường cũ.)*

3. **Soi MongoDB trên VPS (an toàn vì cổng `27017` chỉ mở nội bộ `127.0.0.1`):**
   - **Cách nhanh (không cần cài thêm):** chạy lệnh `docker exec tmf-mongodb mongosh ...` ngay trên cửa sổ SSH ở Bước 4 & 5.
   - **Cách xem bằng chuột trên MongoDB Compass (tùy chọn):** trên PowerShell laptop mở SSH tunnel (giữ cửa sổ đó chạy suốt lúc test):
     ```powershell
     gcloud compute ssh learntmf --zone=asia-southeast1-b -- -L 27018:127.0.0.1:27017
     ```
     Rồi mở **MongoDB Compass** kết nối tới `mongodb://localhost:27018/tmf` (database `tmf`, 4 collection: `products`, `orders`, `carts`, `outboxes`).

---

### Bước 1 — Mở sẵn công cụ quan sát phía ngoài

- **Trên trình duyệt Website (`https://tmf.34-142-154-149.sslip.io`):** nhấn `F12` → chọn tab **Network** → chọn bộ lọc **Fetch/XHR** → tích ô **Preserve log** (để giữ nguyên log kể cả khi bấm `F5` tải lại trang).
- *(Tùy chọn)* Mở sẵn 1 tab khác vào **`https://tmf.34-142-154-149.sslip.io/admin`**.

### Bước 2 — Kiểm tra tồn kho ban đầu & thêm vào giỏ trên Website Cloud

1. Vào `https://tmf.34-142-154-149.sslip.io/catalog`, bấm chọn 1 sản phẩm (ví dụ: **Áo thun Boxy Cotton**).
2. Chọn **Size `M`** → ghi nhớ tồn kho hiển thị (ví dụ: `Size M: Còn 18 sản phẩm`).
3. Bấm **`Thêm vào giỏ hàng →`**.

### Bước 3 — Vào trang Checkout & bấm Đặt hàng

1. Mở Giỏ hàng (`/cart` hoặc Cart Drawer) rồi chuyển sang `https://tmf.34-142-154-149.sslip.io/checkout`.
2. Điền thông tin test:
   - **Họ và tên:** `Khach Test UI`
   - **Email:** `test-ui-21@tmf.local`
   - **Số điện thoại:** `0900000021`
   - **Tỉnh / Thành phố:** `TP.HCM`
   - **Phường / Xã:** `Ben Nghe`
   - **Số nhà, tên đường:** `1 Le Loi`
   - **Thanh toán:** chọn `Thanh toán khi nhận hàng (COD)`
3. Bấm nút **Clear (⊘)** trong DevTools Network cho sạch log, sau đó bấm **`Xác nhận đặt hàng ↗`**.

### Bước 4 — Tận mắt thấy lỗi NGAY TRONG 8 GIÂY BỊ TREO

> Làm nhanh ngay sau khi bấm **`Xác nhận đặt hàng ↗`** (trong khoảng giây thứ 1 → giây thứ 7):

1. **Trên Website:**
   - Nút đổi thành **`Đang xử lý đơn hàng...`** (bị khóa/mờ).
   - Màn hình đứng im, không chuyển sang trang xác nhận thành công.
2. **Trên DevTools → Network:**
   - Dòng `orders` (`POST /api/orders`) bị treo ở Status **`(pending)`**.
   - Bấm vào dòng `orders` → tab **Timing**: thanh **Waiting for server response (TTFB)** kéo dài liên tục suốt ~8 giây.
3. **Chuyển nhanh sang SSH VPS chạy lệnh soi MongoDB (hoặc bấm Refresh trên MongoDB Compass cổng `27018`):**

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval "
  print('--- KHO ---');
  printjson(db.products.findOne({ name: 'Áo thun Boxy Cotton' }, { name: 1, 'stock.M': 1 }));
  print('--- DON HANG ---');
  printjson(db.orders.find({ customerEmail: 'test-ui-21@tmf.local' }, { orderNumber: 1, status: 1, emailSent: 1, emailSentAt: 1 }).toArray());
  print('--- CARTS / OUTBOXES ---');
  print('carts:', db.carts.countDocuments(), '| outboxes:', db.outboxes.countDocuments());
"
```

> **Điều cậu tận mắt thấy:**
> - **`products`:** `stock.M` **đã bị trừ xuống `17`** ngay từ những mili-giây đầu tiên.
> - **`orders`:** **đã xuất hiện đơn mới** của `test-ui-21@tmf.local` với `status: "processing"`, `emailSent: false`, `emailSentAt: null`.
> - **`carts`:** giỏ hàng **vẫn chưa bị xóa**, vì API đang mắc kẹt ở dòng `await sendOrderConfirmationEmail(order)`.
> - **`outboxes`:** **`0`** bản ghi (chưa hề dùng Outbox/Queue).
>
> **Điểm mấu chốt:** DB trên Cloud đã trừ kho và tạo đơn xong từ giây `~0.05s`, nhưng khách vẫn bị treo đúng 8 giây chỉ vì API tự ôm việc gửi email trước khi trả kết quả!

### Bước 5 — Quan sát sau khi hết 8 giây (khi API trả `HTTP 201`)

1. **Website:** Tự chuyển sang `/success`, hiện:
   - `Đặt hàng thành công`
   - `Mã đơn: #TMF-...` · `Trạng thái: Hoàn thành`
   - `Đã gửi email xác nhận tới test-ui-21@tmf.local`
2. **DevTools → Network:** Dòng `POST /api/orders` đổi từ `(pending)` sang Status **`201`**, cột **Time ≈ `8.1 s`**.
3. **MongoDB (chạy lại lệnh `mongosh` ở Bước 4 hoặc Refresh Compass):**
   - **`orders`:** Document đơn vừa tạo đổi sang `status: "completed"`, `emailSent: true`, và `emailSentAt` đã có timestamp.
   - **`carts`:** Document giỏ hàng vừa được xóa sạch.
4. **Log Backend trên SSH VPS:**
   ```bash
   pm2 logs tmf-api --lines 25 --nostream
   ```
   > Thấy khung `[Email Service] GUI EMAIL XAC NHAN DON HANG`. *(Lưu ý: trên Cloud đang chạy `NODE_ENV=production`, nên middleware `requestLogger.js` sẽ không in dòng `[API] POST /api/orders ...` như lúc chạy Dev ở Local.)*
5. **Admin Dashboard (`https://tmf.34-142-154-149.sslip.io/admin`):**
   - Bấm **`↻ Làm mới dữ liệu`**.
   - Tab **Đơn hàng:** thấy đơn `test-ui-21@tmf.local` trạng thái **`Hoàn thành`**; bấm **`Xem ▼`** thấy `Email xác nhận: Đã gửi`.
   - Tab **Hệ thống:** mục **Outbox Event Monitor** hiện **`Tổng: 0`** (`Chưa có bản ghi Outbox nào`), xác nhận đơn đang chạy đồng bộ chưa qua Queue.

### Bước 6 — Thử thêm 2 kịch bản thực tế ngay trên Cloud

#### Kịch bản A — Khách sốt ruột bấm `F5` giữa chừng (tái hiện lỗi đặt trùng đơn)

1. Thêm sản phẩm vào giỏ → vào `/checkout` → điền lại email `test-ui-21@tmf.local` → bấm **`Xác nhận đặt hàng ↗`**.
2. Mới chờ **~2 giây** (khi nút vẫn đang ghi `Đang xử lý đơn hàng...`), nhấn **`F5`** tải lại trang (hoặc đóng tab).
   - Nhờ đã bật **Preserve log**, trong DevTools → Network cậu sẽ thấy dòng request `orders` bị client cắt ngang (**`(canceled)`**).
3. Mở **`https://tmf.34-142-154-149.sslip.io/orders`**, nhập `test-ui-21@tmf.local` rồi bấm **`Tra cứu đơn`**.
4. **Hậu quả nhìn thấy ngay:** Đơn hàng **vẫn đã được tạo (`Hoàn thành`)** và **tồn kho đã bị trừ thêm 1**, dù trên màn hình khách không hề thấy thông báo đặt thành công → ngoài đời khách tưởng bị lỗi mạng nên bấm đặt lại, gây **trùng đơn** và trừ kho 2 lần.

#### Kịch bản B — Mở 2 thiết bị / 2 cửa sổ đặt hàng gần như cùng lúc

1. Mở 1 cửa sổ trình duyệt trên laptop + 1 **điện thoại bật 4G** (hoặc cửa sổ Ẩn danh `Ctrl + Shift + N`), cả hai cùng vào `https://tmf.34-142-154-149.sslip.io`.
2. Trên cả 2 nơi: thêm sản phẩm vào giỏ, điền sẵn form `/checkout`.
3. Bấm **`Xác nhận đặt hàng ↗`** gần như cùng lúc ở cả 2 thiết bị.
4. **Cậu sẽ thấy:** Cả 2 màn hình đều bị đứng ở nút `Đang xử lý đơn hàng...` ~8 giây.
   - *Lưu ý kỹ thuật cho chính xác:* Trong code hiện tại, độ trễ 8s được giả lập bằng `setTimeout` (`sleep()`) vốn chạy bất đồng bộ (non-blocking) trên Node.js Event Loop, nên 2–3 request bấm lên `POST /api/orders` sẽ cùng treo **song song ~8s** (mỗi khách vẫn bị giữ màn hình rất lâu). Còn con số **cộng dồn tuyến tính `1s → 10s`** ở Mục 2 là kịch bản mô phỏng **1 kênh SMTP/kho thật bị giới hạn kết nối đồng thời**, khiến người sau phải xếp hàng chờ người trước xong mới tới lượt (`8s → 16s → 24s...`).
   - *Lưu ý thực tế về Nginx trên Cloud:* Nginx mặc định chờ phản hồi từ Backend tối đa **60 giây**. Nếu cậu tăng `ORDER_PROCESS_DELAY_MS` lên quá `60000` (hoặc hàng đợi nghẽn quá 60s), Nginx sẽ cắt ngang kết nối và trả thẳng lỗi **`504 Gateway Timeout`** cho khách!

### Bước 7 — Khôi phục Cloud & Dọn dẹp dữ liệu test (BẮT BUỘC)

Chạy trên cửa sổ SSH của VPS `learntmf`:

```bash
cd /var/www/TMF_Official

# 1. Xoa don test va khoi phuc ton kho tren MongoDB Cloud
docker exec tmf-mongodb mongosh tmf --quiet --eval "print('Da xoa orders:', db.orders.deleteMany({ customerEmail: 'test-ui-21@tmf.local' }).deletedCount)"
npm run seed

# 2. Dua Cloud ve lai che do Async Infra (Redis Queue + Worker) binh thuong
sed -i 's/^ENABLE_ASYNC_INFRA=.*/ENABLE_ASYNC_INFRA=true/' .env
sed -i 's/^ORDER_PROCESS_DELAY_MS=.*/ORDER_PROCESS_DELAY_MS=250/' .env
sed -i '/^SIMULATE_EMAIL_ERROR=/d' .env
pm2 restart tmf-api
curl -s https://tmf.34-142-154-149.sslip.io/api/health
```

> Kiểm tra dòng JSON cuối in ra **`"mode":"async-infra"`** là Cloud đã quay về trạng thái hoạt động bình thường. *(Nếu có mở SSH tunnel `27018` trên PowerShell laptop thì nhấn `Ctrl + C` để đóng.)*

