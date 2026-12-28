# 2.3 · Mất đơn khi Server crash giữa chừng

[← Quay lại bản Keyword](../2_3_Mat_Don_Khi_Server_Crash.md) · [Nhảy tới phần Test](#test)

<a id="issue"></a>

## 1. Issue

**Pipeline tuần tự :**

```text
Khách đặt mua
  → Thu ngân A nhận đơn & trừ tồn kho
  → Thu ngân A cầm đơn trong đầu, đang chờ gửi email xác nhận
  → Cúp điện đột ngột (server crash / OOM Kill / SIGKILL)
  → Có điện lại (PM2 tự bật lại server), nhưng Thu ngân mất sạch trí nhớ
  → Không có tờ phiếu nào ghi lại → Đơn treo mãi mãi ❌
```

**Ánh xạ Code :**

```text
Client đặt hàng (POST /api/orders)
  → API Server trừ kho & lưu Order (status: "processing") vào MongoDB
  → API Server đang await sendOrderConfirmationEmail() nằm trong RAM của Node.js
  → Tiến trình bị kill -9 (SIGKILL) đột ngột
  → Nginx trả 502 Bad Gateway (trên Local: fetch failed / ECONNRESET)
  → PM2 tự khởi động lại tmf-api mới tinh, không có Redis Queue giữ job
  → Đơn kẹt vĩnh viễn ở status: "processing", emailSent: false ❌
```

**Vấn đề ta gặp phải.**

- Khi chưa có Queue, mọi công việc đang xử lý dở chỉ tồn tại trong **RAM của tiến trình Node.js** (Promise / call stack).
- Dù trên Production đã có PM2 tự động bật lại server sau crash, **PM2 chỉ cứu được tiến trình (process), chứ không nhớ được đơn nào đang xử lý dở**.
- Kết quả là kho đã bị trừ, khách bị đứt kết nối tưởng lỗi, đơn nằm chết ở `processing` mãi mãi và không bao giờ gửi email xác nhận.

> **Bổ sung · Vì sao test phải dùng `kill -9` mà không dùng `pm2 restart`?**
>
> Trong [`shutdown.js`](../../../packages/server/src/config/shutdown.js#L6-L76), server có đăng ký `setupGracefulShutdown` cho `SIGINT` và `SIGTERM` với thời gian chờ tối đa **10 giây** để request hoàn tất nốt. Nếu cậu chạy `pm2 stop` hoặc `pm2 restart`, PM2 sẽ gửi `SIGINT` nên request 8 giây vẫn kịp chạy xong. Phải dùng **`kill -9`** (`SIGKILL`) mới mô phỏng đúng tình huống crash đột ngột / OOM Kill / mất điện.
>
> Đoạn xử lý đồng bộ Baseline nằm ở [`orderController.js`](../../../packages/server/src/controllers/orderController.js#L165-L176); script tái hiện tự động nằm ở [`repro-issue2-no-queue.js`](../../../packages/server/scripts/repro-issue2-no-queue.js#L230-L295) (chạy với `--case=3`).

<a id="target"></a>

## 2. Target sau khi fix :

- Khách nhận `HTTP 201` ngay sau khi API lưu đơn và đẩy job ra khỏi RAM, không bị `502` nếu Worker gặp sự cố phía sau.
- Khi `tmf-api` bị `kill -9` giữa lúc đang xử lý đơn hoặc gửi email, công việc vẫn nằm an toàn bên ngoài process Node.js.
- Sau khi PM2 bật lại server, Worker mới tự động nhặt công việc dang dở lên làm nốt tới `completed` và `emailSent=true`.

> **Bổ sung · Phạm vi bảo vệ**
>
> Cơ chế Queue & Worker bảo vệ toàn bộ phần xử lý phía sau kể từ khi API đã trả `201` (và Outbox bảo vệ trường hợp Redis rớt ngay lúc tạo đơn). Trường hợp cực hiếm là API bị `kill -9` ngay *trước* khi MongoDB kịp ghi đơn thì khách nhận lỗi và có thể đặt lại an toàn vì chưa có đơn nào được tạo.

<a id="solution"></a>

## 3. Solution

- Không giữ công việc đang làm dở trong RAM của Node.js. Đẩy job sang **Redis Queue (BullMQ)** và ghi dự phòng một bản ghi **Outbox** trong MongoDB.
- Khi `tmf-api` chết đột ngột, job vẫn còn nguyên trong Redis (hoặc Outbox). Server sống lại là có người làm tiếp.

> **Đính chính · Ai hồi phục đơn ở bước nào trong TMF?**
>
> - **Redis rớt ngay lúc đặt hàng (`orderQueue.add` lỗi, đơn vẫn `pending`):** [`Outbox Processor`](../../../packages/server/src/crons/outboxProcessor.js#L22-L73) chạy định kỳ mỗi **30 giây** sẽ phát hiện bản ghi `Outbox` đang `pending` và đẩy lại job vào `orderQueue`.
> - **`tmf-api` bị `kill -9` khi [`Order Worker`](../../../packages/server/src/workers/orderWorker.js#L9-L57) hoặc [`Email Worker`](../../../packages/server/src/workers/emailWorker.js#L8-L69) đang chạy job:** job đang nằm trong Redis ở trạng thái `active` kèm lock mặc định của BullMQ (**~30 giây**). Sau khi PM2 bật lại `tmf-api`, hết thời hạn lock thì BullMQ đánh dấu job là **stalled** và tự trả về hàng đợi để Worker mới chạy lại.
> - Lưu ý: trong [`outboxProcessor.js`](../../../packages/server/src/crons/outboxProcessor.js#L57-L60), Outbox chủ động bỏ qua khi `order.status === 'processing'` để tránh đẩy trùng với Worker đang chạy; việc hồi phục job bị ngắt giữa chừng lúc `active` là do **BullMQ stalled recovery** đảm nhiệm.

| Điểm dễ chết | Cơ chế giữ việc trong TMF | Cách hình dung |
| --- | --- | --- |
| API lưu đơn xong nhưng Redis rớt | Outbox (`outboxProcessor.js`, quét 30s) | Ghi tạm vào sổ giấy để lát sau chép lại lên bảng việc. |
| Worker bị `kill -9` giữa chừng | Redis Queue + BullMQ stalled recovery (~30s) | Thẻ việc còn dán trên bảng ở khu vực "đang làm", không ai giữ thẻ nữa thì người mới nhặt lại. |
| Worker chạy lại job cũ | Check `order.emailSent` trong [`emailWorker.js`](../../../packages/server/src/workers/emailWorker.js#L24-L35) | Nếu đã gửi rồi thì `SKIP`, không gửi trùng email cho khách. |

**Hai ý tớ muốn nhớ**

- **PM2 cứu Process, Queue/Outbox cứu Job:** Hai thứ giải hai bài toán khác nhau. Chỉ có PM2 thôi thì sau crash vẫn mất đơn như thường.
- **Tách vòng đời:** Server Node.js có thể chết và sống lại bất cứ lúc nào, miễn là trạng thái công việc nằm ở nơi bền vững bên ngoài RAM.

> **Bổ sung · Thực trạng Redis trong TMF**
>
> Xem [`docker-compose.yml`](../../../docker-compose.yml#L12-L16): container `tmf-redis` hiện chưa gắn volume hay bật AOF/RDB. Vì vậy bài test này kiểm chứng tình huống **crash `tmf-api` khi Redis vẫn sống**. Nếu muốn chống cả mất container Redis hoặc mất điện toàn bộ VPS thì cần cấu hình thêm persistence (volume + AOF) cho Redis ở tầng hạ tầng.

<a id="test"></a>

## 4. Test sau khi fix bug xong

**Câu tớ cần kiểm chứng khi test**

> Khi tớ bắn `kill -9` giết nóng `tmf-api` đúng lúc đang xử lý đơn (và PM2 đã tự bật lại), đơn hàng có còn bị kẹt vĩnh viễn ở `processing` không? Hay sau ~30–60 giây Worker mới sẽ tự nhặt lại và gửi email nốt?

**Bổ sung · Cách test** · Mở web bên trái, mở **2 cửa sổ SSH** bên phải (1 cửa sổ chạy `pm2 logs tmf-api --lines 0`, 1 cửa sổ để bắn `kill -9` và soi MongoDB). Đặt `ORDER_PROCESS_DELAY_MS=8000` ở cả hai lượt để đủ thời gian bắn `kill -9`, chỉ đổi `ENABLE_ASYNC_INFRA`.

| Nhìn ở đâu? | Tắt Infra | Bật Infra |
| --- | --- | --- |
| Client → `POST /api/orders` | Bị **`502 Bad Gateway`** (đứt kết nối) | Nhận **`HTTP 201`** ngay, không ảnh hưởng |
| Ngay sau `kill -9` + PM2 restart | Cột `↺` tăng `+1`, PID mới | Cột `↺` tăng `+1`, PID mới |
| PM2 Log sau restart | Im lặng hoàn toàn | Sau ~30–60s, Worker tự chạy lại `START` → `DONE` |
| MongoDB sau ~60s | Kẹt **`processing`**, `emailSent=false` vĩnh viễn | **`completed`**, **`emailSent=true`**, có `emailSentAt` |

**Đạt khi** ở lượt bật Infra, dù `tmf-api` bị `kill -9` ngay sau khi `[Email Worker] ... START`, sau khi PM2 bật lại và hết thời gian chờ stalled job (~30–60s), đơn vẫn tự được gửi email hoàn tất (`emailSent=true`).

### A. Chuẩn bị

- **Web** · F12 → Network → Fetch/XHR → tích **Preserve log** → lọc `orders`.
- **SSH** · Vào đúng user chạy PM2 (trên VPS thực hành gõ `sudo -i`). Ghi lại cấu hình cũ và con số ở cột **`↺` (restart count)** của `tmf-api`:

```bash
cd /var/www/TMF_Official
pm2 status
pm2 env 0 | grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE):'
grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE)=' .env
```

Kiểm tra `SANDBOX_MODE` phải là `false`.

### B. Tắt Infra, bắn `kill -9` giữa lúc đặt hàng

```bash
export ENABLE_ASYNC_INFRA=false
export ORDER_PROCESS_DELAY_MS=8000
export SIMULATE_EMAIL_ERROR=false
pm2 restart tmf-api --update-env
curl -fsS http://127.0.0.1:5000/api/health
```

1. Thấy `mode: "baseline-v1"`, bấm đặt hàng trên web với email test riêng (ví dụ `test-23-off@tmf.local`).
2. DevTools hiện `POST /api/orders` đang `(pending)`. Sau 1–2 giây, chạy ở cửa sổ SSH thứ hai:
   ```bash
   PID=$(pm2 pid tmf-api)
   echo "Giet nong tmf-api PID=$PID"
   kill -9 "$PID"
   ```
3. Trên web hiện lỗi kết nối, DevTools báo đỏ **`502`**. Chạy `pm2 status` thấy cột `↺` tăng `+1` (PM2 đã tự bật lại), nhưng chờ 10–60 giây log vẫn im lặng và MongoDB vẫn kẹt `processing`, `emailSent: false`.

### C. Bật Infra, bắn `kill -9` đúng lúc Email Worker đang chạy

```bash
export ENABLE_ASYNC_INFRA=true
export ORDER_PROCESS_DELAY_MS=8000
export SIMULATE_EMAIL_ERROR=false
pm2 restart tmf-api --update-env
curl -fsS http://127.0.0.1:5000/api/health
```

1. Cửa sổ SSH 1: mở `pm2 logs tmf-api --lines 0`.
2. Trên web, đặt đơn mới (ví dụ `test-23-on@tmf.local`). Khách nhận **`HTTP 201`** ngay và vào `/success`.
3. Canh đúng lúc cửa sổ SSH 1 vừa in `[Email Worker] ... START`, ở cửa sổ SSH 2 chạy ngay:
   ```bash
   PID=$(pm2 pid tmf-api)
   echo "Giet nong tmf-api PID=$PID"
   kill -9 "$PID"
   ```
4. Chạy `pm2 status` xác nhận PM2 đã bật lại PID mới. Mở lại `pm2 logs tmf-api --lines 0` và **kiên nhẫn chờ khoảng 30–60 giây**.

Log minh họa rút gọn:

```text
+0,1s    [API] Da day job vao queue cho don TMF-DEMO23
+1,1s    [Order Worker] Don TMF-DEMO23: processing → completed
+1,1s    [Email Worker] TMF-DEMO23 job=18 attempt=1 START
+2,0s    ← kill -9 "$PID" (tien trinh chet dot ngot, PM2 restart PID moi)
+35,0s   [Email Worker] TMF-DEMO23 job=18 attempt=1 START   (BullMQ phuc hoi stalled job)
+43,0s   [Email Worker] TMF-DEMO23 job=18 attempt=1 DONE emailMs=8004
```

*(Lưu ý: giá trị `attempt` hiển thị theo bộ đếm của BullMQ lúc job stalled được nhặt lại; điểm quan trọng là có cặp `START` → `DONE` thứ hai và MongoDB được cập nhật `emailSent: true`.)*

### D. Kiểm tra MongoDB nếu muốn nhìn tận mắt

Thay email test bằng email cậu vừa dùng (truy vấn chỉ đọc):

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval '
  printjson(db.orders.find(
    { customerEmail: "test-23-on@tmf.local" },
    { _id: 0, orderNumber: 1, status: 1, emailSent: 1, emailSentAt: 1, createdAt: 1 }
  ).sort({ createdAt: -1 }).limit(3).toArray());
  printjson(db.products.findOne(
    { name: "Áo thun Boxy Cotton" },
    { _id: 0, name: 1, "stock.M": 1 }
  ));
  print("outboxes pending:", db.outboxes.countDocuments({ status: "pending" }));
'
```

Đối chiếu `test-23-off@tmf.local` (kẹt `processing`, `emailSent: false`) với `test-23-on@tmf.local` (`completed`, `emailSent: true`, có `emailSentAt`).

### E. Tại sao phải chờ ~30–60s mới thấy Worker chạy lại?

Vì BullMQ mặc định khóa job đang `active` trong khoảng **30 giây** (`lockDuration`) và quét job treo (`stalledInterval`) cũng theo chu kỳ **30 giây**. Nó phải đợi đủ thời gian đó để chắc chắn Worker cũ đã chết thật rồi mới dám giao job cho Worker mới, tránh 2 Worker cùng làm 1 việc. Và nếu thực ra email đã kịp lưu `emailSent: true` ngay sát lúc chết, Worker mới sẽ in `SKIP` thay vì gửi trùng.

### F. Hoàn tác

Đặt lại các biến theo giá trị đã ghi ở phần A, chạy `pm2 restart tmf-api --update-env`, rồi kiểm tra `/api/health`. Không dùng `npm run seed` để dọn một vài đơn lẻ trên dữ liệu dùng chung.

<a id="debug"></a>

### Đọc lỗi nhanh

| Hiện tượng | Kiểm tra đầu tiên |
| --- | --- |
| Giết server mà đơn vẫn chạy xong ngay | Có dùng nhầm `pm2 stop`/`pm2 restart` thay vì `kill -9` không? Graceful Shutdown sẽ đợi tối đa 10s. |
| Mới chờ 5–10s sau restart không thấy Worker chạy lại | Đợi đủ 30–60 giây để BullMQ phát hiện stalled job và trả lại hàng đợi. |
| Đã chờ hơn 60s vẫn không thấy hồi phục | Kiểm tra Redis (`tmf-redis`) có bị restart theo không (hiện `docker-compose.yml` chưa gắn volume/AOF cho Redis). |
| Thấy dòng `SKIP` thay vì `DONE` | Email có thể đã kịp lưu `emailSent: true` trước lúc `kill -9` trúng — đó là check idempotent đang bảo vệ khỏi gửi trùng. |
| PM2 báo `tmf-api not found` / `403` / `429` | Kiểm tra user chạy PM2 (`root`), `SANDBOX_MODE=false` và rate limiter. |
