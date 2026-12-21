# ISSUE 2.2 — Lỗi dịch vụ Email/SMTP kéo sập luôn luồng Đặt hàng chính (`HTTP 500`)

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../ISSUE_2_2_LOI_EMAIL_LAM_SAP_DAT_HANG.md)

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế trên Baseline V1 — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=2` |

---

## 1. Mô tả lỗi

Trên **Baseline V1** (`ENABLE_ASYNC_INFRA=false`), bước gửi email xác nhận được gọi **trực tiếp (`await`) ngay bên trong `POST /api/orders`** sau khi đã trừ tồn kho và tạo đơn hàng:

- Nếu dịch vụ gửi email bên thứ ba (SMTP/SendGrid/SES) gặp lỗi mạng tạm thời (`503 Service Unavailable` / timeout):
  1. Khách nhận màn hình lỗi **`HTTP 500`** dù đơn hàng thực chất đã được tạo!
  2. Tồn kho trong MongoDB **đã bị trừ mất 1 sản phẩm**.
  3. Đơn hàng bị bỏ dở ở `status: "processing"`, `emailSent: false` và **không có cơ chế retry tự động**.

```mermaid
flowchart LR
    C["Khach hang"] -->|"POST /api/orders"| API["createOrder (Baseline V1)"]
    API -->|"1. Tru ton kho (18 -> 17)"| DB1["MongoDB (products)"]
    API -->|"2. Tao Order (processing)"| DB2["MongoDB (orders)"]
    API -->|"3. await sendOrderConfirmationEmail()"| SMTP["SMTP Email (LOI 503)"]
    SMTP -->|"throw Error"| API
    API -->|"HTTP 500"| C
    DB2 -.->|"Ket o processing, emailSent=false"| X["Kho da tru nhung khach tuong dat that bai!"]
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

### Step 2: Đoạn code gây lỗi trong Baseline V1

Trong [orderController.js](../../../../packages/server/src/controllers/orderController.js) và [emailService.js](../../../../packages/server/src/services/emailService.js), việc gọi email đồng bộ không tách khỏi giao dịch đặt hàng chính:

```javascript
// orderController.js — Da tru kho & luu Order truoc do
order.status = 'processing';
await order.save();

const mailRes = await sendOrderConfirmationEmail(order); // ← Neu nem loi, toan bo API tra HTTP 500!
order.status = 'completed';
order.emailSent = mailRes.sent;
order.emailSentAt = mailRes.sentAt;
await order.save();
```

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.2

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=2
```

Script thực hiện:
1. Bật `SIMULATE_EMAIL_ERROR=true` để mô phỏng SMTP Server bị timeout/lỗi `503`.
2. Gửi `POST /api/orders` thật tới server Baseline V1 (`port 5099`).
3. Ghi nhận HTTP status phía client, đối chiếu lại tồn kho `products` và trạng thái `orders` trong MongoDB.
4. Xóa đơn test và khôi phục tồn kho Size `M = 18`.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ TRÊN BASELINE V1 — VẤN ĐỀ 2: QUEUE & WORKER
  Chế độ chạy: CHỈ KỊCH BẢN 2 (--case=2)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sản phẩm mẫu thật: "Áo thun Boxy Cotton" | Size M tồn kho ban đầu: 18 | Giá: 249.000đ

[API] Server Baseline V1 thật đang chạy tại http://localhost:5099 (ENABLE_ASYNC_INFRA=false)

------------------------------------------------------------------------
KỊCH BẢN 2: Lỗi dịch vụ Email/SMTP kéo sập luôn luồng Đặt hàng (HTTP 500)
------------------------------------------------------------------------
Error: SMTP connection timeout (503 Service Unavailable)
    at sendOrderConfirmationEmail (file:///C:/Users/GP/Desktop/Learn/packages/server/src/services/emailService.js:21:11)
    at async createOrder (file:///C:/Users/GP/Desktop/Learn/packages/server/src/controllers/orderController.js:172:23)
[Client] POST /api/orders -> HTTP 500 | message: "SMTP connection timeout (503 Service Unavailable)"
[DB Kho] Tồn kho "Áo thun Boxy Cotton" (Size M): 18 -> 17 (ĐÃ BỊ TRỪ!)
[DB Đơn] #TMF-R42U6P | status: "processing" | emailSent: false
❌ KẾT LUẬN LỖI 2.2: Chỉ vì dịch vụ phụ (SMTP Email) lỗi tạm thời mà khách bị báo lỗi 500, trong khi tồn kho đã bị trừ và đơn bị kẹt nửa chừng ở "processing"!

------------------------------------------------------------------------
[Cleanup] Đã xóa 1 đơn test (repro-v1-*) và khôi phục tồn kho "Áo thun Boxy Cotton" Size M = 18.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Phân tích kết quả:**
- `[Client]`: Khách nhận `HTTP 500` với thông báo `"SMTP connection timeout (503 Service Unavailable)"`.
- `[DB Kho]`: Tồn kho `"Áo thun Boxy Cotton"` (Size `M`) **đã giảm từ `18` xuống `17`**.
- `[DB Đơn]`: Đơn `#TMF-R42U6P` bị kẹt nửa chừng ở `status: "processing"`, `emailSent: false`.

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** Gắn chặt (**tight coupling**) tác vụ phụ (gửi email xác nhận qua mạng ngoài) vào luồng nghiệp vụ chính (đặt hàng). Không có Queue độc lập nên khi dịch vụ phụ lỗi, toàn bộ API đặt hàng đổ vỡ theo và không có retry tự động.
- **Hậu quả thực tế:** Khách tưởng đặt thất bại nên bấm đặt lại (gây trùng đơn + trừ thêm tồn kho), doanh thu/tồn kho sai lệch, đơn hàng bị treo ở `processing` chờ xử lý tay.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. Tách riêng 2 queue độc lập: `order-processing` (`orderWorker.js`) và `email-notification` (`emailWorker.js`).
  2. API chỉ ghi đơn + trừ kho + đẩy job `order-processing` rồi trả `HTTP 201`.
  3. Nếu Email Worker / SMTP chết: **đơn hàng vẫn `completed` bình thường**, không ảnh hưởng khách hàng; job email tự động retry tối đa 3 lần (exponential backoff), hết lượt sẽ nằm trong danh sách `failed` để xử lý lại sau.

