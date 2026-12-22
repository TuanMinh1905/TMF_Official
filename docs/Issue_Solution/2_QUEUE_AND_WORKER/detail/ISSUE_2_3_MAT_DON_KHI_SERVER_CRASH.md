# ISSUE 2.3 — Mất đơn hàng khi Server crash giữa chừng (Không có Redis Queue)

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md)

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế trên Baseline V1 — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=3` |

---

## 1. Mô tả lỗi

Trên **Baseline V1** (`ENABLE_ASYNC_INFRA=false`), không có Redis Queue lưu trữ job ở giữa:

- Nếu server gặp sự cố đột ngột (mất điện, OOM kill, lỗi code làm crash process, hoặc restart giữa chừng lúc deploy) đúng thời điểm đơn vừa trừ kho và đang chờ gửi email (`status: "processing"`):
  1. Kết nối HTTP của khách hàng bị cắt ngang (`fetch failed (ECONNRESET)`).
  2. Khi server khởi động lại, **không có bất kỳ hàng đợi bền vững nào nhớ rằng đơn này đang làm dở**.
  3. Tồn kho đã bị trừ, đơn hàng bị kẹt vĩnh viễn ở `status: "processing"`, `emailSent: false`.

```mermaid
sequenceDiagram
    participant C as "Khach hang"
    participant S as "API Baseline V1 (Khong Queue)"
    participant DB as "MongoDB"

    C->>S: "POST /api/orders"
    S->>DB: "Tru ton kho (18 -> 17) + luu Order status = processing"
    Note over S: "Dang cho gui email (ORDER_PROCESS_DELAY_MS = 1500ms)..."
    S--xS: "SIGKILL / Crash dot ngot!"
    S--xC: "Mat ket noi (fetch failed ECONNRESET)"
    Note over S,DB: "Server restart nhung KHONG CO Redis Queue giu job"
    DB-->>DB: "Order ket o processing VINH VIEN (emailSent = false)"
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

Trong [repro-issue2-no-queue.js](../../../../packages/server/scripts/repro-issue2-no-queue.js), tiến trình con (`--crash-server`, chạy port `5098`) gắn **chính `orderRoutes` (`POST /api/orders`) thật của Baseline V1** với `ORDER_PROCESS_DELAY_MS=1500`. Khi watcher phát hiện đơn vừa được trừ kho và lưu `status: "processing"` trong MongoDB, tiến trình cha bắn `SIGKILL` giết đột ngột server:

