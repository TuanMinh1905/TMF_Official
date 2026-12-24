# 2.1 · Queue and Worker

[← Quay lại bản Keyword](../2_1_Queue_Worker.md) · [Nhảy tới phần Test](#test)

<a id="issue"></a>

## 1. Issue

**Pipeline tuần tự :**

```text
Khách đặt mua
  → Thu ngân A nhận đơn & trừ tồn kho
  → Thu ngân A TỰ VÀO KHO lấy đồ, kiểm size & đóng gói
  → Thu ngân A tự gửi email xác nhận cho khách (chờ SMTP xong)
  → Thu ngân mới quay lại tiếp khách tiếp ❌
```

**Ánh xạ Code : Ảnh 1**

```text
Client đặt hàng (POST /api/orders)
  → API Server nhận đơn, trừ tồn kho & tạo Order (pending) trên MongoDB
  → API Server TỰ xử lý đồng bộ trong request (pending → processing)
  → API Server tự gọi Email Service gửi email xác nhận (chờ xong mới đổi completed)
  → API Server mới trả Response (HTTP 201) về cho Client ❌
```

**Vấn đề ta gặp phải.**

- Giả sử có 10 khách hàng cùng ấn mua hàng.
- NodeJS với khả năng xử lí bất đồng bộ sẽ cùng lúc xử lí cả 10 đơn hàng theo cái Pipeline phía trên
- Nếu VPS hay Server đủ tài nguyên  ( Tài nguyên là CPU, RAM, Redis, .....) thì time của khách 1 sẽ bằng time của khách 10
- Nghĩa là khách thứ 1 chờ 8 giây để nhận thông báo mua hàng thành công thì khách thứ 10 cũng chờ 8 giây : 1 = 10 = 8s

> **Bổ sung · 1 = 10 = 8s**
>
> Dấu `=` ở đây hiểu là **xấp xỉ**. Trong cùng một đơn, các bước chạy theo thứ tự. Giữa các đơn, [`await sleep(8000)`](../../../packages/server/src/services/emailService.js#L3-L18) cho phép Node.js làm việc khác trong lúc chờ. Đó là lý do mình mở 3 tab, cả 3 đều chờ khoảng 8s.
>
> Câu “Thu ngân mới quay lại tiếp khách tiếp” đúng ở [bài test ép tuần tự](../../../packages/server/scripts/repro-issue2-no-queue.js#L98-L107). Script cho từng đơn chạy nối đuôi, mỗi đơn khoảng **1s** nên khách 10 chờ **≈ 10,2s**. [API trên web](../../../packages/server/src/routes/orderRoutes.js#L13) không ép 10 khách lần lượt như vậy.

- Nhưng nếu có cùng lúc 10.000 khách cùng ấn mua hàng
- Làm gì có cái Server quái quỷ nào đủ sức xử lí cùng lúc 10.000 cái đơn đó
- Giống như việc mày mở Chrome lên xử lí mở khóa fb.
- Một cái máy mở cùng lúc 10.000 cái chrome lên thì đảm bảo máy nổ cmnl

> **Bổ sung · 10.000 Chrome**
>
> Điểm giống nhau là lượng việc cùng chiếm tài nguyên. Một request chờ email nhẹ hơn nhiều so với một cửa sổ Chrome. Có chịu nổi 10.000 đơn hay không còn tùy CPU, RAM, kết nối MongoDB, dịch vụ email và tải thực tế. Ở Baseline, API đặt hàng chưa dùng Redis cho Queue.

<a id="target"></a>

## 2. Target sau khi fix :

- Đồng thời cùng 10.000 khách hàng nhận thông báo đã Đặt Hàng Thành Công
- Còn xử lí phía sau thì Ta sẽ từ từ xử lí theo tuần tự

> **Bổ sung · Khách đang nhận xác nhận gì?**
>
> `201` nghĩa là hệ thống đã tạo đơn và có mã đơn. Khách có thể rời quầy khi email vẫn chưa gửi xong. 10.000 là mục tiêu giả định cho đợt sale. Chỉ những đơn hợp lệ, còn hàng và được tạo thành công mới nhận `201`. Muốn biết hệ thống chịu tải đến đâu cần đo riêng.

<a id="solution"></a>

## 3. Solution

- Chúng ta chỉ việc ngay lập tức trả Respone cho khách là họ đặt hàng thành công. Còn xử lí Backend phía sau thì ta xử lí sau
- Thì tư duy bình thường, chúng ta sẽ mở từng cái Chrome1, Chrom2, Chrome3 lên và xong cái nào thì tắt cái đó đi và làm Tuần Tự cho tới khi tới cái Chrome10.000
- Queue and Worker sinh ra để làm việc đó

- Khi API nhận 10k đơn cùng lúc
- Ngay lập tức API trả Respone là ông đặt hàng ok rồi
- Sau đó nó sẽ đẩy vào hết Queue

> **Đính chính · Thứ tự trong TMF**
>
> [API nhận đơn](../../../packages/server/src/controllers/orderController.js#L132-L197) → kiểm tra và trừ kho → lưu đơn → ghi Outbox → **thử đẩy job vào Queue** → xóa giỏ nếu có → **trả `201`**.
>
> API có chờ bước đưa việc vào Queue, nhưng không chờ Worker làm xong. Worker có thể bắt đầu ngay khi nhận job. Nếu thêm job báo lỗi, [cron quét Outbox](../../../packages/server/src/crons/outboxProcessor.js#L38-L73) có thể thử lại.

- Giả sử Pipeline Backend Xử Lí đặt hàng như sau : Đặt hàng -> Step1 -> Step2 -> Step3 -> Trả Respone đặt hàng thành công
- Tùy nguồn tài nguyên của VPS.
- Ta có thể tùy chọn số Worker có thể thực hiện cùng lúc để Job có thể được hoàn thành nhanh hơn
- Ví dụ WorkerA sẽ làm cho xong Step1, WorkerB sẽ làm xong Step2, WorkerC sẽ làm xong Step3

> **Bổ sung · Worker nào làm bước nào?**
>
> Cách chia A, B, C dùng được khi mình lập trình để bước trước giao việc cho bước sau. [TMF khởi chạy các Worker cùng tiến trình với API](../../../packages/server/src/index.js#L59-L69), dùng chung CPU và RAM trên VPS. Riêng luồng đặt hàng này có hai Worker.

| Phần việc | Ai làm trong TMF? | Cách hình dung |
| --- | --- | --- |
| Nhận đơn và trả mã | API | Thu ngân nhận đơn, trừ kho, ghi phiếu. |
| Xử lí đơn | [Order Worker](../../../packages/server/src/workers/orderWorker.js#L21-L56) · `concurrency: 1` | Mỗi lượt 1 đơn, chờ giả lập 1s, đổi sang `completed` rồi giao việc gửi email. |
| Gửi email | [Email Worker](../../../packages/server/src/workers/emailWorker.js#L23-L68) · `concurrency: 3` | Tối đa 3 email cùng lúc. Chrome 2 xong thì nhận việc tiếp, khỏi đợi Chrome 1 và 3. |

**Hai ý tớ muốn nhớ**

- Kiểm soát Tài Nguyên để ko bị tắc nghẽn và sập
- Ta có thể cân bằng lựa chọn giữa Tài Nguyên và Thời Gian. Nghĩa là ta có thể lựa chọn số Worker để tăng tốc độ xử lí dựa trên những gì tài nguyên chúng ta có.

> **Bổ sung** · Thêm một Email Worker thì hai Worker cùng lấy việc ở hàng đợi email. Việc thứ 10 có thể đến lượt sớm hơn, dù mỗi email vẫn mất 8s. Nếu đang nghẽn ở bước trừ kho thì thêm Email Worker không giúp bước đó nhanh hơn.

<a id="test"></a>

## 4. Test sau khi fix bug xong

![Issue 2.1A và 2.1B](./images/2_1_kiem_chung.webp)

**Câu tớ đã hỏi khi test**

> Ừ trên Client thì khách chờ dưới 1s rồi
>
> Nhưng làm sao tôi kiểm tra là Worker vẫn đang xử lí Email ngầm

**Bổ sung · Cách test** · Mở web bên trái, SSH bên phải. Giữ nguyên email **8s** ở cả hai lượt, chỉ đổi `ENABLE_ASYNC_INFRA`. Mỗi lượt đặt một đơn mới. Lấy đúng mã đơn trên web để dò trong log và MongoDB.

| Nhìn ở đâu? | Tắt Infra | Bật Infra |
| --- | --- | --- |
| Client → `POST /api/orders` | Chờ khoảng 8s mới nhận `201` | Nhận `201` sớm, mục tiêu dưới 1s khi máy rảnh |
| MongoDB khi email chưa xong | `processing`, `emailSent=false` | Có thể đã `completed`, `emailSent=false` |
| Khi email xong | Lưu `emailSent=true` rồi mới trả kết quả | Worker ghi `DONE`, `emailMs≈8000` và lưu `emailSentAt` |

**Đạt khi** khách đã thấy mã đơn, email của chính đơn đó vẫn đang xử lí, rồi mới có `DONE` sau khoảng 8s tính từ `START`. Một đơn không phải xếp hàng mất khoảng **1s xử lí đơn + 8s giả lập email ≈ 9s** ở phía sau.

### Lần trước tại sao mới 2s đã xong?

Email Worker cũ chỉ in log. Sau khi sửa, cả [API Baseline](../../../packages/server/src/controllers/orderController.js#L167-L176) và [Email Worker](../../../packages/server/src/workers/emailWorker.js#L37-L51) cùng gọi `sendOrderConfirmationEmail()`. Vì thế cả hai đều nhận `ORDER_PROCESS_DELAY_MS=8000`. [Email Service](../../../packages/server/src/services/emailService.js#L10-L44) vẫn giả lập việc gửi thư. `emailSent=true` ở đây chưa chứng minh khách đã nhận email thật.

### A. Chuẩn bị

- **Web** · F12 → Network → Fetch/XHR → tích **Keep log** hoặc **Preserve log** → lọc `orders`. Xem dòng **POST**, cột **Time**.
- **SSH** · Vào đúng user chạy PM2. Trên VPS thực hành, gõ `sudo -i` nếu chưa ở root. Chỉ test trên môi trường riêng vì đặt hàng sẽ trừ kho và restart ảnh hưởng toàn bộ API.
- **Ghi lại cấu hình cũ** để lát nữa trả về như ban đầu. Thay `0` bằng ID của `tmf-api` nếu khác.

```bash
cd /var/www/TMF_Official
pm2 list
pm2 env 0 | grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE):'
grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE)=' .env
```

Nếu đã dùng `export`, PM2 có thể giữ biến cũ dù đã sửa [`.env`](../../../packages/server/src/config/env.js#L5-L17). [`SANDBOX_MODE`](../../../packages/server/src/config/sandbox.js#L13-L25) phải là `false` để đặt hàng.

### B. Tắt Infra, mua thử một đơn

```bash
export ENABLE_ASYNC_INFRA=false
export ORDER_PROCESS_DELAY_MS=8000
export SIMULATE_EMAIL_ERROR=false
pm2 restart tmf-api --update-env
```

Đợi API khởi động rồi kiểm tra. Nếu API dùng cổng khác, thay `5000` bằng cổng của máy test.

```bash
curl -fsS http://127.0.0.1:5000/api/health
pm2 logs tmf-api --lines 0
```

Thấy `baseline-v1` thì bấm đặt hàng. Quan sát dòng `orders` ở trạng thái `(pending)`. Đây là trình duyệt chờ phản hồi, còn trong MongoDB đơn có thể đã là `processing`. Muốn nhìn ngay trong 8s thì chuẩn bị lệnh ở phần D trong cửa sổ SSH thứ hai.

### C. Bật Infra, mua thử đơn tiếp theo

Nhấn `Ctrl+C` để thoát xem log. Backend vẫn chạy. Giữ nguyên 8s như lượt trước.

```bash
export ENABLE_ASYNC_INFRA=true
export ORDER_PROCESS_DELAY_MS=8000
export SIMULATE_EMAIL_ERROR=false
pm2 restart tmf-api --update-env
```

Chạy lại `curl` ở phần B để kiểm tra `async-infra`, rồi mở `pm2 logs tmf-api --lines 0`. Màn hình trống là bình thường vì lệnh chỉ hiện log mới. Bấm đặt hàng. Lúc Client báo thành công, **cứ để Terminal chạy**.

Ví dụ log minh họa đã rút gọn cho một đơn, các mốc thời gian tính từ lúc bấm mua.

```text
+0,1s   [API] Da day job vao queue cho don TMF-DEMO01
+0,1s   [Order Worker] Don TMF-DEMO01: pending → processing
+1,1s   [Order Worker] Don TMF-DEMO01: processing → completed
+1,1s   [Email Worker] TMF-DEMO01 job=12 attempt=1 START
+9,1s   [Email Worker] TMF-DEMO01 job=12 attempt=1 DONE emailMs=8002
```

### D. Kiểm tra MongoDB nếu muốn nhìn tận mắt

Trên máy thực hành dùng container `tmf-mongodb` và database `tmf`, thay mã ví dụ bằng mã trên Client, bỏ dấu `#`. Đây là truy vấn chỉ đọc.

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval '
  printjson(db.orders.findOne(
    { orderNumber: "TMF-DEMO01" },
    { _id: 0, orderNumber: 1, status: 1, emailSent: 1, createdAt: 1, emailSentAt: 1 }
  ))
'
```

Khi Baseline chưa trả mã, dùng email test riêng cho lượt đó. Chuẩn bị sẵn lệnh sau rồi bấm Enter trong khoảng giây 1–7.

```bash
docker exec tmf-mongodb mongosh tmf --quiet --eval '
  printjson(db.orders.find(
    { customerEmail: "tmf-21-a@example.test" },
    { _id: 0, orderNumber: 1, status: 1, emailSent: 1, createdAt: 1, emailSentAt: 1 }
  ).sort({ createdAt: -1 }).limit(1).toArray())
'
```

[Trang thành công](../../../packages/client/src/pages/SuccessPage.jsx#L14-L37) giữ dữ liệu lúc nhận đơn nên có thể vẫn hiện “Chờ xử lý”. Kiểm tra lại bằng mã đơn trong MongoDB.

### E. Khách thứ 10 có phải chờ 9 người trước không?

Dùng ba phiên mua độc lập, chẳng hạn ba hồ sơ trình duyệt với ba email test. Đặt gần cùng lúc, ghi ba mã đơn. Ở Baseline, cả ba lượt chờ 8s có thể chồng lên nhau. Khi bật Infra, đối chiếu ba cặp `START/DONE` theo mã. Order Worker xử lý lần lượt, nhưng ba email có thể cùng đang chờ.

**Số đo của lần kiểm tra 10 đơn** · Đặt độ trễ email **1s**, chạy logic Node.js với MongoDB và hàng đợi mô phỏng trong bộ nhớ. Các số dưới đây giúp phân biệt ba cách xử lý, không dùng để ước lượng tốc độ VPS.

| Kịch bản | Khách 10 nhận phản hồi | Đơn 10 chuyển `completed` | Email 10 xong |
| --- | ---: | ---: | ---: |
| Baseline thông thường | 1,054s | 1,054s | 1,054s |
| Script ép tuần tự | 10,079s | 10,079s | 10,079s |
| Worker, đơn 1 chỗ và email 3 chỗ | 0,004s | 10,080s | 11,082s |

**Cách đọc dòng cuối** · Mã đơn đến sớm nhất, email lại xong muộn nhất. Order Worker mất khoảng 1s cho mỗi đơn, đến lượt đơn 10 mới đẩy email thứ 10. Tính riêng email còn thêm khoảng 1s.

### F. Thử lỗi nếu cần rồi hoàn tác

- **Thử Retry** trên môi trường test biệt lập. Giữ Infra bật, đổi `SIMULATE_EMAIL_ERROR=true`, restart với `--update-env`, tạo một đơn mới. [Email Queue](../../../packages/server/src/queues/emailQueue.js#L5-L15) cho tối đa **3 lần thử tính cả lần đầu**, thời gian chờ tăng dần. Nếu giữ lỗi suốt 3 lần thì job thất bại, đơn có thể vẫn `completed` và `emailSent=false`.
- **Hoàn tác** bằng cách đặt lại các biến theo giá trị đã ghi ở phần A, chạy `pm2 restart tmf-api --update-env`, kiểm tra `/api/health` và thử một đơn mới nếu cần. Nếu trước đó biến chưa được đặt, đối chiếu giá trị mặc định và cấu hình triển khai. Không dùng `seed` để dọn một vài đơn trên dữ liệu dùng chung.
- **Nếu muốn tắt riêng độ trễ email**, đặt `ORDER_PROCESS_DELAY_MS=0` và `SIMULATE_EMAIL_ERROR=false`. Order Worker vẫn có 1s chờ riêng. Đổi các biến này chưa bật gửi email thật.

<a id="debug"></a>

### Đọc lỗi nhanh

| Hiện tượng | Kiểm tra đầu tiên |
| --- | --- |
| PM2 báo `tmf-api not found` | Đúng user Linux chưa? Máy thực hành chạy PM2 bằng root. |
| Log trống | `--lines 0` chỉ xem dòng mới. Mở trước lúc đặt hoặc xem lại bằng `pm2 logs tmf-api --lines 50 --nostream`. |
| Đã chỉnh `.env` mà kết quả không đổi | So biến PM2 với `.env` trên đúng máy. `/api/health` cho biết chế độ, không xác nhận delay. |
| Đặt delay 8s, log xong sau khoảng 2s | Kiểm tra bản Worker đã triển khai có gọi `sendOrderConfirmationEmail` chưa, đúng mã đơn chưa, có `SKIP` không. |
| `403` hoặc `429` | Kiểm tra chế độ chỉ đọc và [giới hạn request theo IP](../../../packages/server/src/middleware/rateLimiter.js#L5-L43). |
| Email đã `DONE`, trang vẫn “Chờ xử lý” | Đọc bản ghi mới theo mã đơn. Phân biệt dữ liệu lưu trong MongoDB với dữ liệu trang nhận lúc checkout. |