---

## 5. Tự thực hành chạy tay từng bước (Step-by-step không dùng script)

> Phần này **tách biệt hoàn toàn** với phần tái hiện bằng script ở trên. Mọi lệnh dưới đây viết chuẩn cho **Windows PowerShell 5.1** để cậu tự kích hoạt lỗi SMTP, tự thấy `HTTP 500` và tự soi MongoDB thấy kho đã trừ + đơn kẹt `processing`.

### Chuẩn bị
Mở **2 cửa sổ PowerShell** đều đứng ở thư mục gốc `c:\Users\GP\Desktop\Learn`:
- **Terminal 1:** chạy Backend Server thật (cố tình bật lỗi SMTP).
- **Terminal 2:** gõ từng lệnh gọi API và soi kết quả.

### Bước 1 — Terminal 1: Bật Server Baseline V1 thật với lỗi SMTP giả lập

```powershell
$env:ENABLE_ASYNC_INFRA="false"
$env:ORDER_PROCESS_DELAY_MS="500"
$env:SIMULATE_EMAIL_ERROR="true"
node packages/server/src/index.js
```

> Đợi tới khi thấy dòng `TMF Server chay tai port 5000`.

### Bước 2 — Terminal 2: Kiểm tra tồn kho Size `M` TRƯỚC khi đặt hàng

```powershell
$prod = (Invoke-RestMethod "http://localhost:5000/api/products").data | Where-Object { $_.stock.M -ge 5 } | Select-Object -First 1
Write-Host "TRUOC KHI DAT -> ID: $($prod._id) | Ten: $($prod.name) | Kho M: $($prod.stock.M)"
```

### Bước 3 — Terminal 2: Gửi đơn hàng thật và bắt lỗi `HTTP 500`

```powershell
$orderBody = @{
  customerName = "Khach Gap Loi SMTP"
  customerEmail = "test-tay-22@tmf.local"
  customerPhone = "0900000022"
  shippingAddress = @{ city = "Ha Noi"; ward = "Trang Tien"; address = "10 Pho Hue" }
  paymentMethod = "COD"
  items = @(@{ productId = $prod._id; name = $prod.name; size = "M"; qty = 1 })
} | ConvertTo-Json -Depth 4

try {
  Invoke-RestMethod -Uri "http://localhost:5000/api/orders" -Method Post -ContentType "application/json; charset=utf-8" -Body $orderBody
} catch {
  $statusCode = [int]$_.Exception.Response.StatusCode
  $errBody = $_.ErrorDetails.Message
  Write-Host "HTTP STATUS: $statusCode"
  Write-Host "SERVER TRA VE: $errBody"
}
```

> **Điều cậu sẽ tận mắt thấy:**
> - **Terminal 2:** `HTTP STATUS: 500` và `SERVER TRA VE: {"success":false,"message":"SMTP connection timeout (503 Service Unavailable)"}`.
> - **Terminal 1:** In stack trace đỏ `Error: SMTP connection timeout (503 Service Unavailable)` tại `emailService.js` → `orderController.js`.

### Bước 4 — Terminal 2: Tự kiểm tra lại Kho & Đơn hàng trong MongoDB

```powershell
$afterProd = (Invoke-RestMethod "http://localhost:5000/api/products/$($prod._id)").data
Write-Host "SAU KHI LOI 500 -> Kho M: $($afterProd.stock.M)"

$orders = (Invoke-RestMethod "http://localhost:5000/api/orders?email=test-tay-22@tmf.local").data
$orders | Select-Object orderNumber, status, emailSent, totalAmount | Format-Table -AutoSize
```

> **Điều cậu sẽ tận mắt thấy:** Dù khách nhận báo lỗi **`HTTP 500`**, tồn kho `Kho M` **vẫn bị giảm đi 1** và đơn hàng **đã nằm trong DB với `status = processing`, `emailSent = False`**.

### Bước 5 — Dọn dẹp sau khi test xong

1. Ở **Terminal 1**, nhấn `Ctrl + C` để tắt server và gỡ biến lỗi SMTP:

```powershell
Remove-Item Env:SIMULATE_EMAIL_ERROR -ErrorAction SilentlyContinue
```

2. Ở **Terminal 2**, xóa đơn test và reset tồn kho:

```powershell
node -e "import('mongoose').then(async ({default: m}) => { await m.connect('mongodb://localhost:27017/tmf'); const d = await m.connection.db.collection('orders').deleteMany({ customerEmail: 'test-tay-22@tmf.local' }); console.log('Da xoa:', d.deletedCount); await m.disconnect(); })"
npm run seed
```