```javascript
async function runCrashServer() {
  process.env.ENABLE_ASYNC_INFRA = 'false';
  process.env.ORDER_PROCESS_DELAY_MS = '1500';
  process.env.SIMULATE_EMAIL_ERROR = 'false';

  await mongoose.connect(config.mongoUri);

  const app = express();
  app.use(express.json());
  app.use('/api/orders', orderRoutes);
  app.use(errorHandler);
  ...
```

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.3

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=3
```

Script thực hiện:
1. Spawn một Node.js child server chạy `POST /api/orders` thật của Baseline V1 tại port `5098`.
2. Gửi 1 đơn hàng thật cho `"Áo thun Boxy Cotton"` (Size `M`, tồn kho ban đầu `18`).
3. Ngay khi đơn đã trừ kho và chuyển sang `processing` trong MongoDB, bắn `crashChild.kill('SIGKILL')`.
4. Ghi nhận lỗi đứt kết nối phía client, chờ 2 giây giả lập server restart, rồi query lại MongoDB kiểm tra cả `products` (tồn kho) lẫn `orders` (trạng thái & `emailSent`).
5. Xóa đơn test và khôi phục tồn kho Size `M = 18`.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ TRÊN BASELINE V1 — VẤN ĐỀ 2: QUEUE & WORKER
  Chế độ chạy: CHỈ KỊCH BẢN 3 (--case=3)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sản phẩm mẫu thật: "Áo thun Boxy Cotton" | Size M tồn kho ban đầu: 18 | Giá: 249.000đ

[API] Server Baseline V1 thật đang chạy tại http://localhost:5099 (ENABLE_ASYNC_INFRA=false)

------------------------------------------------------------------------
KỊCH BẢN 3: Server crash giữa chừng khi đang xử lý đơn (Mất đơn hàng)
------------------------------------------------------------------------
[Spawn] Child Server Baseline V1 đang chạy tại port 5098 (PID: 26104)
[Crash Server] Đơn 6b25f5bd6868b2d948aa1af4 đã trừ kho và chuyển sang "processing" (đang chờ gửi email)...
[Crash Simulation] Gửi SIGKILL giết đột ngột server (mô phỏng mất điện / crash)!
[Client] Request đặt hàng bị đứt giữa chừng: "fetch failed (ECONNRESET)"
[Recovery] Đợi 2 giây mô phỏng server đã khởi động lại (không có Redis Queue)...
[DB Kho] Tồn kho "Áo thun Boxy Cotton" (Size M): 18 -> 17 (ĐÃ BỊ TRỪ!)
[DB Đơn] #TMF-VUTAS6 | status: "processing" | emailSent: false
❌ KẾT LUẬN LỖI 2.3: Không có Redis Queue giữ job -> Sau restart, không ai biết đơn #TMF-VUTAS6 đang gửi email dở. Đơn kẹt ở "processing" VĨNH VIỄN và tồn kho bị trừ!

------------------------------------------------------------------------
[Cleanup] Đã xóa 1 đơn test (repro-v1-*) và khôi phục tồn kho "Áo thun Boxy Cotton" Size M = 18.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Phân tích kết quả:**
- `[Crash Server]`: Đơn `6b25f5bd6868b2d948aa1af4` (`#TMF-VUTAS6`) vừa trừ kho và ghi `status = "processing"` thì tiến trình bị giết ngay bởi `SIGKILL`.
- `[Client]`: Khách nhận lỗi mạng `fetch failed (ECONNRESET)`.
- `[DB Kho]` & `[DB Đơn]`: Sau khi đợi 2s giả lập server khởi động lại, tồn kho vẫn bị trừ (`18 -> 17`), đơn vẫn kẹt ở `status: "processing"`, `emailSent: false`.

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** Trạng thái công việc đang xử lý chỉ nằm trong RAM của tiến trình Node.js (Promise/call stack), không được lưu bền vững vào Redis Queue. Khi tiến trình chết, toàn bộ ngữ cảnh xử lý biến mất.
- **Hậu quả thực tế:** Mỗi lần server crash hoặc restart khi đang có khách đặt hàng, đơn bị "chết giữa chừng" (`processing` mãi mãi), kho đã trừ nhưng không giao hàng/không gửi email, khiến shop mất đơn và thất thoát doanh thu.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. API đẩy job vào Redis Queue (`order-processing`) trước khi trả `HTTP 201`.
  2. Khi Worker bị crash (`SIGKILL`) lúc job đang ở trạng thái `active`, job **không bị mất** vì vẫn nằm trong Redis.
  3. Khi Worker khởi động lại (hoặc có cơ chế Outbox / stalled recovery của BullMQ), job chưa hoàn tất sẽ được tự động lấy ra xử lý lại đến khi `completed` và gửi email xác nhận.
- **Lưu ý mở rộng (trong sổ tay `3_VAN_DE_THUC_TE_THEO_KEYWORD.md`):** Khi đi sâu vào production, cần xử lý thêm `#05 W-01` (Worker idempotent), `#06 W-04` (Graceful shutdown worker), `#07 INF-01` (Redis persistence volume/AOF).

---

## 5. Tự thực hành chạy tay từng bước (Step-by-step không dùng script)

> Phần này **tách biệt hoàn toàn** với phần tái hiện bằng script ở trên. Mọi lệnh dưới đây viết chuẩn cho **Windows PowerShell 5.1** để cậu tự tay "cúp điện" server đúng lúc đơn đang xử lý và tự kiểm chứng đơn kẹt `processing` sau khi bật lại.

