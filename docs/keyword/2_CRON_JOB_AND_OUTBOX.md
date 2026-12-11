# Cron Job & Outbox — Giải thích chi tiết

> [!CAUTION]
> **🚨 3 VẤN ĐỀ CẦN GIẢI QUYẾT (Trước Giai đoạn 3)**
>
> 1. **Redis sập = Đơn kẹt `pending` mãi mãi:** Thu ngân đã lưu `Order` vào MongoDB nhưng `orderQueue.add()` lỗi → không có ai đẩy lại job khi Redis sống lại.
> 2. **Giỏ hàng bỏ quên không ai nhắc:** Khách cho hàng vào giỏ rồi thoát ra → không có quy trình tự động phát hiện giỏ > 30 phút chưa thanh toán.
> 3. **Không có báo cáo định kỳ:** Không có cơ chế tự động chốt đơn, tính doanh thu và top sản phẩm bán chạy.

---

> [!TIP]
> **✅ GIẢI PHÁP (Giai đoạn 3: Cron Job & Outbox)**
>
> Dùng **Outbox Pattern + Outbox Processor (30s)** làm sổ dự phòng tự cứu đơn khi Redis bật lại, kết hợp **Abandoned Cart Cron (60s)** và **Daily Report Cron (2 phút) → Report Queue → Report Worker**.

---

## Ví dụ thực tế: Shop bán hàng thời trang (tiếp nối Giai đoạn 2)

Ở Giai đoạn 2, **shop thời trang TMF** đã có Thu ngân (`API Server`), Bảng dán phiếu (`Redis Queue`), Nhân viên kho (`Order Worker`) và Nhân viên CSKH (`Email Worker`).

Nhưng vận hành thực tế một thời gian, shop lại gặp **3 vấn đề mới**:

### ❌ 3 Vấn đề khi KHÔNG có Cron Job & Outbox (trước Giai đoạn 3)

> [!CAUTION]
> **Chuyện gì xảy ra nếu thiếu Giai đoạn 3?**
>
> 1. **Tình huống:** Khách đặt mua → Thu ngân ghi đơn → Bảng dán phiếu (`Redis`) bị **RỚT / MẤT ĐIỆN**!
>    → **Hậu quả:** Thu ngân không dán phiếu được → **Đơn hàng nằm im `"pending"` MÃI MÃI**, dù Redis bật lại cũng không ai biết để xử lý.
>
> 2. **Tình huống:** Khách vào shop nhặt 3 cái áo vào giỏ → Có việc bận bỏ đi luôn.
>    → **Hậu quả:** **Không có ai đi kiểm tra giỏ hàng bỏ quên** để ghi nhận và nhắn nhắc khách quay lại mua.
>
> 3. **Tình huống:** Hết ngày (hoặc sau 2 phút demo) → Chủ shop hỏi: *"Hôm nay bán được bao nhiêu đơn, áo nào bán chạy nhất?"*
>    → **Hậu quả:** **Không có ai tự động chốt sổ** và tổng hợp báo cáo doanh thu.

Đây chính là đoạn code **ở cuối Giai đoạn 2** trong `orderController.js`:

```javascript
// orderController.js — TRƯỚC Giai đoạn 3
export async function createOrder(req, res, next) {
  // Thu ngân nhận đơn
  const order = await Order.create({ ... });

  // Ghi vào Outbox (lúc Giai đoạn 2 mới tạo model sẵn, chưa có ai quét!)
  await Outbox.create({ eventType: 'ORDER_CREATED', payload: { orderId: order._id } });

  try {
    // Dán phiếu lên bảng Redis
    await orderQueue.add('process-order', { orderId: order._id.toString() });
  } catch (queueErr) {
    // Nếu Redis lỗi → chỉ in cảnh báo rồi... BỎ QUA!
    console.warn(`[API] Khong the day job vao queue: ${queueErr.message}`);
    // ❌ Order vẫn pending mãi mãi, không có ai quét Outbox để đẩy lại job
  }

  res.status(201).json({ success: true, data: order });
}
```

---

### ✅ Giải pháp khi CÓ Cron Job & Outbox (sau Giai đoạn 3)

Shop tuyển thêm **3 quy trình tự động** chạy theo đồng hồ hẹn giờ (**Cron Job**) kết hợp với **Cuốn Sổ Dự Phòng (Outbox)**:

