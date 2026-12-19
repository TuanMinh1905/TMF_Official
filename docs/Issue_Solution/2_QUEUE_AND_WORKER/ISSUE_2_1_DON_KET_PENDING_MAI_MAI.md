# ISSUE 2.1 — Đơn hàng kẹt trạng thái `pending` mãi mãi khi không có Queue & Worker

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=1` |

---

## 1. Mô tả lỗi

Ở trạng thái **trước Giai đoạn 2** (chưa có Redis Queue & BullMQ Worker):

- Khách bấm đặt hàng -> API tạo bản ghi `Order` trong MongoDB với `status: "pending"` rồi trả `HTTP 201` ngay.
- **Không có bất kỳ Worker hay Queue nào phía sau** để tiếp nhận đơn hàng, kiểm hàng/đóng gói, chuyển trạng thái sang `processing` -> `completed` và gửi email xác nhận cho khách.
- Kết quả là đơn hàng nằm kẹt ở `status: "pending"` **vĩnh viễn**, `0` email xác nhận được gửi đi.

```mermaid
flowchart LR
    C["Khach hang (Client)"] -->|"POST /api/orders-no-worker"| API["API Server Express"]
    API -->|"Order.create (status: pending)"| DB["MongoDB (orders)"]
    API -->|"HTTP 201 OK"| C
    DB -.->|"Khong co Queue / Worker"| X["Ket o pending mai mai (0 email)"]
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

> Xác nhận MongoDB đang lắng nghe ở `127.0.0.1:27017` và collection `products` có sẵn 8 sản phẩm thật.

---

### Step 2: Đoạn code gây lỗi trong kịch bản tái hiện

Trong [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js), endpoint `POST /api/orders-no-worker` mô phỏng đúng đoạn code "TRƯỚC Giai đoạn 2" được nêu trong `docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md`:

```javascript
// Endpoint 1: Code "TRƯỚC Giai đoạn 2" — Tạo Order pending rồi trả 201, không có Queue/Worker
app.post('/api/orders-no-worker', async (req, res, next) => {
  try {
    const { customerName, customerEmail } = req.body;
    const order = await Order.create({
      orderNumber: `DEMO-ISSUE2-PENDING-${Date.now()}`,
      items: [{
        productId: sampleProduct._id,
        name: sampleProduct.name,
        size: 'M',
        qty: 1,
        price: sampleProduct.price,
      }],
      customerName: customerName || 'Khach Hang 1',
      customerEmail: customerEmail || 'khach1@tmf.local',
      customerPhone: '0900000001',
      totalAmount: sampleProduct.price,
      status: 'pending',
    });

    // Không đẩy queue, không có worker xử lý tiếp
    res.status(201).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});
```

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.1

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=1
```

Script thực hiện tuần tự:
1. Kết nối MongoDB thật (`mongodb://localhost:27017/tmf`), lấy sản phẩm mẫu `"Ao thun Boxy Cotton"`.
2. Gửi `POST /api/orders-no-worker` để tạo 1 đơn hàng thật.
3. Chờ lần lượt sau `1000ms`, `2000ms`, `3000ms` và gọi `GET /api/orders/:id` kiểm tra lại trạng thái đơn trong MongoDB + số lượng email đã gửi.
4. Dọn sạch đơn hàng test `DEMO-ISSUE2-*` khỏi MongoDB.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ — VẤN ĐỀ 2: KHÔNG CÓ QUEUE & WORKER (TMF)
  Chế độ chạy: CHỈ KỊCH BẢN 1 (--case=1)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sử dụng sản phẩm mẫu thật: "Ao thun Boxy Cotton" (249.000đ)

[API] Server mô phỏng trạng thái TRƯỚC Giai đoạn 2 đang chạy tại http://localhost:5099

------------------------------------------------------------------------
KỊCH BẢN 1: Không có Queue & Worker (Đơn kẹt "pending" mãi mãi)
------------------------------------------------------------------------
[+92ms] POST /api/orders-no-worker -> HTTP 201
          OrderNumber: DEMO-ISSUE2-PENDING-1797587619806 | status ban đầu: "pending"
[+1000ms] GET /api/orders/6b2502a389823743628a189d -> status: "pending" | emailSent: 0
[+2000ms] GET /api/orders/6b2502a389823743628a189d -> status: "pending" | emailSent: 0
[+3000ms] GET /api/orders/6b2502a389823743628a189d -> status: "pending" | emailSent: 0
❌ KẾT LUẬN LỖI 1: Sau 3 giây, đơn DEMO-ISSUE2-PENDING-1797587619806 vẫn kẹt ở "pending" mãi mãi, không bao giờ chuyển "completed" và có 0 email được gửi!

------------------------------------------------------------------------
[Cleanup] Đã dọn dẹp 1 đơn hàng test (prefix DEMO-ISSUE2-) khỏi MongoDB.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Phân tích kết quả:**
- `[+92ms]`: API trả về `HTTP 201` rất nhanh, nhưng chỉ dừng ở bước ghi MongoDB `status: "pending"`.
- `[+1000ms]`, `[+2000ms]`, `[+3000ms]`: Không có worker lấy đơn ra xử lý nên trạng thái vẫn là `"pending"` và `emailSent: 0`.

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** Luồng API tạo đơn chỉ dừng lại ở `Order.create({ status: 'pending' })` và không phát sự kiện/job sang hệ thống xử lý bất đồng bộ (Queue + Worker).
- **Hậu quả thực tế:** Khách thấy màn hình báo "Đặt hàng thành công" nhưng đơn không bao giờ được xác nhận/đóng gói, không có email gửi cho khách, và nhân viên kho không nhận được phiếu xử lý.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. API (`orderController.js`) tạo `Order` (`pending`) -> ghi `Outbox` -> đẩy job vào Redis Queue `order-processing` (`orderQueue.add('process-order', { orderId })`) -> trả `HTTP 201` ngay.
  2. `orderWorker.js` lắng nghe `order-processing`, tự động chuyển đơn `pending -> processing -> completed`, sau đó đẩy job sang `email-notification`.
  3. `emailWorker.js` lắng nghe `email-notification` và gửi email xác nhận cho khách.
- **Điều kiện chạy test đối chứng:** Bật Docker Desktop + Redis (`docker-compose up -d`) để kiểm chứng sau khoảng ~1–2 giây đơn tự động chuyển `pending -> processing -> completed` và log gửi email xuất hiện.