### Chuẩn bị
Mở **2 cửa sổ PowerShell** đều đứng ở thư mục gốc `c:\Users\GP\Desktop\Learn` (có thể mở thêm **Terminal 3** nếu muốn bắn `Stop-Process -Force` thay cho bấm `Ctrl + C`):
- **Terminal 1:** chạy Backend Server thật.
- **Terminal 2:** gửi đơn hàng và kiểm tra lại sau khi crash.

### Bước 1 — Terminal 1: Bật Server Baseline V1 thật (chờ email 8 giây để kịp tay tắt nóng)

```powershell
$env:ENABLE_ASYNC_INFRA="false"
$env:ORDER_PROCESS_DELAY_MS="8000"
$env:SIMULATE_EMAIL_ERROR="false"
node packages/server/src/index.js
```

> Đợi tới khi thấy dòng `TMF Server chay tai port 5000`.

### Bước 2 — Terminal 2: Ghi nhận tồn kho trước và gửi `POST /api/orders`

```powershell
$prod = (Invoke-RestMethod "http://localhost:5000/api/products").data | Where-Object { $_.stock.M -ge 5 } | Select-Object -First 1
Write-Host "TRUOC KHI CRASH -> ID: $($prod._id) | Ten: $($prod.name) | Kho M: $($prod.stock.M)"

$orderBody = @{
  customerName = "Khach Bi Crash"
  customerEmail = "test-tay-23@tmf.local"
  customerPhone = "0900000023"
  shippingAddress = @{ city = "Da Nang"; ward = "Hai Chau"; address = "5 Bach Dang" }
  paymentMethod = "COD"
  items = @(@{ productId = $prod._id; name = $prod.name; size = "M"; qty = 1 })
} | ConvertTo-Json -Depth 4

# Lenh nay se treo cho 8 giay -> ngay sau khi Enter, chuyen sang Buoc 3 de tat server!
Invoke-RestMethod -Uri "http://localhost:5000/api/orders" -Method Post -ContentType "application/json; charset=utf-8" -Body $orderBody
```

### Bước 3 — Cúp điện server giữa chừng (sau khi Enter ở Bước 2 khoảng 1–2 giây)

Chọn **1 trong 2 cách**:
- **Cách A (Terminal 1):** Chuyển nhanh sang cửa sổ **Terminal 1** và nhấn `Ctrl + C`.
- **Cách B (Terminal 3 — mô phỏng `SIGKILL` thật không kịp chạy cleanup):**

```powershell
$serverPid = (Get-NetTCPConnection -LocalPort 5000 -State Listen).OwningProcess
Stop-Process -Id $serverPid -Force
Write-Host "Da giet dot ngot server PID=$serverPid"
```

> **Điều cậu sẽ tận mắt thấy ở Terminal 2:** Request đang quay lập tức văng lỗi đỏ (`The underlying connection was closed` / `Unable to read data from the transport connection`).

### Bước 4 — Terminal 1: Khởi động lại server (không có Redis Queue)

```powershell
$env:ORDER_PROCESS_DELAY_MS="250"
node packages/server/src/index.js
```

> Đợi 3–5 giây và quan sát **Terminal 1**: hoàn toàn **im lặng**, không có bất kỳ tiến trình hay log nào tự nhặt đơn cũ lên gửi email nốt.

### Bước 5 — Terminal 2: Kiểm tra lại Kho & Đơn hàng sau khi restart

```powershell
$afterProd = (Invoke-RestMethod "http://localhost:5000/api/products/$($prod._id)").data
Write-Host "SAU KHI RESTART -> Kho M: $($afterProd.stock.M)"

$orders = (Invoke-RestMethod "http://localhost:5000/api/orders?email=test-tay-23@tmf.local").data
$orders | Select-Object orderNumber, status, emailSent, totalAmount | Format-Table -AutoSize
```

> **Điều cậu sẽ tận mắt thấy:** Tồn kho `Kho M` **đã bị trừ đi 1**, đơn hàng vẫn nằm im ở **`status = processing`**, **`emailSent = False`** vĩnh viễn.

### Bước 6 — Dọn dẹp sau khi test xong