```
Luồng 1 (Cứu đơn khi bảng phiếu lỗi):
  Thu ngân nhận đơn → Ghi vào SỔ DỰ PHÒNG (Outbox: pending) + Thử dán phiếu lên Redis
                                ↓ (Nếu Redis sập → phiếu chưa dán được)
  Quản lý soi SỔ DỰ PHÒNG mỗi 30 giây (Outbox Processor)
                                ↓ (Khi Redis sống lại)
  Thấy dòng còn "pending" → Dán lại phiếu lên bảng Redis → Đánh dấu "sent" ✅

Luồng 2 (Nhắc giỏ hàng bỏ quên):
  Nhân viên kiểm giỏ mỗi 60 giây (Abandoned Cart Cron)
        → Thấy giỏ > 30 phút chưa thanh toán
        → Ghi vào SỔ DỰ PHÒNG (CART_ABANDONED) → Outbox Processor xử lý nhắc khách ✅

Luồng 3 (Báo cáo doanh thu định kỳ):
  Đồng hồ hẹn giờ mỗi 2 phút (Daily Report Cron)
        → Dán phiếu "làm báo cáo" lên bảng reportQueue
        → Kế toán (Report Worker) tổng hợp đơn, doanh thu, top 5 sản phẩm ✅
```

> [!TIP]
> **Lợi ích:** Dù Redis có sập giữa chừng, không một đơn hàng nào bị bỏ sót. Mọi tác vụ định kỳ (quét giỏ bỏ quên, chốt báo cáo) tự động chạy ngầm đúng nhịp mà không cần con người bấm tay.

Bây giờ ánh xạ sang code:

| Shop thời trang (TMF) | Hệ thống TMF | Cụ thể là gì |
|---|---|---|
| Cuốn sổ ghi dự phòng sự kiện | **Outbox Collection** | `models/Outbox.js` — lưu `pending` / `sent` / `failed` |
| Quản lý soi sổ mỗi 30 giây | **Outbox Processor** | `crons/outboxProcessor.js` — quét `pending`, đẩy lại job |
| Nhân viên kiểm giỏ bỏ quên mỗi 60 giây | **Abandoned Cart Cron** | `crons/abandonedCartCron.js` — tìm giỏ > 30 phút, ghi Outbox |
| Đồng hồ hẹn giờ báo cáo mỗi 2 phút | **Daily Report Cron** | `crons/dailyReportCron.js` — trigger đẩy job báo cáo |
| Bảng dán phiếu báo cáo | **Report Queue** | `queues/reportQueue.js` — BullMQ queue `"daily-report"` |
| Kế toán tổng hợp số liệu | **Report Worker** | `workers/reportWorker.js` — chạy aggregate và in báo cáo |
| Bảng theo dõi tình hình shop | **Stats & Health API** | `statsController.js` & `/api/health` — xem trực tiếp hoặc ở `/admin` |

Áp dụng các thuật ngữ của hệ thống TMF vào đúng luồng trên:

```
[1] Outbox Processor (mỗi 30s):
    MongoDB (Outbox: pending) ──→ Kiểm tra Redis ready? ──→ Đẩy lại orderQueue ──→ Outbox: sent

[2] Abandoned Cart Cron (mỗi 60s):
    MongoDB (Cart > 30p chưa sửa) ──→ Kiểm tra trùng ──→ Ghi Outbox (CART_ABANDONED) ──→ Outbox Processor xử lý

[3] Daily Report Cron (mỗi 2 phút):
    triggerDailyReport() ──→ Đẩy job vào reportQueue ──→ Report Worker ──→ Order.aggregate() ──→ In báo cáo
                              (Nếu Redis lỗi: chạy trực tiếp generateDailyReport() để không mất báo cáo)
```

---

## Đi qua code thật — từng dòng

### Phần 1: Outbox Processor — "Cứu" đơn kẹt & xử lý Outbox

#### Bước 1A: Ghi sổ khi tạo đơn (`orderController.js`)

