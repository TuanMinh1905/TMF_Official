# 2.1 · Queue & Worker — Khách chờ gì?

[← Quay lại bản Keyword](../2_1_Queue_Worker.md)

> **Câu hỏi gốc** · Khách thứ 10 nhận mã đơn gần như ngay lập tức, nhưng email của họ vẫn phải chờ. Vậy mình đã giải quyết được gì?
>
> **Mình đã rút ngắn thời gian khách đứng ở quầy.** Khách có thể rời đi khi hệ thống đã ghi nhận đơn. Muốn biết công việc phía sau mất bao lâu, phải nhìn thêm log Worker.

[01 · Issue](#issue) · [02 · Target](#target) · [03 · Solution](#solution) · [04 · Test lại](#test) · [Đọc lỗi nhanh](#debug)

<a id="issue"></a>

## 01 · Issue — Tại sao 3 khách cùng chờ 8 giây?

### Hình dung ở quầy thu ngân

**Một đơn** đi qua các bước theo thứ tự. Khách đặt mua → thu ngân A nhận đơn và trừ kho → A tự đi lấy đồ, kiểm size, đóng gói → A chờ gửi email xác nhận → A mới đưa phiếu cho khách.

Nếu cả cửa hàng chỉ có **một thu ngân và chỉ phục vụ từng người một**, khách tiếp theo phải đợi. Điều kiện ấy giải thích kịch bản nối đuôi. Trong TMF, lấy đồ và đóng gói chỉ là hình dung. Khi chờ email, Node.js vẫn có thể tiếp nhận đơn khác.

### Ánh xạ vào code · Baseline V1

**Client** bấm đặt hàng → **API** xử lý từng bước dưới đây trong cùng một request.

| Bước | TMF thực hiện | Dấu hiệu nhìn thấy |
| --- | --- | --- |
| 1 | [Nhận `POST /api/orders`](../../../../packages/server/src/routes/orderRoutes.js#L13), kiểm tra dữ liệu, giá và tồn kho theo size | Nút đặt hàng chuyển sang trạng thái đang xử lý |
| 2 | [Trừ kho và tạo Order](../../../../packages/server/src/controllers/orderController.js#L132-L165) trong MongoDB | Đơn mới có trạng thái `pending` |
| 3 | [Đổi sang `processing` và chờ Email Service](../../../../packages/server/src/controllers/orderController.js#L167-L176) | Đơn đã tồn tại, trình duyệt vẫn chờ phản hồi |
| 4 | Ghi `completed`, `emailSent`, `emailSentAt`, xóa giỏ nếu có rồi [trả HTTP 201](../../../../packages/server/src/controllers/orderController.js#L193-L197) | Client mới chuyển sang trang thành công |

**Hai chữ “pending” rất dễ nhầm.** Trong Network, `(pending)` nghĩa là trình duyệt đang đợi API. Trong MongoDB, `status: "pending"` là trạng thái nghiệp vụ của đơn. Ở Baseline, lúc trình duyệt còn chờ email, đơn thường đã là `processing`.

### Vì sao khách 1 ≈ khách 10 ≈ 8s?

[Email Service](../../../../packages/server/src/services/emailService.js#L3-L22) dùng `await sleep(delayMs)` với `setTimeout`. Trong lúc đơn 1 chờ bộ đếm 8 giây, Node.js có thể bắt đầu bộ đếm của đơn 2, 3… Mỗi request vẫn chờ email của chính nó. Các khoảng chờ có thể chồng lên nhau.

| Cùng bấm gần như một lúc | Khách 1 | Khách 2 | Khách 3 | Khách 10 |
| --- | ---: | ---: | ---: | ---: |
| Baseline, mỗi email chờ 8s, còn đủ năng lực xử lý | ≈ 8s | ≈ 8s | ≈ 8s | ≈ 8s |
| Giả sử chỉ cho chạy 1 đơn mỗi lần, mỗi đơn 8s | ≈ 8s | ≈ 16s | ≈ 24s | ≈ 80s |

> [!IMPORTANT]
> **Con số 10,2 giây đến từ đâu?** [Script tái hiện](../../../../packages/server/scripts/repro-issue2-no-queue.js#L98-L107) tạo riêng `/api/orders-serial-channel`. Nó nối cả hàm `createOrder` vào một chuỗi Promise. Mỗi đơn mất khoảng **1 giây** nên đơn cuối chờ 9 lượt rồi đến lượt mình. [Log gốc ghi 10.238 ms (≈ 10,24s)](../../../../docs/Issue_Solution/2_QUEUE_AND_WORKER/detail/ISSUE_2_1_NGHEN_CHECKOUT_KHI_DONG_KHACH.md#L124-L139). Website gọi `/api/orders` và không đi qua chuỗi này.

### Nếu tăng lên 10.000 khách?

Tớ hình dung có 10.000 việc cần làm bằng Chrome. Mở hết cửa sổ cùng lúc sẽ giữ rất nhiều RAM, kể cả lúc chờ trang tải. Ghi lại 10.000 việc rồi cho vài cửa sổ làm dần thì dễ kiểm soát hơn. Một request chờ timer nhẹ hơn rất nhiều so với một cửa sổ Chrome, nên ví dụ này chỉ minh họa **số việc đang hoạt động**.

Khả năng chịu tải còn tùy CPU, RAM, kết nối MongoDB, giới hạn dịch vụ email và lưu lượng mạng. Khi bật Queue, Redis cũng cần bộ nhớ để giữ việc chờ. Nếu API hoặc MongoDB nghẽn ngay ở bước nhận đơn, đưa email ra nền vẫn chưa giải quyết được chỗ nghẽn đó. Cần kiểm tra riêng trường hợp nhiều người cùng mua chiếc áo cuối cùng, vì Queue email không bảo vệ tồn kho.

<a id="target"></a>

## 02 · Target — Tách hai mốc thời gian

| Câu hỏi | Đo ở đâu? | Mục tiêu của bài này |
| --- | --- | --- |
| Khách mất bao lâu để nhận mã đơn? | Network → `POST /api/orders` → **Time** | Thử với một đơn, kỳ vọng dưới 1s khi bật Infra và hệ thống rảnh |
| Riêng việc gửi email mất bao lâu? | PM2 → `[Email Worker]` → `emailMs` | Vẫn khoảng 8.000 ms trong phép thử |
| Từ lúc nhận đơn đến khi email xong là bao lâu? | MongoDB → `emailSentAt − createdAt` | Khoảng 9s nếu không phải xếp hàng, lâu hơn nếu có việc chờ |

**Với đợt sale**, mục tiêu là nhận nhanh những đơn hợp lệ còn đủ hàng, trả đúng mã đơn và theo dõi được phần việc còn lại. Mốc 10.000 khách là giả định để thiết kế. Muốn công bố sức chịu tải cần kiểm thử riêng, đo thời gian phản hồi, tỷ lệ lỗi, tồn kho và lượng job tồn đọng.

<a id="solution"></a>

## 03 · Solution — Giao phiếu trước, xử lý việc phụ sau

```mermaid
sequenceDiagram
    participant C as Khách
    participant A as API
    participant D as MongoDB
    participant Q as Redis / BullMQ
    participant W as Workers
    C->>A: POST /api/orders
    A->>D: Trừ kho, lưu đơn và Outbox
    A->>Q: Thử thêm job xử lý đơn
    par Phản hồi cho khách
        A-->>C: HTTP 201 kèm mã đơn
    and Xử lý nền
        Q->>W: Order Worker nhận đơn
        W->>D: processing rồi completed
        W->>Q: Thêm job email
        Q->>W: Email Worker nhận việc
        W->>D: Ghi emailSent và emailSentAt
    end
```

**Thứ tự cần nhớ.** [API lưu đơn, ghi Outbox rồi thử đưa job vào Queue](../../../../packages/server/src/controllers/orderController.js#L145-L197) trước khi trả `201`. Worker có thể bắt đầu ngay khi nhận job, kể cả trước khi trình duyệt nhận được phản hồi. API không cần chờ Worker hoàn tất. Nếu thêm job báo lỗi, code ghi cảnh báo và [cron quét Outbox](../../../../packages/server/src/crons/outboxProcessor.js#L38-L73) có thể thử đưa việc vào lại.

### Ai làm bước nào?

| Thành phần | Việc thực hiện | Giới hạn hiện tại |
| --- | --- | --- |
| API | Kiểm tra đơn, trừ kho, lưu dữ liệu và tiếp nhận đơn | Các bước này vẫn tiêu tốn tài nguyên khi 10.000 khách đến |
| Queue | BullMQ dùng Redis để giữ job chờ xử lý | Có hai hàng đợi riêng cho đơn và email |
| [Order Worker](../../../../packages/server/src/workers/orderWorker.js#L21-L56) | Chuyển trạng thái, chờ giả lập 1s, đánh dấu `completed`, tạo job email | `concurrency: 1` cho mỗi Worker |
| [Email Worker](../../../../packages/server/src/workers/emailWorker.js#L23-L68) | Gọi Email Service, đo thời gian, lưu kết quả | `concurrency: 3` cho mỗi Worker |

Ví dụ **Chrome 1, 2, 3** chính là ba chỗ làm việc. Khi chỗ số 2 rảnh, nó nhận việc tiếp theo ngay, dù chỗ 1 và 3 chưa xong. Worker có thể chạy liên tục. Nếu có 10.000 **job email đã sẵn sàng** và một Email Worker có 3 chỗ, tối đa 3 job đang chạy và 9.997 job còn chờ lúc đầu.

**Chia bước và tăng số Worker là hai quyết định khác nhau.** Trong TMF, Order Worker tạo việc cho Email Worker. Nếu bổ sung một Email Worker nữa, cả hai cùng lấy việc từ hàng đợi email. Chúng không tự chia một email thành bước 1, 2, 3.

[TMF khởi chạy Worker cùng tiến trình Node.js với API](../../../../packages/server/src/index.js#L59-L69). Tất cả dùng CPU và RAM của VPS. Tăng số việc đồng thời có thể rút ngắn hàng chờ khi còn tài nguyên. Tăng quá mức có thể làm MongoDB hoặc dịch vụ email chậm hơn. Ví dụ, khi mỗi email mất 8s thì 3 chỗ chỉ xử lý được khoảng **22,5 email/phút** trong điều kiện lý tưởng. Order Worker mất 1s/đơn nên có thể tạo gần 60 việc/phút. Nếu đơn mới liên tục đến với tốc độ ấy, hàng chờ email vẫn tăng.

**Muốn nhanh hơn?** Nếu chỉ email bị dồn và dịch vụ gửi thư còn chịu được, tăng số chỗ xử lý email rồi đo lại. Nếu CPU đã đầy, kiểm tra tác vụ nặng hoặc tách Worker sang máy khác. Nếu khách còn chờ ở bước trừ kho, hãy đo truy vấn MongoDB trước.

### Mình đã sửa gì để so sánh công bằng?

Trước đây Email Worker chỉ in log nên có lần trang thành công hiện dưới 1s, terminal báo xong khoảng 2s dù đã đặt delay 8s. Sau khi sửa, [Baseline](../../../../packages/server/src/controllers/orderController.js#L167-L176) và [Email Worker](../../../../packages/server/src/workers/emailWorker.js#L37-L51) cùng gọi hàm sau.

```js
const mail = await sendOrderConfirmationEmail(targetOrder);
```

Worker ghi `START`, `DONE`, `emailMs` và lưu `emailSent`, `emailSentAt`. Nếu thấy đơn đã có `emailSent=true`, Worker bỏ qua và ghi `SKIP`.

> [!NOTE]
> Ở nhánh Async, `completed` có thể xuất hiện **trước** khi gửi email. [Dịch vụ email hiện chỉ giả lập](../../../../packages/server/src/services/emailService.js#L20-L44). `emailSent=true` xác nhận mô phỏng thành công. Muốn xác nhận thư đến hộp thư thật cần tích hợp dịch vụ gửi thư.

<a id="test"></a>

## 04 · Test sau khi sửa — Cùng một email 8 giây

**Câu cần chứng minh** · Khi bật Infra, khách nhận mã đơn trước khi email xong, dù Email Service vẫn mất khoảng 8 giây.

### A. Chuẩn bị hai cửa sổ

| Trình duyệt | SSH trên VPS thử nghiệm |
| --- | --- |
| F12 → Network → Fetch/XHR → bật **Keep log** hoặc **Preserve log**. Lọc `orders`. | Vào đúng tài khoản đang quản lý PM2. Với máy thực hành này, dùng `sudo -i` nếu cần chuyển sang root, rồi chạy `pm2 list`. |
| Chọn đúng **POST** khi có nhiều dòng `orders`. Cột Time cho biết tổng thời gian. Tab Timing cho biết phần chờ phản hồi. | Kiểm tra `tmf-api` đang `online`. Sau mỗi lần restart, theo dõi bằng `pm2 logs tmf-api --lines 0`. Màn hình trống lúc đầu là bình thường. |

Dùng môi trường và hàng tồn dành cho test. Mỗi lần mua tạo đơn và trừ kho thật trong database đang kết nối. Không chạy thử lỗi trên website có khách thật. Dùng **đơn mới** cho mỗi lần và ghi lại mã đơn. Nhiều tab ẩn danh có thể dùng chung giỏ hàng.

**Ghi lại cấu hình ban đầu** trước khi đổi. Trên máy thực hành, thư mục dự án là `/var/www/TMF_Official`. Thay `0` bằng ID của `tmf-api` nếu khác.

```bash
cd /var/www/TMF_Official
pm2 list
pm2 env 0 | grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE):'
grep -E '^(ENABLE_ASYNC_INFRA|ORDER_PROCESS_DELAY_MS|SIMULATE_EMAIL_ERROR|SANDBOX_MODE)=' .env
```

[TMF đọc `.env` ở thư mục gốc](../../../../packages/server/src/config/env.js#L5-L17). Biến đã có trong tiến trình có thể được ưu tiên hơn file. Nếu đã dùng `export` với PM2, thử hai lượt bằng cùng cách dưới đây. Thay đổi PM2 ảnh hưởng toàn bộ tiến trình và có thể còn hiệu lực sau khi đóng SSH. [Sandbox](../../../../packages/server/src/config/sandbox.js#L13-L25) phải là `false` để cho phép đặt hàng.

### B. Lượt 1 · Tắt Infra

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

1. Xác nhận `mode=baseline-v1`. Bấm **Xác nhận đặt hàng** một lần.
2. Khi trình duyệt vẫn hiện `(pending)`, nhìn nút **Đang xử lý đơn hàng…**. Nếu muốn đối chiếu MongoDB, mở SSH thứ hai và dùng truy vấn ở phần D với email test riêng.
3. Chờ `201`, ghi **Time** và mã đơn. Mong đợi khoảng 8s cộng thời gian xử lý khác. Gõ `Ctrl+C` ở cửa sổ log để ngừng xem log, Backend vẫn chạy.

### C. Lượt 2 · Bật Infra, giữ nguyên độ trễ

Giữ cùng môi trường, loại sản phẩm và số lượng. Đợi lượt trước kết thúc rồi chạy trong cùng phiên SSH.

```bash
export ENABLE_ASYNC_INFRA=true
export ORDER_PROCESS_DELAY_MS=8000
export SIMULATE_EMAIL_ERROR=false
pm2 restart tmf-api --update-env
```

Khi API đã sẵn sàng, chạy lại hai lệnh kiểm tra ở phần B. Xác nhận `mode=async-infra`. Đặt đơn mới và so mã ở trang thành công với mã trong log. **Đừng dừng xem log ngay khi thấy `201`.**

Ví dụ log minh họa đã rút gọn cho một đơn, các mốc thời gian tính từ lúc bấm mua.

```text
+0,1s   [API] Da day job vao queue cho don TMF-DEMO01
+0,1s   [Order Worker] Don TMF-DEMO01: pending → processing
+1,1s   [Order Worker] Don TMF-DEMO01: processing → completed
+1,1s   [Email Worker] TMF-DEMO01 job=12 attempt=1 START
+9,1s   [Email Worker] TMF-DEMO01 job=12 attempt=1 DONE emailMs=8002
```

### D. Kiểm tra cùng một đơn ở ba nơi

| Bằng chứng | Baseline | Async |
| --- | --- | --- |
| Network → POST `orders` | `201` sau khoảng 8s | `201` sớm hơn email, thường dưới 1s ở lượt đơn lẻ |
| MongoDB trong lúc chờ email | `processing`, `emailSent=false` | Có thể đã `completed` nhưng `emailSent=false` |
| Sau khi email xong | `emailSent=true`, có `emailSentAt` | Cùng kết quả, thêm log `DONE` với `emailMs≈8000` |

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

**Đạt** khi cùng mã đơn Async đã nhận `201` trong lúc email chưa xong, sau đó Worker có `DONE` khoảng 8.000 ms và MongoDB lưu kết quả. Chỉ thấy trang thành công nhanh thì chưa đủ để kết luận. [Trang thành công](../../../../packages/client/src/pages/SuccessPage.jsx#L14-L37) có thể giữ dữ liệu ban đầu và không tự cập nhật.

### E. Thử nhiều đơn và đọc lại số đo

Dùng ba phiên mua độc lập, chẳng hạn ba hồ sơ trình duyệt với ba email test. Đặt gần cùng lúc, ghi ba mã đơn. Ở Baseline, cả ba lượt chờ 8s có thể chồng lên nhau. Khi bật Infra, đối chiếu ba cặp `START/DONE` theo mã. Order Worker xử lý lần lượt, nhưng ba email có thể cùng đang chờ.

**Số đo của lần kiểm tra 10 đơn** · Đặt độ trễ email **1s**, chạy logic Node.js với MongoDB và hàng đợi mô phỏng trong bộ nhớ. Các số dưới đây giúp phân biệt ba cách xử lý, không dùng để ước lượng tốc độ VPS.

| Kịch bản | Khách 10 nhận phản hồi | Đơn 10 chuyển `completed` | Email 10 xong |
| --- | ---: | ---: | ---: |
| Baseline thông thường | 1,054s | 1,054s | 1,054s |
| Script ép tuần tự | 10,079s | 10,079s | 10,079s |
| Worker, đơn 1 chỗ và email 3 chỗ | 0,004s | 10,080s | 11,082s |

**Cách đọc dòng cuối** · Mã đơn đến sớm nhất, email lại xong muộn nhất. Order Worker mất khoảng 1s cho mỗi đơn, đến lượt đơn 10 mới đẩy email thứ 10. Tính riêng email còn thêm khoảng 1s.

### F. Thử lỗi nếu cần rồi hoàn tác

- **Thử Retry** trên môi trường test biệt lập. Giữ Infra bật, đổi `SIMULATE_EMAIL_ERROR=true`, restart với `--update-env`, tạo một đơn mới. [Email Queue](../../../../packages/server/src/queues/emailQueue.js#L5-L15) cho tối đa **3 lần thử tính cả lần đầu**, thời gian chờ tăng dần. Nếu giữ lỗi suốt 3 lần thì job thất bại, đơn có thể vẫn `completed` và `emailSent=false`.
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
| `403` hoặc `429` | Kiểm tra chế độ chỉ đọc và [giới hạn request theo IP](../../../../packages/server/src/middleware/rateLimiter.js#L5-L43). |
| Email đã `DONE`, trang vẫn “Chờ xử lý” | Đọc bản ghi mới theo mã đơn. Phân biệt dữ liệu lưu trong MongoDB với dữ liệu trang nhận lúc checkout. |