1. Ở **Terminal 1**, nhấn `Ctrl + C` để tắt server.
2. Ở **Terminal 2**, xóa đơn test và reset tồn kho:

```powershell
node -e "import('mongoose').then(async ({default: m}) => { await m.connect('mongodb://localhost:27017/tmf'); const d = await m.connection.db.collection('orders').deleteMany({ customerEmail: 'test-tay-23@tmf.local' }); console.log('Da xoa:', d.deletedCount); await m.disconnect(); })"
npm run seed
```

---

## 6. Tự thực hành chạy tay ở phía ngoài trên Cloud (Website + DevTools + MongoDB VPS)

> Phần này giúp cậu **tự tay bắn `SIGKILL` giết nóng Backend ngay trên Cloud thật** khi đang đặt hàng trên **`https://tmf.34-142-154-149.sslip.io`** (Google Cloud VM `learntmf`, Singapore `asia-southeast1-b`), tận mắt thấy **Nginx trả `502 Bad Gateway`**, **PM2 tự động hồi sinh server**, nhưng đơn hàng vẫn **kẹt `processing` vĩnh viễn** vì chưa có Redis Queue!
>
> *(Nếu muốn chạy ở Local thay vì Cloud: đổi URL về `http://localhost:3000`, tự bật `node packages/server/src/index.js` + `npm run dev:client`, giết server bằng `Stop-Process -Force` hoặc đóng cửa sổ Terminal 1, và xem DB ở `mongodb://localhost:27017/tmf`.)*
>
> *(Nhớ chạy **Bước 7** ở cuối để đưa Cloud về lại `async-infra` bình thường nhé!)*

### Chuẩn bị (3 nơi quan sát)

1. **Trình duyệt Website thật:** mở **`https://tmf.34-142-154-149.sslip.io`**.
2. **Cửa sổ SSH vào Google Cloud VM (`learntmf` — `34.142.154.149`):**
   - Vào **Google Cloud Console → Compute Engine → VM instances** → bấm nút **`SSH`** ở dòng `learntmf`.
   - Lên quyền root, chuyển `.env` sang **Baseline V1** (`ORDER_PROCESS_DELAY_MS=8000` để kịp tay bắn `kill -9`):

```bash
sudo -i
cd /var/www/TMF_Official
sed -i 's/^ENABLE_ASYNC_INFRA=.*/ENABLE_ASYNC_INFRA=false/' .env
sed -i 's/^ORDER_PROCESS_DELAY_MS=.*/ORDER_PROCESS_DELAY_MS=8000/' .env
sed -i '/^SIMULATE_EMAIL_ERROR=/d' .env
pm2 restart tmf-api
pm2 status
curl -s https://tmf.34-142-154-149.sslip.io/api/health
```

> Ghi nhớ con số ở cột **`↺` (restart count)** của `tmf-api` trong `pm2 status` và xác nhận JSON trả về **`"mode":"baseline-v1"`**.

3. **Soi MongoDB trên VPS (an toàn vì cổng `27017` chỉ mở nội bộ `127.0.0.1`):**
   - **Cách nhanh:** chạy `docker exec tmf-mongodb mongosh ...` ngay trên cửa sổ SSH ở Bước 6.
   - **Cách xem bằng chuột trên MongoDB Compass (tùy chọn):** mở SSH tunnel trên PowerShell laptop:
     ```powershell
     gcloud compute ssh learntmf --zone=asia-southeast1-b -- -L 27018:127.0.0.1:27017
     ```
     Rồi kết nối MongoDB Compass vào `mongodb://localhost:27018/tmf`.

---

### Bước 1 — Mở sẵn công cụ quan sát phía ngoài

- **Trên trình duyệt Website (`https://tmf.34-142-154-149.sslip.io`):** nhấn `F12` → chọn tab **Network** → chọn bộ lọc **Fetch/XHR** → tích ô **Preserve log**.
- *(Tùy chọn)* Mở thêm 1 tab trình duyệt vào **`https://tmf.34-142-154-149.sslip.io/admin`**.