```javascript
// 1. Tạo Order trong MongoDB
const order = await Order.create({
  orderNumber,
  items: [...],
  customerName,
  customerEmail,
  customerPhone,
  totalAmount,
});

// 2. ⭐ GHI SỔ DỰ PHÒNG (Outbox) — mặc định status là 'pending'
await Outbox.create({
  eventType: 'ORDER_CREATED',
  payload: { orderId: order._id, orderNumber, customerEmail, totalAmount },
});

// 3. Thử đẩy job vào Redis Queue (có try/catch bảo vệ API)
try {
  await orderQueue.add('process-order', { orderId: order._id.toString() });
  console.log(`[API] Da day job vao queue cho don ${orderNumber}`);
} catch (queueErr) {
  // Nếu Redis đang sập, API KHÔNG crash và KHÔNG mất đơn
  // Bản ghi Outbox vẫn đang ở trạng thái 'pending' chờ Outbox Processor cứu!
  console.warn(`[API] Khong the day job vao queue: ${queueErr.message}`);
}
```

#### Bước 1B: Trường hợp bình thường khi Redis khỏe (`orderWorker.js`)

Khi `orderWorker` xử lý xong đơn (`pending` → `processing` → `completed`) và đẩy xong email job, chính `orderWorker` sẽ tự gạch tên trên sổ Outbox luôn:

```javascript
// orderWorker.js — cuối hàm xử lý job
await Outbox.findOneAndUpdate(
  { 'payload.orderId': order._id, status: 'pending' },
  { status: 'sent', processedAt: new Date() },
);
```

Vậy nên lúc Redis khỏe, Outbox chuyển thành `sent` ngay sau ~1 giây — `Outbox Processor` sẽ thấy sổ sạch bóng (`pendingRecords.length === 0`).

#### Bước 1C: Trường hợp sự cố — Outbox Processor vào cuộc (`outboxProcessor.js`)

File: `packages/server/src/crons/outboxProcessor.js`

```javascript
const OUTBOX_INTERVAL_MS = 30 * 1000; // Quét mỗi 30 giây
let isScanning = false;               // Cờ chống 2 lượt quét chạy đè lên nhau

export async function processOutbox() {
  if (isScanning) return;
  isScanning = true;
  cronState.lastRunAt = new Date().toISOString();

  try {
    // 1. Lấy tất cả bản ghi đang 'pending', ưu tiên đơn cũ trước
    const pendingRecords = await Outbox.find({ status: 'pending' }).sort({ createdAt: 1 });
    if (pendingRecords.length === 0) {
      cronState.lastWarning = null;
      return;
    }

    for (const record of pendingRecords) {
      try {
        if (record.eventType === 'ORDER_CREATED') {
          // 2. ⭐ Kiểm tra bảng phiếu (Redis) đã sẵn sàng chưa
          if (redisConnection.status !== 'ready') {
            const msg = `Redis chua san sang (${redisConnection.status}), bo qua ORDER_CREATED`;
            cronState.lastWarning = msg;
            continue; // ← Giữ nguyên 'pending', KHÔNG đánh 'failed'! Chờ 30s sau quét lại
          }

          const orderId = record.payload?.orderId?.toString();
          if (!orderId) {
            throw new Error('Thieu payload.orderId trong ban ghi ORDER_CREATED');
          }

          const order = await Order.findById(orderId);
          if (!order) {
            throw new Error(`Khong tim thay don hang ${orderId}`);
          }

          // 3. Nếu Order Worker đang làm dở đơn này → chờ lượt sau
          if (order.status === 'processing') {
            continue;
          }

          // 4. ⭐ Nếu đơn chưa hoàn thành → ĐẨY LẠI JOB VÀO QUEUE
          if (order.status !== 'completed') {
            await orderQueue.add('process-order', { orderId });
            console.log(`[Outbox Processor] Da day lai job cho don ${order.orderNumber} (${orderId})`);
          }

          // 5. Đánh dấu đã xử lý xong trên sổ Outbox
          record.status = 'sent';
          record.processedAt = new Date();
          await record.save();
          cronState.processedCount += 1;

        } else if (record.eventType === 'CART_ABANDONED') {
          // Xử lý sự kiện giỏ hàng bỏ quên (do Abandoned Cart Cron tạo ra)
          const sessionId = record.payload?.sessionId || 'unknown';
          const itemCount = record.payload?.itemCount || 0;
          console.log(`[Outbox Processor] Xu ly CART_ABANDONED — sessionId: ${sessionId} (${itemCount} san pham)`);

          record.status = 'sent';
          record.processedAt = new Date();
          await record.save();
          cronState.processedCount += 1;
        } else {
          throw new Error(`EventType khong duoc ho tro: ${record.eventType}`);
        }
      } catch (recordErr) {
        // Chỉ đánh dấu 'failed' khi bản ghi thực sự hỏng dữ liệu (thiếu orderId, không thấy order...)
        record.status = 'failed';
        record.processedAt = new Date();
        await record.save();
        cronState.failedCount += 1;
      }
    }
  } finally {
    isScanning = false; // Luôn mở khóa dù thành công hay lỗi
  }
}
```

