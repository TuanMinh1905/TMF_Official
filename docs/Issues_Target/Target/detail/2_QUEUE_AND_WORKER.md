# Queue & Worker — Giải thích chi tiết

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../2_QUEUE_AND_WORKER.md)

## Ví dụ thực tế: Shop bán hàng thời trang

Hãy tưởng tượng bạn mở **shop bán hàng thời trang** (giống như TMF — bán áo thun, sơ mi, quần jeans, hoodie...):

### Cách 1: Không có Queue (Baseline V1 — xử lý đồng bộ trong API)

> [!CAUTION]
> **🚨 VẤN ĐỀ:**
>
> ```
> Khách đặt mua
>   → Thu ngân nhận đơn & trừ tồn kho
>   → Thu ngân TỰ VÀO KHO lấy đồ, kiểm size & đóng gói
>   → Thu ngân tự gửi email xác nhận cho khách (chờ SMTP xong)
>   → Thu ngân mới quay lại tiếp khách tiếp ❌
> ```
>
> Với **1 khách bình thường**, Baseline V1 chạy hoàn chỉnh (`HTTP 201`, trừ kho chuẩn, đơn `completed`, gửi đủ email). Nhưng khi có **10 khách đặt mua cùng lúc** (ví dụ đợt sale), khách thứ 10 phải **chờ 9 đơn trước xử lý xong** (~10.2s); nếu **SMTP/Email lỗi** thì khách bị báo `HTTP 500` dù kho đã trừ; và nếu **server crash giữa chừng** thì đơn kẹt ở `processing` vĩnh viễn.

Bây giờ ánh xạ luồng **Baseline V1** (`ENABLE_ASYNC_INFRA=false`) sang code thật:

| Shop thời trang (TMF) | Hệ thống TMF (Baseline V1) | Cụ thể trong code |
|---|---|---|
| Khách đặt mua | **Client (Checkout)** | `CheckoutPage.jsx` (`handleSubmit`) gửi `POST /api/orders` |
| Thu ngân nhận đơn & trừ tồn kho | **API Server + MongoDB** | `orderController.js` (`createOrder`) đọc `Cart`/`req.body.items`, kiểm tra & trừ `Product.stock` theo size, tính tiền & coupon `FORM10`, gọi `Order.create({ status: 'pending' })` |
| Thu ngân TỰ VÀO KHO lấy đồ, kiểm size & đóng gói | **Xử lý đồng bộ ngay trong API** | Khi `!config.enableAsyncInfra`, vẫn chính `createOrder` tự đổi `order.status = 'processing'` rồi `await order.save()` (không có Redis Queue / Order Worker) |
| Thu ngân tự gửi email xác nhận (chờ SMTP xong) | **Email Service (đồng bộ)** | `await sendOrderConfirmationEmail(order)` trong `services/emailService.js` (chờ `ORDER_PROCESS_DELAY_MS`; nếu `SIMULATE_EMAIL_ERROR=true` sẽ throw `503` → `HTTP 500`), xong mới đổi `order.status = 'completed'`, lưu `emailSent`/`emailSentAt` & xóa `Cart` |
| Thu ngân mới quay lại tiếp khách tiếp | **Trả HTTP Response cuối cùng** | `res.status(201).json({ success: true, data: order })` — chỉ trả về cho Client sau khi toàn bộ xử lý đơn & gửi email đã chạy xong |

Áp dụng các thuật ngữ code **Baseline V1** vào đúng luồng trên:

```
Client (CheckoutPage.jsx) gửi POST /api/orders
  → orderController.createOrder() kiểm tra & trừ Product.stock trên MongoDB, tính tiền/FORM10, tạo Order (status: 'pending')
  → orderController.createOrder() TỰ xử lý đồng bộ (!config.enableAsyncInfra): đổi order.status = 'processing' & await order.save()
  → orderController.createOrder() gọi trực tiếp await sendOrderConfirmationEmail(order) (emailService.js — chờ xong mới cập nhật status: 'completed', emailSent & xóa Cart)
  → API Server mới trả res.status(201) về cho Client ❌
```