### Bước 2 — Kiểm tra tồn kho ban đầu & thêm vào giỏ trên Website Cloud

1. Vào `https://tmf.34-142-154-149.sslip.io/catalog`, bấm chọn 1 sản phẩm (ví dụ: **Áo thun Boxy Cotton**).
2. Chọn **Size `M`** → ghi nhớ tồn kho hiển thị (ví dụ: `Size M: Còn 18 sản phẩm`).
3. Bấm **`Thêm vào giỏ hàng →`**.

### Bước 3 — Vào trang Checkout, điền thông tin & bấm Đặt hàng

1. Mở Giỏ hàng (`/cart` hoặc Cart Drawer) rồi chuyển sang `https://tmf.34-142-154-149.sslip.io/checkout`.
2. Điền thông tin test:
   - **Họ và tên:** `Khach Bi Crash UI`
   - **Email:** `test-ui-23@tmf.local`
   - **Số điện thoại:** `0900000023`
   - **Tỉnh / Thành phố:** `Da Nang`
   - **Phường / Xã:** `Hai Chau`
   - **Số nhà, tên đường:** `5 Bach Dang`
   - **Thanh toán:** chọn `Thanh toán khi nhận hàng (COD)`
3. Bấm nút **Clear (⊘)** trong DevTools Network cho sạch log, sau đó bấm **`Xác nhận đặt hàng ↗`**.
4. Xác nhận nút đổi thành **`Đang xử lý đơn hàng...`** và DevTools Network hiện `POST /api/orders` đang treo ở **`(pending)`**.

### Bước 4 — Giết nóng tiến trình Backend trên Cloud bằng `SIGKILL` (sau 1–2 giây)

Chuyển nhanh sang cửa sổ SSH của VPS và chạy ngay:

```bash
PID=$(pm2 pid tmf-api)
echo "Dang giet dot ngot tmf-api PID=$PID (SIGKILL)"
kill -9 "$PID"
```

> **Cảnh báo kỹ thuật quan trọng:** Ở bài test 8 giây này, **KHÔNG dùng `pm2 stop tmf-api` hay `pm2 restart tmf-api`** vì PM2 sẽ gửi tín hiệu `SIGINT` kích hoạt `setupGracefulShutdown` trong [shutdown.js](../../../../packages/server/src/config/shutdown.js), làm server **đợi tối đa 10 giây** cho request hoàn tất nốt (`8s < 10s`). Phải dùng **`kill -9`** (`SIGKILL`) mới mô phỏng đúng tình huống **crash đột ngột / OOM Kill** trên server thật!

### Bước 5 — Tận mắt thấy lỗi trên Website Cloud, DevTools & PM2 tự hồi sinh

1. **Trên Website (`/checkout`):**
   - Hiện khung báo lỗi màu đỏ kèm Toast thông báo: **`Không thể kết nối máy chủ để tạo đơn hàng`** (do Nginx bị đứt kết nối từ upstream port `5000` nên trả trang HTML `502 Bad Gateway`, khiến `res.json()` rơi vào nhánh `catch`).
   - Trang vẫn đứng ở `/checkout`, không chuyển sang `/success`, giỏ hàng vẫn còn nguyên sản phẩm.
2. **Trên DevTools → Network:**
   - Dòng `orders` (`POST /api/orders`) báo **màu đỏ** với Status **`502`** (*Bad Gateway* từ Nginx).
3. **Trên SSH VPS (điểm rất hay chỉ thấy rõ khi chạy Production bằng PM2):**
   ```bash
   pm2 status
   ```
   > Cậu sẽ thấy **PM2 đã tự động khởi động lại `tmf-api` trong tích tắc** (cột **`↺`** tăng thêm `+1`, PID mới hoàn toàn, website vẫn vào lại bình thường!).

### Bước 6 — Đợi 10 giây sau khi PM2 đã tự restart, soi PM2 Log + MongoDB + `/orders` + `/admin`