**Dòng thời gian (khi Redis sập rồi bật lại):**

```
0ms     Khách đặt hàng (Redis đang tắt)
1ms     Order lưu vào MongoDB (status: pending) + Outbox lưu (status: pending)
2ms     orderQueue.add() ném lỗi → API bắt lỗi và vẫn trả 201 cho khách ✅
        
~30s    Outbox Processor quét lần 1 → thấy Redis chưa 'ready' → giữ 'pending', chờ tiếp
~45s    Admin bật lại container Redis → redisConnection chuyển 'ready'
~60s    Outbox Processor quét lần 2 → thấy Redis 'ready' → đẩy lại job vào orderQueue!
        Outbox: pending → sent ✅
~61s    Order Worker nhận job → pending → processing → completed → Email Worker gửi mail ✅
```

---

### Phần 2: Abandoned Cart Cron — Phát hiện giỏ hàng bỏ quên

File: `packages/server/src/crons/abandonedCartCron.js`

Cron này đóng vai trò người đi kiểm tra các giỏ hàng để quên, **nhưng không tự gửi email trực tiếp** — nó chỉ ghi sự kiện vào `Outbox` để `Outbox Processor` xử lý.

```javascript
const CHECK_INTERVAL_MS = 60 * 1000; // Demo: chạy mỗi 60 giây (Production: 1-6 giờ)
const DEFAULT_ABANDONED_MINUTES = parseInt(process.env.ABANDONED_CART_MINUTES || '30', 10);
let isChecking = false;

export async function checkAbandonedCarts(thresholdMinutes = DEFAULT_ABANDONED_MINUTES) {
  if (isChecking) return;
  isChecking = true;
  cronState.lastRunAt = new Date().toISOString();

  try {
    // 1. Tính mốc thời gian giới hạn: hiện tại trừ đi 30 phút
    const cutoff = new Date(Date.now() - thresholdMinutes * 60 * 1000);

    // 2. Tìm giỏ hàng có ít nhất 1 sản phẩm VÀ lâu hơn 30 phút chưa cập nhật
    const abandonedCarts = await Cart.find({
      updatedAt: { $lt: cutoff },
      'items.0': { $exists: true },
    });

    for (const cart of abandonedCarts) {
      // 3. ⭐ CHỐNG TẠO TRÙNG (Idempotency):
      // Kiểm tra xem từ lúc giỏ hàng cập nhật lần cuối (cart.updatedAt) đến nay
      // đã từng ghi nhận CART_ABANDONED cho cart._id này chưa
      const alreadyRecorded = await Outbox.exists({
        eventType: 'CART_ABANDONED',
        'payload.cartId': cart._id,
        createdAt: { $gte: cart.updatedAt },
      });

      if (alreadyRecorded) continue; // ← Đã ghi rồi thì bỏ qua, tránh spam khách!

      const totalValue = cart.items.reduce(
        (sum, item) => sum + (item.price || 0) * (item.qty || 1),
        0,
      );

      // 4. Ghi sự kiện vào Outbox (status mặc định: 'pending')
      await Outbox.create({
        eventType: 'CART_ABANDONED',
        payload: {
          cartId: cart._id,
          sessionId: cart.sessionId,
          itemCount: cart.items.length,
          totalValue,
          updatedAt: cart.updatedAt,
        },
      });

      cronState.detectedCount += 1;
    }
  } finally {
    isChecking = false;
  }
}
```

