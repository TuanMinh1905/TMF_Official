# Queue & Worker — Giải thích chi tiết

> [!CAUTION]
> **🚨 VẤN ĐỀ CẦN GIẢI QUYẾT (Trước Giai đoạn 2)**
>
> - **Nghẽn cổ chai (Blocking):** Thu ngân vừa nhận đơn, vừa tự vào kho lấy đồ/đóng gói, vừa nhắn tin khách → **10 khách mua cùng lúc thì khách thứ 10 phải đứng chờ 9 đơn trước xong**.
> - **Đơn bị treo & không gửi email:** Trong code cũ, `Order` tạo xong với `status: pending` rồi **để im mãi mãi** — không có tiến trình nào xử lý sang `completed` và không có email xác nhận nào được gửi.

---

> [!TIP]
> **✅ GIẢI PHÁP (Giai đoạn 2: Queue & Worker)**
>
> Tách việc **nhận đơn** (`orderController.js` đẩy job vào **Redis Queue** rồi trả response ngay trong vài millisecond) khỏi việc **xử lý nặng** (**Order Worker** xử lý đơn `pending → completed`, **Email Worker** gửi email xác nhận chạy ngầm ở background).

---

## Ví dụ thực tế: Shop bán hàng thời trang

Hãy tưởng tượng bạn mở **shop bán hàng thời trang** (giống như TMF — bán áo thun, sơ mi, quần jeans, hoodie...):

### ❌ Vấn đề khi KHÔNG có Queue (trước Giai đoạn 2)

```
Khách đặt mua
  → Thu ngân nhận đơn
  → Thu ngân TỰ VÀO KHO lấy đồ, kiểm size & đóng gói
  → Thu ngân tự nhắn tin báo khách
  → Mới quay lại tiếp khách tiếp theo ❌
```

> [!CAUTION]
> **Tại sao cách này chết khi đông khách?**
>
> Thu ngân vừa nhận đơn, vừa chạy vào kho tìm đúng mẫu/size, gấp đồ đóng gói, vừa nhắn tin xác nhận cho khách. Nếu có **10 khách đặt mua cùng lúc** (ví dụ đợt sale), khách thứ 10 phải **chờ 9 đơn trước đóng gói xong** mới được nhận đơn.

Đây chính là code **trước đây** của bạn:

```javascript
// orderController.js — TRƯỚC
export async function createOrder(req, res, next) {
  // Thu ngân nhận đơn
  const order = await Order.create({ ... });
  
  // Thu ngân tự vào kho lấy đồ & đóng gói (nhưng thực tế chưa có bước này)
  // ...không có ai xử lý order tiếp...
  
  // Thu ngân trả lời khách
  res.status(201).json({ success: true, data: order });
  // Order tạo xong, status "pending" mãi mãi, không ai chuyển thành "completed"
}
```

> [!WARNING]
> Tóm lại: Trước Giai đoạn 2, `Order` tạo với `status: pending` rồi **để đó**. Không có code nào chuyển sang `completed` và không có email nào được gửi.

---

### ✅ Giải pháp khi CÓ Queue & Worker (sau Giai đoạn 2)

```
Khách đặt mua → Thu ngân nhận đơn → Thu ngân DÁN PHIẾU lên bảng kho → Thu ngân tiếp khách tiếp NGAY
                                                    ↓
                              Nhân viên kho TỰ LẤY PHIẾU từ bảng → Lấy đồ, kiểm size & đóng gói
                                                    ↓
                              Nhân viên CSKH TỰ LẤY PHIẾU báo xong → Gửi email xác nhận cho khách
```

> [!TIP]
> **Lợi ích:** Thu ngân chỉ việc nhận đơn + dán phiếu lên bảng. Khách thứ 10 được xác nhận đặt hàng gần như ngay lập tức. Việc lấy đồ trong kho, đóng gói và gửi thông báo diễn ra **song song** ở phía sau.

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

**So sánh nếu không có Queue:**

```
1. Khách đặt hàng → API bắt đầu xử lý trực tiếp
2. 💥 Server crash giữa chừng
3. Order pending mãi mãi — KHÔNG AI BIẾT phải xử lý lại
4. Email không bao giờ được gửi
5. ❌ MẤT ĐƠN HÀNG
```

Quay lại ví dụ shop thời trang:
- **Không có bảng phiếu**: Nhân viên kho chỉ nhớ đơn trong đầu → nghỉ đột xuất / hết ca → quên hết → mất đơn
- **Có bảng phiếu (Redis)**: Phiếu đơn vẫn dán trên bảng kho → nhân viên ca sau vào → nhìn bảng → lấy hàng và đóng gói tiếp

---

## Tóm tắt bằng 1 hình

```
╔═══════════════════════════════════════════════════════════════╗
║                     TRƯỚC (không có Queue)                    ║
╠═══════════════════════════════════════════════════════════════╣
║                                                               ║
║  Client ──→ API Server ──→ Tạo Order (pending) ──→ Response  ║
║                                    ↓                          ║
║                              Order pending                    ║
║                              MÃI MÃI ❌                       ║
║                              Không email                      ║
║                              Không xử lý                      ║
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

