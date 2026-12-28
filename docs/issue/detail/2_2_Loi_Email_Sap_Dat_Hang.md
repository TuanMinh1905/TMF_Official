# 2.2 · Lỗi Email/SMTP làm sập Đặt hàng

[← Quay lại bản Keyword](../2_2_Loi_Email_Sap_Dat_Hang.md) · [Nhảy tới phần Test](#test)

<a id="issue"></a>

## 1. Issue

**Pipeline tuần tự :**

```text
Khách đặt mua
  → Thu ngân A nhận đơn & trừ tồn kho
  → Thu ngân A gọi dịch vụ gửi email xác nhận cho khách
  → Dịch vụ SMTP bên ngoài chết (503 / timeout)
  → Thu ngân báo lỗi đuổi khách về (HTTP 500), chưa kịp dọn giỏ
  → Kho đã bị trừ & đơn treo lửng giữa chừng ❌
```

**Ánh xạ Code :**

```text
Client đặt hàng (POST /api/orders)
  → API Server trừ tồn kho (products) & tạo Order (processing) trên MongoDB
  → API Server gọi await sendOrderConfirmationEmail(order)
  → emailService ném Error("SMTP connection timeout (503 Service Unavailable)")
  → Nhảy thẳng vào errorHandler, bỏ qua bước Cart.findOneAndDelete
  → Client nhận HTTP 500, giỏ hàng vẫn còn nguyên ❌
```

**Vấn đề ta gặp phải.**

- Dịch vụ phụ (gửi email qua mạng ngoài) bị lỗi tạm thời lại kéo sập luôn luồng mua hàng chính.
- Trong MongoDB, tồn kho **đã bị trừ** và đơn hàng đã tạo ở trạng thái `processing`, `emailSent=false`, không có cơ chế tự thử lại.
- Trên web, khách thấy khung báo lỗi đỏ, trang đứng im ở `/checkout` và **giỏ hàng còn nguyên** → khách tưởng đặt thất bại nên bấm đặt lại → đẻ ra 2 đơn trùng nhau và trừ kho 2 lần.

> **Bổ sung · Đoạn code gây lỗi trong TMF**
>
> Trong [`orderController.js`](../../../packages/server/src/controllers/orderController.js#L132-L199), bước trừ kho và tạo đơn (`status: 'processing'`) chạy xong **trước** khi gọi [`sendOrderConfirmationEmail(order)`](../../../packages/server/src/services/emailService.js#L20-L22). Khi `SIMULATE_EMAIL_ERROR=true`, hàm này ném lỗi `503` đi thẳng vào [`errorHandler.js`](../../../packages/server/src/middleware/errorHandler.js#L1-L7) trả `HTTP 500`, nên dòng xóa giỏ hàng không bao giờ được chạy. Ở phía web, [`CheckoutPage.jsx`](../../../packages/client/src/pages/CheckoutPage.jsx#L73-L79) giữ nguyên người dùng ở trang thanh toán.
>
> Bài test tái hiện bằng script nằm ở [`repro-issue2-no-queue.js`](../../../packages/server/scripts/repro-issue2-no-queue.js#L195-L227) (chạy với `--case=2`).

<a id="target"></a>

## 2. Target sau khi fix :

- Dù dịch vụ Email/SMTP đang lỗi (`503` / timeout), khách vẫn nhận `HTTP 201`, thấy mã đơn và giỏ hàng được dọn sạch nên không bấm mua trùng.
- Đơn hàng ở luồng chính vẫn chuyển sang `completed`, không bị kẹt nửa chừng ở `processing`.
- Việc gửi email lỗi được tự động thử lại ở phía sau; nếu hết lượt thử thì lưu vết riêng để kiểm tra và xử lý lại sau.

> **Bổ sung · Khi SMTP chết hẳn qua cả 3 lần thử thì sao?**
>
> Ở code hiện tại, đơn hàng vẫn là `completed` và `emailSent=false`. BullMQ giữ lại job thất bại trong Redis theo cấu hình `removeOnFail: 50` của [`emailQueue.js`](../../../packages/server/src/queues/emailQueue.js#L4-L16) để debug/replay. Riêng bản ghi `Outbox` đã được `Order Worker` đánh dấu `sent` ngay khi đẩy job vào `email-notification`, nên nếu SMTP sập kéo dài thì cần theo dõi danh sách `failed` của `email-notification` chứ Outbox sẽ không tự quét lại email đó.

<a id="solution"></a>

## 3. Solution

- Không để API đặt hàng trực tiếp `await` dịch vụ email bên ngoài nữa.
- Tách luồng chính (nhận đơn, xử lý đơn) và luồng phụ (gửi email) thành **2 Queue độc lập**: `order-processing` và `email-notification`.
- Khi SMTP chết, chỉ riêng Email Worker báo lỗi và xếp lịch tự thử lại; khách hàng và Order Worker không hề bị ảnh hưởng.

> **Đính chính · Thứ tự trong TMF**
>
> [`orderController.js`](../../../packages/server/src/controllers/orderController.js#L178-L196): trừ kho → lưu đơn `pending` → ghi `Outbox` → đẩy job vào `order-processing` → xóa giỏ hàng → trả **`HTTP 201`**.
>
> [`orderWorker.js`](../../../packages/server/src/workers/orderWorker.js#L21-L52): đổi đơn `pending → processing → completed` → đẩy job sang [`emailQueue.js`](../../../packages/server/src/queues/emailQueue.js#L4-L16) (`attempts: 3`, backoff `exponential`, delay ban đầu `2000ms`) → đánh dấu `Outbox` thành `sent`.
>
> [`emailWorker.js`](../../../packages/server/src/workers/emailWorker.js#L8-L82): gọi `sendOrderConfirmationEmail()`. Nếu ném lỗi, BullMQ tự bắt lỗi và retry theo lịch `2s → 4s` mà **không** làm hỏng API hay rollback đơn.

| Phần việc | Ai làm trong TMF? | Khi SMTP lỗi thì sao? |
| --- | --- | --- |
| Nhận đơn và trả mã | API (`orderController.js`) | Không gọi SMTP → vẫn xóa giỏ và trả `HTTP 201` bình thường. |
| Xử lí đơn | [`Order Worker`](../../../packages/server/src/workers/orderWorker.js#L21-L52) · `concurrency: 1` | Chỉ đẩy job sang `email-notification` → đơn vẫn lên `completed`. |
| Gửi email | [`Email Worker`](../../../packages/server/src/workers/emailWorker.js#L8-L82) · `concurrency: 3` | Bắt lỗi, tự retry 3 lần (`2s → 4s`); hết lượt thì nằm ở `failed` trong Redis. |

**Hai ý tớ muốn nhớ**

- **Fault Isolation (Cô lập lỗi):** Tác vụ phụ (email) sập không được phép kéo sập luồng chính (đặt hàng & thu tiền).
- **Retry có kiểm soát:** Tạm lỗi mạng thì tự thử lại theo `exponential backoff` (`2s → 4s`, tối đa 3 lần tính cả lần đầu), kèm kiểm tra `order.emailSent` (idempotent) để không gửi trùng thư khi retry.

> **Bổ sung** · Nếu muốn gửi bù tự động cho những email thất bại sau khi đã hết cả 3 lượt retry (khi SMTP sống lại sau nhiều giờ), có thể bổ sung màn hình/endpoint replay các job `failed` trong `email-notification` hoặc một Outbox event riêng cho email.

<a id="test"></a>

## 4. Test sau khi fix bug xong

**Câu tớ cần kiểm chứng khi test**

> Khi tớ cố tình bật lỗi SMTP (`SIMULATE_EMAIL_ERROR=true`), khách có còn nhận `HTTP 500` và bị trừ kho oan không? Và phía sau Worker có tự động retry 3 lần mà vẫn giữ đơn ở `completed` không?

**Bổ sung · Cách test** · Mở web bên trái, SSH bên phải. Giữ nguyên `SIMULATE_EMAIL_ERROR=true` ở cả hai lượt, chỉ đổi `ENABLE_ASYNC_INFRA`. Mỗi lượt đặt một đơn mới với email test riêng để dễ soi log và MongoDB.

| Nhìn ở đâu? | Tắt Infra | Bật Infra |
| --- | --- | --- |
| Client → `POST /api/orders` | Báo đỏ **`HTTP 500`** (`SMTP connection timeout...`) | Nhận **`HTTP 201`**, chuyển sang `/success` bình thường |
| Giỏ hàng & trang web | Đứng im ở `/checkout`, giỏ còn nguyên (dễ bấm trùng) | Giỏ được dọn sạch, hiện mã đơn ngay |
| MongoDB (`products` / `orders`) | Kho đã trừ, đơn kẹt **`processing`**, `emailSent=false` | Kho đã trừ, đơn lên **`completed`**, `emailSent=false` |
| PM2 Log | Stack trace đỏ trong `orderController.js` | Order Worker `completed`; Email Worker retry `1/3`, `2/3`, `3/3` |

**Đạt khi** ở lượt bật Infra, dù SMTP lỗi suốt cả 3 lần, khách vẫn nhận `201`, đơn vẫn là `completed`, và PM2 log ghi rõ `Email Worker` đã thử đủ 3 lần (`attempt=1`, `2`, `3`) rồi mới báo thất bại mà không làm sập API.

### A. Chuẩn bị

- **Web** · F12 → Network → Fetch/XHR → tích **Preserve log** → lọc `orders`. Xem dòng **POST**, cột **Status**.
- **SSH** · Vào đúng user chạy PM2 (trên VPS thực hành gõ `sudo -i` nếu chưa ở root). Chỉ test trên môi trường riêng vì đặt hàng sẽ trừ kho và restart ảnh hưởng toàn bộ API.
- **Ghi lại cấu hình cũ** để lát nữa hoàn tác. Thay `0` bằng ID của `tmf-api` nếu khác.

```bash
cd /var/www/TMF_Official
pm2 list
pm2 env 0 | grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE):'
grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE)=' .env
```

Kiểm tra `SANDBOX_MODE` phải là `false` thì mới đặt hàng được.

### B. Tắt Infra, cố tình làm lỗi SMTP và mua thử

```bash
export ENABLE_ASYNC_INFRA=false
export ORDER_PROCESS_DELAY_MS=500
export SIMULATE_EMAIL_ERROR=true
pm2 restart tmf-api --update-env
```

Đợi API khởi động rồi kiểm tra `mode: "baseline-v1"`:

```bash
curl -fsS http://127.0.0.1:5000/api/health
pm2 logs tmf-api --lines 0
```

Bấm đặt hàng trên web với email test riêng (ví dụ `test-22-off@tmf.local`). Quan sát:
- DevTools báo đỏ `POST /api/orders` → **`500`**, trang đứng im ở `/checkout` và giỏ còn nguyên.
- PM2 Log in stack trace đỏ `SMTP connection timeout (503 Service Unavailable)` tại `emailService.js` → `orderController.js`.
- Kiểm tra MongoDB ở phần D: kho đã bị trừ và đơn kẹt `processing`, `emailSent: false`.
- *(Tùy chọn)* Bấm **Xác nhận đặt hàng** thêm lần nữa sẽ thấy lại báo `500`, nhưng DB đẻ thêm đơn trùng và trừ tiếp tồn kho.

### C. Bật Infra, vẫn giữ lỗi SMTP và mua thử

Nhấn `Ctrl+C` để thoát xem log (backend vẫn chạy). Giữ nguyên `SIMULATE_EMAIL_ERROR=true`:

```bash
export ENABLE_ASYNC_INFRA=true
export ORDER_PROCESS_DELAY_MS=500
export SIMULATE_EMAIL_ERROR=true
pm2 restart tmf-api --update-env
```

Kiểm tra `curl -fsS http://127.0.0.1:5000/api/health` thấy `mode: "async-infra"`, mở lại `pm2 logs tmf-api --lines 0`, rồi đặt đơn mới trên web (ví dụ `test-22-on@tmf.local`).

Khách nhận **`HTTP 201`** ngay, giỏ hàng được dọn sạch và chuyển sang `/success`. Cứ để cửa sổ log chạy thêm ~10 giây sẽ thấy Email Worker tự retry (log minh họa rút gọn):

```text
+0,1s   [API] Da day job vao queue cho don TMF-DEMO22
+1,1s   [Order Worker] Don TMF-DEMO22: processing → completed
+1,1s   [Email Worker] TMF-DEMO22 job=15 attempt=1 START
+1,6s   [Email Worker] That bai (lan 1/3): SMTP connection timeout (503 Service Unavailable)
+3,6s   [Email Worker] TMF-DEMO22 job=15 attempt=2 START
+4,1s   [Email Worker] That bai (lan 2/3): SMTP connection timeout (503 Service Unavailable)
+8,1s   [Email Worker] TMF-DEMO22 job=15 attempt=3 START
+8,6s   [Email Worker] That bai (lan 3/3): SMTP connection timeout (503 Service Unavailable)
```

### D. Kiểm tra MongoDB nếu muốn nhìn tận mắt

Thay email test bằng email cậu vừa dùng (truy vấn chỉ đọc):

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval '
  printjson(db.orders.find(
    { customerEmail: "test-22-on@tmf.local" },
    { _id: 0, orderNumber: 1, status: 1, emailSent: 1, emailSentAt: 1, createdAt: 1 }
  ).sort({ createdAt: -1 }).limit(3).toArray());
  printjson(db.products.findOne(
    { name: "Áo thun Boxy Cotton" },
    { _id: 0, name: 1, "stock.M": 1 }
  ));
'
```

So sánh hai email `test-22-off@tmf.local` (kẹt `processing`) và `test-22-on@tmf.local` (đã `completed`).

### E. Thử kịch bản SMTP sống lại giữa lúc Retry (tùy chọn)

Muốn tận mắt thấy Email Worker tự **cứu** đơn khi SMTP hồi phục:
1. Đặt `ORDER_PROCESS_DELAY_MS=3000` và `SIMULATE_EMAIL_ERROR=true`, restart `pm2 restart tmf-api --update-env`.
2. Đặt 1 đơn mới. Ngay sau khi log hiện `That bai (lan 1/3)`, chạy nhanh lệnh sau để mô phỏng SMTP hết lỗi:
   ```bash
   export SIMULATE_EMAIL_ERROR=false
   pm2 restart tmf-api --update-env
   ```
3. Đợi vài giây, Worker mới nhặt lại lượt retry tiếp theo và gửi thành công (`DONE`, `emailSent: true`).

### F. Hoàn tác

Đặt lại các biến theo giá trị đã ghi ở phần A (đảm bảo `SIMULATE_EMAIL_ERROR=false`), chạy `pm2 restart tmf-api --update-env`, rồi kiểm tra `/api/health`. Không dùng `npm run seed` để dọn một vài đơn lẻ trên dữ liệu dùng chung.

<a id="debug"></a>

### Đọc lỗi nhanh

| Hiện tượng | Kiểm tra đầu tiên |
| --- | --- |
| Đã bật Infra nhưng vẫn báo `500` | Kiểm tra `/api/health` đã thực sự là `async-infra` chưa, và Redis (`tmf-redis`) có đang chạy không. |
| Đặt `SIMULATE_EMAIL_ERROR=true` mà email vẫn `DONE` | So biến PM2 (`pm2 env 0`) với `.env`. Đã thêm `--update-env` khi restart chưa? |
| Log chỉ thấy lỗi 1 lần, không thấy retry | Đợi đủ ~10 giây cho backoff `2s → 4s` và mở log đầy đủ (`pm2 logs tmf-api --lines 50 --nostream`). |
| PM2 báo `tmf-api not found` | Đúng user Linux chạy PM2 chưa (máy thực hành chạy bằng `root`)? |
| `403` hoặc `429` | Kiểm tra `SANDBOX_MODE` và giới hạn request theo IP. |