**Vì sao điều kiện `createdAt: { $gte: cart.updatedAt }` rất thông minh?**
- Nếu khách bỏ giỏ hàng luôn: `cart.updatedAt` đứng yên → lần quét sau thấy đã có `Outbox` với `createdAt >= cart.updatedAt` → **không tạo thêm nữa** (tránh mỗi 60 giây gửi 1 thông báo!).
- Nếu khách quay lại thêm/bớt sản phẩm rồi lại bỏ đi tiếp: `cart.updatedAt` được cập nhật mới lớn hơn `createdAt` cũ → đủ 30 phút sau sẽ được phát hiện lại như một lần bỏ quên mới.

---

### Phần 3: Daily Report Cron + Report Queue & Worker — Báo cáo ngày

Tại sao không viết thẳng câu query thống kê trong `setInterval` mà lại chia làm 2 bước (`Daily Report Cron` → `reportQueue` → `reportWorker`)?
- Vì tổng hợp doanh thu (`Order.aggregate`) có thể nặng khi dữ liệu lớn.
- Đẩy qua **BullMQ Queue** giúp tách nhịp hẹn giờ khỏi việc tính toán nặng, đồng thời tận dụng sẵn cơ chế **retry 3 lần (exponential backoff 2s)** nếu DB lỗi tạm thời.

#### Bước 3A: Cron bấm nút + Fallback khi Redis sập (`dailyReportCron.js`)

File: `packages/server/src/crons/dailyReportCron.js`

```javascript
const REPORT_INTERVAL_MS = 2 * 60 * 1000; // Demo: chạy mỗi 2 phút (Production: cuối ngày)

export async function triggerDailyReport() {
  cronState.lastRunAt = new Date().toISOString();

  try {
    // 1. Nếu Redis sẵn sàng → đẩy job vào reportQueue cho Report Worker làm
    if (redisConnection.status === 'ready') {
      await reportQueue.add('generate-daily-report', {
        triggeredAt: cronState.lastRunAt,
      });
      console.log('[Daily Report] Da day job bao cao vao reportQueue');
      return;
    }

    // 2. ⭐ GRACEFUL DEGRADATION: Redis chưa sẵn sàng → tự chạy trực tiếp luôn!
    const msg = `Redis chua san sang (${redisConnection.status}), chay bao cao truc tiep`;
    console.warn(`[Daily Report] ${msg}`);
    cronState.lastWarning = msg;
    await generateDailyReport();
  } catch (err) {
    // Nếu đẩy vào queue lỗi → cũng fallback chạy trực tiếp để không mất báo cáo
    await generateDailyReport();
  }
}
```

#### Bước 3B: Report Queue & Report Worker (`reportQueue.js` & `reportWorker.js`)

```javascript
// reportQueue.js — Cấu hình queue "daily-report"
export const reportQueue = new Queue('daily-report', {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,                              // Thử lại tối đa 3 lần nếu lỗi
    backoff: { type: 'exponential', delay: 2000 }, // Chờ 2s → 4s → 8s
    removeOnComplete: 100,
    removeOnFail: 50,
  },
});

// reportWorker.js — Kế toán nhận phiếu và tổng hợp
const reportWorker = new Worker(
  'daily-report',
  async (job) => {
    console.log(`[Report Worker] Bat dau tao bao cao (job ${job.id})`);
    const report = await generateDailyReport();
    return report;
  },
  {
    connection: redisConnection,
    concurrency: 1, // Chỉ chạy 1 báo cáo tại một thời điểm
  },
);
```

#### Bước 3C: Hàm tổng hợp số liệu (`generateDailyReport` trong `dailyReportCron.js`)

```javascript
export async function generateDailyReport() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0); // Tính từ 00:00:00 hôm nay

  // Chạy song song 3 pipeline MongoDB Aggregate để tối ưu tốc độ
  const [summaryAgg, statusAgg, topProductsAgg] = await Promise.all([
    // 1. Tổng số đơn & doanh thu (loại trừ đơn đã hủy 'cancelled')
    Order.aggregate([
      { $match: { createdAt: { $gte: startOfDay } } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          totalRevenue: {
            $sum: { $cond: [{ $ne: ['$status', 'cancelled'] }, '$totalAmount', 0] },
          },
        },
      },
    ]),
    // 2. Đếm số đơn theo từng trạng thái
    Order.aggregate([
      { $match: { createdAt: { $gte: startOfDay } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    // 3. Top 5 sản phẩm bán chạy nhất hôm nay
    Order.aggregate([
      { $match: { createdAt: { $gte: startOfDay }, status: { $ne: 'cancelled' } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.name',
          totalQty: { $sum: '$items.qty' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.qty'] } },
        },
      },
      { $sort: { totalQty: -1, revenue: -1 } },
      { $limit: 5 },
    ]),
  ]);

  // Định dạng và in báo cáo ra terminal...
  cronState.reportsGenerated += 1;
  return { date: dateStr, totalOrders, totalRevenue, ordersByStatus, topProducts };
}
```