Đây chính là code **Baseline V1 (trước khi bật Queue & Worker)** của bạn:

```javascript
// orderController.js — TRƯỚC (Baseline V1, ENABLE_ASYNC_INFRA=false)
export async function createOrder(req, res, next) {
  // 1. Thu ngân kiểm tra & trừ tồn kho theo size trên MongoDB
  // 2. Tạo Order (status: 'pending')
  const order = await Order.create({ ... });

  // 3. Thu ngân TỰ xử lý đồng bộ ngay trong HTTP request
  order.status = 'processing';
  await order.save();

  // 4. Chờ gửi email xác nhận xong mới trả lời khách
  const mailRes = await sendOrderConfirmationEmail(order); // ← Chậm / lỗi SMTP / crash đều dính!
  order.status = 'completed';
  order.emailSent = mailRes.sent;
  order.emailSentAt = mailRes.sentAt;
  await order.save();

  // 5. Trả lời khách sau khi đã xong tất cả
  res.status(201).json({ success: true, data: order });
}
```

> [!WARNING]
> Ở Baseline V1 (`ENABLE_ASYNC_INFRA=false`): Chức năng cơ bản **đã chạy đầy đủ với 1 khách**, nhưng do làm đồng bộ ngay trong API nên khi đông khách hoặc có sự cố sẽ lộ rõ 3 vấn đề thực tế: (1) nghẽn độ trễ checkout tuyến tính, (2) lỗi dịch vụ phụ (SMTP/Email) kéo sập luôn đặt hàng (`HTTP 500`) sau khi đã trừ kho, (3) server crash giữa chừng làm đơn kẹt `processing` vĩnh viễn.

---

### Cách 2: Có Queue (sau Giai đoạn 2)

```
Khách đặt mua → Thu ngân nhận đơn → Thu ngân DÁN PHIẾU lên bảng kho → Thu ngân tiếp khách tiếp NGAY
                                                    ↓
                              Nhân viên kho TỰ LẤY PHIẾU từ bảng → Lấy đồ, kiểm size & đóng gói
                                                    ↓
                              Nhân viên CSKH TỰ LẤY PHIẾU báo xong → Gửi email xác nhận cho khách
```

**Lợi ích:** Thu ngân chỉ việc nhận đơn + dán phiếu lên bảng. Khách thứ 10 được xác nhận đặt hàng gần như ngay lập tức. Việc lấy đồ trong kho, đóng gói và gửi thông báo diễn ra **song song** ở phía sau.

Bây giờ ánh xạ sang code:

| Shop thời trang (TMF) | Hệ thống TMF | Cụ thể là gì |
|---|---|---|
| Thu ngân / Nhân viên nhận đơn | **API Server** | `orderController.js` |
| Phiếu đơn hàng | **Job** | `{ orderId: "6b079c..." }` — 1 object JSON nhỏ |
| Bảng dán phiếu kho | **Redis Queue** | Redis lưu danh sách các job đang chờ |
| Nhân viên kho (kiểm hàng, đóng gói) | **Order Worker** | `orderWorker.js` — tự động lấy job ra xử lý |
| Nhân viên CSKH (báo xác nhận đơn) | **Email Worker** | `emailWorker.js` — gửi email xác nhận |

Áp dụng các thuật ngữ của hệ thống TMF vào đúng luồng trên:

```
Client đặt hàng → API Server nhận đơn → API Server ĐẨY JOB vào Redis Queue → API Server trả Response NGAY
                                                      ↓ (order-processing)
                                Order Worker TỰ LẤY JOB từ Redis Queue → Xử lý Order (pending → completed)
                                                      ↓ (email-notification)
                                Email Worker TỰ LẤY JOB từ Redis Queue → Gửi email xác nhận cho khách
```

---

## Đi qua code thật — từng dòng

### Bước 1: Khách đặt hàng → API nhận và dán phiếu

File: `orderController.js`

