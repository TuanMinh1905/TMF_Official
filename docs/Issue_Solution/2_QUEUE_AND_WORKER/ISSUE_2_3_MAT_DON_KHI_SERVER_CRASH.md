# ISSUE 2.3 — Mất đơn hàng khi Server crash giữa chừng (Không có Redis Queue)

| Thuộc tính | Giá trị |
|---|---|
| Chủ đề | Vấn đề 2 — Queue & Worker |
| Trạng thái | 🔴 Đã tái hiện lỗi thực tế — Chờ bước Fix & Retest |
| Tài liệu tham chiếu | [2_QUEUE_AND_WORKER.md](../../Issues_Target/Target/2_QUEUE_AND_WORKER.md) |
| Script tái hiện | [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js) |
| Lệnh chạy lại | `node packages/server/scripts/repro-issue2-no-queue.js --case=3` |

---

## 1. Mô tả lỗi

Khi không có Redis Queue lưu trữ job ở giữa:

- Nếu server gặp sự cố đột ngột (mất điện, OOM kill, lỗi code làm crash process, hoặc restart giữa chừng lúc deploy) đúng thời điểm đơn đang ở bước xử lý (`status: "processing"`):
  1. Kết nối HTTP của khách hàng bị cắt ngang (`ECONNRESET`).
  2. Khi server khởi động lại, **không có bất kỳ hàng đợi bền vững nào nhớ rằng đơn này đang làm dở**.
  3. Đơn hàng bị kẹt vĩnh viễn ở `status: "processing"` trong MongoDB và `0` email xác nhận được gửi.