---

### Cách cả 3 Cron khởi động & theo dõi (`index.js` & `statsController.js`)

Trong `packages/server/src/index.js`, cả 3 cron chỉ khởi động **sau khi MongoDB đã kết nối thành công**:

```javascript
connectDB().then(() => {
  const cronIntervals = [
    startOutboxProcessor(),    // Mỗi 30 giây
    startAbandonedCartCron(),  // Mỗi 60 giây
    startDailyReportCron(),    // Mỗi 2 phút
  ];

  const server = app.listen(config.port, () => { ... });
  setupGracefulShutdown(server, cronIntervals); // Giai đoạn 4: dọn timer khi tắt server
});
```

Và bạn có thể quan sát trực tiếp hệ thống qua 3 API (hoặc mở trang `/admin` → tab **Hệ thống**):
- `GET /api/health` → xem trạng thái sống (`running`, `lastRunAt`, `processedCount`, `detectedCount`, `reportsGenerated`, `lastWarning`) của cả 3 cron.
- `GET /api/stats/outbox` → xem toàn bộ bản ghi Outbox gom nhóm theo `pending`, `sent`, `failed`.
- `GET /api/stats/dashboard` → xem tổng sản phẩm, đơn hàng, doanh thu và đơn gần đây.

---

## "Đơn không bao giờ kẹt, dù Redis sập" — nghĩa là gì?

### Tình huống: Redis sập đúng lúc khách đặt hàng

```
1. Khách đặt hàng → Order lưu MongoDB (pending)     ✅ Đơn đã vào sổ chính
                  → Outbox lưu MongoDB (pending)    ✅ Sự kiện đã vào sổ dự phòng
2. API gọi orderQueue.add() → 💥 Redis đang sập!    ⚠️ Không đẩy được lên bảng phiếu
3. API bắt lỗi try/catch → Vẫn trả 201 cho khách    ✅ Khách không bị báo lỗi 500
4. Outbox Processor quét (30s) → Redis chưa ready   ⏳ Giữ nguyên 'pending', không xóa
5. Admin bật lại Redis → Redis sẵn sàng             ✅
6. Outbox Processor quét tiếp → Đẩy lại job!        ✅ Tự động đẩy vào orderQueue
7. Order Worker xử lý → completed + gửi email       ✅ Outbox chuyển 'sent'
```

**So sánh nếu không có Outbox Pattern:**

```
1. Khách đặt hàng → Order lưu MongoDB (pending)
2. API gọi orderQueue.add() → 💥 Redis đang sập!
3. Order nằm ở 'pending' MÃI MÃI — Worker sau khi bật lại cũng KHÔNG BIẾT có đơn này
4. ❌ ĐƠN BỊ TREO VĨNH VIỄN, KHÔNG EMAIL XÁC NHẬN
```

Quay lại ví dụ shop thời trang:
- **Không có Sổ dự phòng (Outbox)**: Bảng dán phiếu bị rơi mất hoặc chưa kịp dán → nhân viên kho vào ca mới nhìn bảng trống trơn → đơn hàng bị bỏ quên luôn.
- **Có Sổ dự phòng + Quản lý soi sổ (Outbox Processor)**: Thu ngân luôn ghi 1 dòng vào sổ trước. Hễ bảng phiếu dùng lại được, quản lý nhìn sổ thấy dòng nào chưa gạch tên (`pending`) là tự viết lại phiếu dán lên bảng ngay.

### Cách tự test ngay trên máy bạn

1. Tắt container Redis: `docker stop <tên-container-redis>`
2. Vào web TMF thêm sản phẩm và **Đặt hàng** → Web vẫn báo đặt thành công!
3. Mở `GET /api/stats/outbox` (hoặc `/admin` → tab Hệ thống): thấy 1 bản ghi `ORDER_CREATED` đang ở cột **`pending`**, đơn hàng cũng đang `pending`.
4. Bật lại Redis: `docker start <tên-container-redis>`, đợi tối đa **30 giây**.
5. Xem log backend: sẽ hiện `[Outbox Processor] Da day lai job cho don ...`, đơn tự nhảy sang `completed` và Outbox chuyển sang **`sent`**.