```javascript
// 1. Thu ngân nhận đơn → Tạo order trong MongoDB
const order = await Order.create({
  orderNumber: 'TMF-5DGTIE',
  status: 'pending',        // ← Mới tạo = đang chờ xử lý
  items: [...],
  customerEmail: 'minh@test.com',
  totalAmount: 658000,
});

// 2. Ghi vào sổ (Outbox) để đề phòng mất
await Outbox.create({
  eventType: 'ORDER_CREATED',
  payload: { orderId: order._id },
  status: 'pending',
});

// 3. ⭐ DÁN PHIẾU LÊN BẢNG — đây là dòng quan trọng nhất
await orderQueue.add('process-order', { orderId: order._id.toString() });
//    ^^^^^^^^^^      ^^^^^^^^^^^^^    ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
//    Cái bảng        Tên phiếu       Nội dung phiếu (chỉ cần ID)

// 4. Trả lời khách NGAY — không chờ vào kho lấy đồ & đóng gói
res.status(201).json({ success: true, data: order });
// Lúc này order vẫn là "pending" — chưa xử lý xong
// Nhưng khách đã nhận được response rồi!
```

**Chuyện gì xảy ra ở dòng `orderQueue.add()`?**

BullMQ lấy cái object `{ orderId: "6b079c..." }` → chuyển thành JSON → lưu vào Redis. Chỉ vậy thôi. Nhanh vài millisecond.

Redis lúc này giữ 1 "phiếu" trong hàng đợi:

```
Redis Queue "order-processing":
  [0] → { orderId: "6b079c..." }    ← đang chờ worker lấy
```

---

### Bước 2: Order Worker tự động lấy phiếu và xử lý

File: `orderWorker.js`

Worker **không cần ai gọi**. Nó tự chạy và **liên tục nghe** Redis queue. Khi có job mới → tự lấy ra → xử lý.

```javascript
// Worker tự động chạy khi server start
const orderWorker = new Worker(
  'order-processing',      // ← Nghe queue nào? Queue "order-processing"
  async (job) => {         // ← Hàm xử lý mỗi khi có job
    const { orderId } = job.data;
    // job.data = { orderId: "6b079c..." } — đúng cái mà API đẩy vào

    // 1. Tìm order trong MongoDB
    const order = await Order.findById(orderId);

    // 2. Bắt đầu xử lý: pending → processing
    order.status = 'processing';
    await order.save();
    // Giống nhân viên kho bắt đầu đi lấy áo/quần đúng size và kiểm hàng

    // 3. Giả lập xử lý (kiểm tra tồn kho, validate, ...)
    await new Promise((resolve) => setTimeout(resolve, 1000));
    // Chờ 1 giây giả lập

    // 4. Xử lý xong: processing → completed
    order.status = 'completed';
    await order.save();
    // Đã kiểm hàng và đóng gói xong!

    // 5. Dán 1 phiếu MỚI cho Email Worker
    await emailQueue.add('send-confirmation', {
      orderId: order._id.toString(),
      customerEmail: order.customerEmail,    // "minh@test.com"
      orderNumber: order.orderNumber,        // "TMF-5DGTIE"
      totalAmount: order.totalAmount,        // 658000
      items: order.items,
    });
    // Giống đóng gói xong → dán phiếu báo CSKH "gửi email xác nhận đơn TMF-5DGTIE cho khách"
  },
);
```

**Dòng thời gian:**

```
0ms     API tạo order (pending) + đẩy job vào Redis
1ms     API trả response cho client ← KHÁCH NHẬN NGAY
        
~50ms   Order Worker lấy job từ Redis
~50ms   Order: pending → processing
~1050ms Order: processing → completed
~1050ms Order Worker đẩy email job vào Email Queue
```

---

### Bước 3: Email Worker nhận phiếu và "gửi" email

File: `emailWorker.js`

```javascript
const emailWorker = new Worker(
  'email-notification',     // ← Nghe queue "email-notification"
  async (job) => {
    const { customerEmail, orderNumber, totalAmount, items } = job.data;

    // Hiện tại: in ra terminal (giả lập gửi email)
    console.log(`Den: ${customerEmail}`);
    console.log(`Don hang: ${orderNumber}`);
    console.log(`Tong tien: ${totalAmount}`);
    
    // Sau này có thể thay bằng:
    // await sendgrid.send({ to: customerEmail, subject: ... });
    // await nodemailer.sendMail({ to: customerEmail, ... });
  },
);
```