1. **Xem log Backend trên SSH VPS:**
   ```bash
   pm2 logs tmf-api --lines 25 --nostream
   ```
   > Thấy server mới đã in `TMF Server chay tai port 5000` và `[Mode] Baseline V1...`, nhưng **hoàn toàn im lặng** — không hề có khung `[Email Service] GUI EMAIL XAC NHAN DON HANG` nào được tự gửi bù cho đơn vừa bị cắt ngang!

2. **Soi trực tiếp MongoDB trên VPS (hoặc bấm Refresh trên MongoDB Compass cổng `27018`):**

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval "
  print('--- KHO ---');
  printjson(db.products.findOne({ name: 'Áo thun Boxy Cotton' }, { name: 1, 'stock.M': 1 }));
  print('--- DON HANG ---');
  printjson(db.orders.find({ customerEmail: 'test-ui-23@tmf.local' }, { orderNumber: 1, status: 1, emailSent: 1, emailSentAt: 1 }).toArray());
  print('--- CARTS / OUTBOXES ---');
  print('carts:', db.carts.countDocuments(), '| outboxes:', db.outboxes.countDocuments());
"
```

> **Điều cậu tận mắt thấy:**
> - **`products`:** `stock.M` **vẫn bị trừ còn `17`** (không tự hoàn kho).
> - **`orders`:** đơn hàng của `test-ui-23@tmf.local` **kẹt vĩnh viễn** ở `status: "processing"`, `emailSent: false`, `emailSentAt: null`.
> - **`carts`:** giỏ hàng vẫn chưa bị xóa.
> - **`outboxes`:** **`0`** bản ghi (không có Outbox/Redis Queue lưu công việc dang dở).

3. **Đối chiếu trên giao diện Website Cloud:**
   - Mở **`https://tmf.34-142-154-149.sslip.io/orders`** → nhập `test-ui-23@tmf.local` → bấm **`Tra cứu đơn`**: đơn nằm mãi ở trạng thái **`Đang xử lý`**.
   - Mở **`https://tmf.34-142-154-149.sslip.io/admin`** → bấm **`↻ Làm mới dữ liệu`**:
     - Tab **Đơn hàng:** thấy đơn `test-ui-23@tmf.local` kẹt mãi ở **`Đang xử lý`**; bấm **`Xem ▼`** thấy `Email xác nhận: Chưa gửi`.
     - Tab **Hệ thống:** mục **Outbox Event Monitor** hiện **`Tổng: 0`**, chứng minh không có Queue/Outbox để hồi phục job sau khi server sống lại.

> **Bài học thực tế rút ra trên Cloud:** Kể cả khi Production đã có **PM2 tự động restart server sau crash**, nhưng nếu **không có Redis Queue + Worker**, mọi đơn hàng đang xử lý dở ngay lúc crash vẫn chết giữa chừng vĩnh viễn!

### Bước 7 — Khôi phục Cloud & Dọn dẹp dữ liệu test (BẮT BUỘC)

Chạy trên cửa sổ SSH của VPS `learntmf`:

```bash
cd /var/www/TMF_Official

# 1. Xoa don test va khoi phuc ton kho tren MongoDB Cloud
docker exec tmf-mongodb mongosh tmf --quiet --eval "print('Da xoa orders:', db.orders.deleteMany({ customerEmail: 'test-ui-23@tmf.local' }).deletedCount)"
npm run seed

# 2. Dua Cloud ve lai che do Async Infra (Redis Queue + Worker) binh thuong
sed -i 's/^ENABLE_ASYNC_INFRA=.*/ENABLE_ASYNC_INFRA=true/' .env
sed -i 's/^ORDER_PROCESS_DELAY_MS=.*/ORDER_PROCESS_DELAY_MS=250/' .env
sed -i '/^SIMULATE_EMAIL_ERROR=/d' .env
pm2 restart tmf-api
curl -s https://tmf.34-142-154-149.sslip.io/api/health
```

> Kiểm tra dòng JSON cuối in ra **`"mode":"async-infra"`** là Cloud đã quay về trạng thái hoạt động bình thường. *(Nếu có mở SSH tunnel `27018` trên PowerShell laptop thì nhấn `Ctrl + C` để đóng.)*