---

## Tóm tắt bằng 1 hình

```
╔══════════════════════════════════════════════════════════════════════════════╗
║                    TRƯỚC (chỉ có Giai đoạn 2: Queue & Worker)                ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  Client ──→ API ──→ Tạo Order + Outbox ──→ Đẩy Redis Queue (💥 Redis sập!)   ║
║                                                    ↓                         ║
║                                              Đơn pending MÃI MÃI ❌          ║
║                                              Giỏ bỏ quên không ai nhắc ❌    ║
║                                              Không có báo cáo tự động ❌     ║
╚══════════════════════════════════════════════════════════════════════════════╝

╔══════════════════════════════════════════════════════════════════════════════╗
║                    SAU (có Giai đoạn 3: Cron Job & Outbox)                   ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  [1] Outbox Processor (30s):                                                 ║
║      Outbox (pending) ──→ Redis ready? ──→ Đẩy lại orderQueue ──→ sent ✅    ║
║                                                                              ║
║  [2] Abandoned Cart Cron (60s):                                              ║
║      Cart (> 30p chưa sửa) ──→ Chưa ghi? ──→ Outbox (CART_ABANDONED) ✅      ║
║                                                                              ║
║  [3] Daily Report Cron (2 phút):                                             ║
║      triggerDailyReport() ──→ reportQueue ──→ Report Worker ──→ Báo cáo ✅   ║
║             └── (Nếu Redis lỗi: tự chạy generateDailyReport() trực tiếp) ✅  ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

---

## 5 câu hỏi kiểm tra hiểu

1. **Nếu Redis đang sập mà khách đặt hàng, đơn có bị mất hoặc kẹt `pending` mãi mãi không?**
   → ❌ Không. API bắt lỗi `orderQueue.add()` để vẫn tạo Order và Outbox (`pending`). Khi Redis bật lại, **Outbox Processor** (chạy mỗi 30s) sẽ tự đẩy lại job vào `orderQueue` để xử lý tiếp.

2. **Khi Redis chưa sẵn sàng, Outbox Processor có đánh dấu bản ghi `ORDER_CREATED` thành `failed` không?**
   → ❌ Không. Nó dùng `continue` để giữ nguyên trạng thái `pending` và thử lại ở chu kỳ 30 giây sau. Nó chỉ chuyển sang `failed` khi dữ liệu bản ghi bị lỗi thật (như thiếu `orderId`, không tìm thấy đơn hàng hoặc `eventType` lạ).

3. **Abandoned Cart Cron chạy 60 giây/lần — cùng 1 giỏ hàng bỏ quên có bị tạo trùng nhiều bản ghi Outbox không?**
   → ❌ Không. Trước khi tạo `Outbox`, cron kiểm tra `Outbox.exists({ eventType: 'CART_ABANDONED', 'payload.cartId': cart._id, createdAt: { $gte: cart.updatedAt } })`. Chỉ khi khách sửa giỏ hàng (`updatedAt` đổi mới) rồi lại bỏ quên tiếp thì mới tạo sự kiện mới.

4. **Tại sao Daily Report Cron đẩy job vào `reportQueue` thay vì tự tính luôn? Nếu Redis sập thì sao?**
   → ✅ Đẩy vào `reportQueue` giúp tách việc tính toán (`Order.aggregate`) cho `Report Worker` chạy độc lập và có sẵn retry 3 lần. Nếu Redis sập, `triggerDailyReport()` tự động fallback sang gọi thẳng `generateDailyReport()` để báo cáo vẫn được tạo.

5. **Biến cờ `isScanning` (trong Outbox Processor) và `isChecking` (trong Abandoned Cart Cron) dùng để làm gì?**
   → ✅ Để **chống chạy chồng chéo (overlap)**. Nếu database chậm khiến lần quét trước mất hơn 30 giây (hoặc 60 giây) chưa xong, lần hẹn giờ tiếp theo thấy cờ đang `true` sẽ `return` ngay, tránh 2 vòng quét xử lý trùng cùng 1 bản ghi.