---

## "Job không bao giờ mất" — nghĩa là gì?

### Tình huống: Server crash giữa chừng

```
1. Khách đặt hàng → API đẩy job vào Redis       ✅ Job nằm trong Redis
2. Order Worker bắt đầu xử lý                    ✅ Job chuyển sang "active"
3. 💥 Server crash (mất điện, lỗi code, ...)
4. Job vẫn nằm trong Redis — KHÔNG MẤT           ✅ Redis lưu trên ổ cứng
5. Restart server → Worker chạy lại
6. Worker thấy job "active" chưa xong → xử lý lại ✅ Tự động, không cần can thiệp
```

**So sánh nếu không có Queue (Baseline V1 đồng bộ):**

```
1. Khách đặt hàng → API trừ kho, chuyển "processing" → bắt đầu gửi email
2. 💥 Server crash giữa chừng
3. Client mất kết nối (ECONNRESET), đơn kẹt "processing" mãi mãi — KHÔNG AI BIẾT phải xử lý nốt
4. Kho đã bị trừ nhưng email không bao giờ được gửi
5. ❌ MẤT ĐƠN HÀNG
```

Quay lại ví dụ shop thời trang:
- **Không có bảng phiếu**: Nhân viên kho chỉ nhớ đơn trong đầu → nghỉ đột xuất / hết ca → quên hết → mất đơn
- **Có bảng phiếu (Redis)**: Phiếu đơn vẫn dán trên bảng kho → nhân viên ca sau vào → nhìn bảng → lấy hàng và đóng gói tiếp

---

## Tóm tắt bằng 1 hình

```
╔═══════════════════════════════════════════════════════════════╗
║            TRƯỚC (Baseline V1 — chưa bật Queue)               ║
╠═══════════════════════════════════════════════════════════════╣
║                                                               ║
║  Client ──→ API Server ──→ Trừ kho + Email đồng bộ ──→ 201   ║
║                                    ↓                          ║
║                     1 khách OK, nhưng khi tải/sự cố:          ║
║                     • Đông khách → Nghẽn tuyến tính ❌        ║
║                     • Lỗi SMTP → Đổ cả đặt hàng (500) ❌      ║
║                     • Crash → Kẹt processing, mất đơn ❌      ║
╚═══════════════════════════════════════════════════════════════╝

╔═══════════════════════════════════════════════════════════════╗
║                     SAU (có Queue & Worker)                   ║
╠═══════════════════════════════════════════════════════════════╣
║                                                               ║
║  Client ──→ API Server ──→ Tạo Order ──→ Đẩy Job ──→ Response║
║                                              ↓                ║
║                                         Redis Queue           ║
║                                         (giữ job an toàn)     ║
║                                              ↓                ║
║                                       Order Worker            ║
║                                    pending → completed ✅      ║
║                                              ↓                ║
║                                       Email Worker            ║
║                                    gửi email xác nhận ✅       ║
╚═══════════════════════════════════════════════════════════════╝
```

---

## 3 câu hỏi kiểm tra hiểu

1. **Nếu tôi tắt server ngay sau khi đặt hàng, rồi bật lại — order có được xử lý không?**
   → ✅ Có. Job nằm trong Redis. Worker restart sẽ tự lấy job ra xử lý tiếp.

2. **Client có phải chờ Order Worker xử lý xong mới nhận response không?**
   → ❌ Không. Client nhận response ngay sau khi API đẩy job. Worker chạy ở background.

3. **Nếu Email Worker lỗi (ví dụ SMTP chết), order có bị ảnh hưởng không?**
   → ❌ Không. 2 queue độc lập. Order đã completed. Email job sẽ retry 3 lần. Nếu vẫn fail → nằm trong "failed" queue để xử lý sau.