```mermaid
sequenceDiagram
    participant C as "Khach hang"
    participant S as "API Server (Khong Queue)"
    participant DB as "MongoDB"

    C->>S: "POST /api/orders-crash"
    S->>DB: "Tao Order + luu status = processing"
    Note over S: "Dang kiem hang / dong goi (cho 1.5s)..."
    S--xS: "SIGKILL / Crash dot ngot!"
    S--xC: "Mat ket noi (fetch failed ECONNRESET)"
    Note over S,DB: "Server restart nhung KHONG CO Redis Queue giu job"
    DB-->>DB: "Order ket o status = processing VINH VIEN (0 email)"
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

Trong [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js), tiến trình con (`--crash-server`, chạy port `5098`) nhận đơn -> lưu `status = 'processing'` vào MongoDB -> phát tín hiệu `READY_TO_CRASH:<orderId>` để tiến trình cha bắn `SIGKILL` mô phỏng crash đột ngột đúng giữa lúc xử lý:

```javascript
app.post('/api/orders-crash', async (req, res, next) => {
  try {
    const { productId, productName, price } = req.body;
    const order = await Order.create({
      orderNumber: `DEMO-ISSUE2-CRASH-${Date.now()}`,
      items: [{ productId, name: productName, size: 'M', qty: 1, price }],
      customerName: 'Khach Crash Test',
      customerEmail: 'crash-test@tmf.local',
      customerPhone: '0900000003',
      totalAmount: price,
      status: 'pending',
    });

    order.status = 'processing';
    await order.save();

    // Báo cho parent process biết đơn đang ở trạng thái processing để gửi SIGKILL
    process.stdout.write(`READY_TO_CRASH:${order._id.toString()}\n`);

    // Giả lập đang kiểm hàng & đóng gói mất 1.5s
    await sleep(1500);

    order.status = 'completed';
    await order.save();
    res.status(201).json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});
```

---

### Step 3: Chạy lệnh tái hiện Lỗi 2.3

```powershell
node packages/server/scripts/repro-issue2-no-queue.js --case=3
```

Script thực hiện:
1. Spawn một Node.js child server riêng ở port `5098`.
2. Gửi `POST /api/orders-crash`.
3. Ngay khi server lưu `status = "processing"` vào MongoDB, bắn `crashChild.kill('SIGKILL')` để giết đột ngột tiến trình server.
4. Ghi nhận lỗi đứt kết nối phía client, chờ 2 giây giả lập server restart, rồi query lại MongoDB để kiểm tra số phận của đơn hàng.
5. Dọn sạch đơn hàng test khỏi MongoDB.

---

### Step 4: Raw Terminal Output thực tế

```text
========================================================================
  TÁI HIỆN LỖI THỰC TẾ — VẤN ĐỀ 2: KHÔNG CÓ QUEUE & WORKER (TMF)
  Chế độ chạy: CHỈ KỊCH BẢN 3 (--case=3)
  Tài liệu: docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md
========================================================================

[DB] Đã kết nối MongoDB thật: mongodb://localhost:27017/tmf
[DB] Sử dụng sản phẩm mẫu thật: "Ao thun Boxy Cotton" (249.000đ)

[API] Server mô phỏng trạng thái TRƯỚC Giai đoạn 2 đang chạy tại http://localhost:5099

------------------------------------------------------------------------
KỊCH BẢN 3: Server crash giữa chừng khi không có Queue (Mất đơn hàng)
------------------------------------------------------------------------
[Spawn] Child API Server đang chạy tại port 5098 (PID: 30416)
[Crash Server] Đơn 6b2502c7baae73f2edb3dc43 vừa chuyển sang "processing" trong MongoDB...
[Crash Simulation] 💥 Gửi SIGKILL giết đột ngột server (mô phỏng mất điện / crash)!
[Client] 💥 Request đặt hàng bị đứt giữa chừng: "fetch failed (ECONNRESET)"
[Recovery] Đợi 2 giây mô phỏng server đã khởi động lại (không có Redis Queue)...
[DB Check] Truy vấn lại đơn hàng 6b2502c7baae73f2edb3dc43 trong MongoDB sau restart:
           orderNumber = "DEMO-ISSUE2-CRASH-1797587655005" | status = "processing"
❌ KẾT LUẬN LỖI 3: Không có Redis Queue giữ job -> Khi restart, không ai biết đơn DEMO-ISSUE2-CRASH-1797587655005 đang xử lý dở. Đơn bị kẹt ở "processing" VĨNH VIỄN và 0 email được gửi!

------------------------------------------------------------------------
[Cleanup] Đã dọn dẹp 1 đơn hàng test (prefix DEMO-ISSUE2-) khỏi MongoDB.
[Cleanup] Đã đóng server và ngắt kết nối MongoDB. Hoàn tất!
========================================================================
```

**Phân tích kết quả:**
- `[Crash Server]`: Đơn `6b2502c7baae73f2edb3dc43` (`DEMO-ISSUE2-CRASH-1797587655005`) vừa ghi `status = "processing"` thì server chết ngay vì `SIGKILL`.
- `[Client]`: Phía trình duyệt/client nhận ngay lỗi mạng `fetch failed (ECONNRESET)`.
- `[DB Check]`: Sau khi đợi 2s giả lập server khởi động lại, đơn vẫn nằm im ở `status = "processing"` trong MongoDB, không ai biết để chạy tiếp.

---

## 3. Nguyên nhân gốc & Hậu quả

- **Nguyên nhân gốc:** Trạng thái công việc đang xử lý chỉ nằm trong RAM của tiến trình Node.js (Promise/call stack), không được lưu bền vững vào Redis Queue. Khi tiến trình chết, toàn bộ ngữ cảnh xử lý biến mất.
- **Hậu quả thực tế:** Mỗi lần server crash hoặc restart khi đang có khách đặt hàng, đơn bị "chết giữa chừng" (`processing` mãi mãi), không giao hàng và không gửi email, khiến shop mất đơn và thất thoát doanh thu.

---

## 4. Hướng Fix & Kiểm chứng sau khi Fix (Chờ thực hiện)

- **Giải pháp (theo `2_QUEUE_AND_WORKER.md`):**
  1. API đẩy job vào Redis Queue (`order-processing`) trước khi trả `HTTP 201`.
  2. Khi Worker bị crash (`SIGKILL`) lúc job đang ở trạng thái `active`, job **không bị mất** vì vẫn nằm trong Redis.
  3. Khi Worker khởi động lại (hoặc có cơ chế Outbox / stalled recovery của BullMQ), job chưa hoàn tất sẽ được tự động lấy ra xử lý lại đến khi `completed` và gửi email xác nhận.
- **Lưu ý mở rộng (trong sổ tay `3_VAN_DE_THUC_TE_THEO_KEYWORD.md`):** Khi đi sâu vào production, cần xử lý thêm các lỗi liên quan như `#05 W-01` (Worker idempotent), `#06 W-04` (Graceful shutdown worker), `#07 INF-01` (Redis persistence volume/AOF).

