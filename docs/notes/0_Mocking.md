# TMF Official · 7 phần đang giả lập (Mocking)

## My Keywords

<!-- Phần ghi chú cá nhân. Chỉ người học tự điền và chỉnh sửa. -->

| Keyword | Cách tớ hiểu |
| --- | --- |
| Mocking |  |
| Baseline V1 |  |
| Email Service · SMTP |  |
| Async Infra |  |
| Order Worker |  |
| Email Worker |  |
| Cron Job · Outbox |  |
| Seed · Fallback |  |

## Detail

<details>
<summary><strong>Xác định chế độ trước khi test</strong></summary>

**Đơn có `emailSent: true` thì khách đã nhận thư chưa?** Trong Baseline V1, server lưu đơn vào MongoDB và in nội dung thư ra terminal. Giá trị `true` do chính hàm giả lập trả về. Cả hai chế độ hiện đều chưa gửi thư qua nhà cung cấp email.

Gọi [`GET /api/health`](../../packages/server/src/index.js#L29-L43) trên server đang chạy. Đọc trường `mode`, sau đó chọn nhóm bên dưới.

| `mode` | Đường đi của đơn | Xem mục |
| --- | --- | --- |
| `baseline-v1` | API chờ Email Service rồi mới phản hồi khi thành công. | 01–03, 07 |
| `async-infra` | API ghi Outbox và thử đưa đơn vào hàng đợi. Worker xử lý riêng. | 04–07 |

[Biến cấu hình](../../packages/server/src/config/env.js#L15-L17) · [Hai nhánh của API đặt hàng](../../packages/server/src/controllers/orderController.js#L167-L197) · [Điều kiện khởi động worker và cron](../../packages/server/src/index.js#L59-L82)

</details>

<details>
<summary><strong>Baseline V1 · Xử lý ngay trong yêu cầu đặt hàng</strong></summary>

### 01 · Email xác nhận đơn

> [!NOTE]
> **Giả lập** — `sendOrderConfirmationEmail()` định dạng nội dung, in ra terminal rồi trả về `{ sent: true, sentAt: new Date() }`.
>
> **Chạy thật** — API lưu `completed`, `emailSent` và `emailSentAt` vào đơn trong MongoDB.
>
> **Cách nhận biết** — Đặt một đơn thử và tìm mã đơn dưới dòng `[Email Service]`. Mốc thời gian lưu trên đơn là lúc hàm trả kết quả.
>
> [In nội dung và trả kết quả](../../packages/server/src/services/emailService.js#L24-L44) · [Ghi vào đơn](../../packages/server/src/controllers/orderController.js#L167-L176) · [Giá trị ban đầu](../../packages/server/src/models/Order.js#L38-L44)

### 02 · Thời gian chờ gửi email

> [!NOTE]
> **Giả lập** — `ORDER_PROCESS_DELAY_MS` điều khiển thời gian chờ bằng `setTimeout`. Khi không đặt biến, giá trị mặc định là 250 ms.
>
> **Chạy thật** — Request hiện tại chờ hàm hoàn tất. Trong lúc chờ, Node.js vẫn có thể xử lý request khác.
>
> **Cách nhận biết** — Trên máy test, lần lượt đặt giá trị `0` và `1000`, khởi động lại server sau mỗi lần đổi. So sánh thời gian của `POST /api/orders` trong Network. Chênh lệch dự kiến khoảng một giây nếu các điều kiện khác tương đương.
>
> [Hàm chờ](../../packages/server/src/services/emailService.js#L3) · [Đọc độ trễ](../../packages/server/src/services/emailService.js#L10-L18) · [Điểm API chờ](../../packages/server/src/controllers/orderController.js#L169-L173)

### 03 · Lỗi SMTP

> [!WARNING]
> **Giả lập** — Khi `SIMULATE_EMAIL_ERROR=true`, hàm tự ném lỗi sau khoảng chờ. Chuỗi `503 Service Unavailable` nằm trong thông báo. Middleware mặc định trả **HTTP 500** vì lỗi này không có thuộc tính `status`.
>
> **Chạy thật** — Tới thời điểm lỗi, server đã trừ kho, tạo đơn và lưu trạng thái `processing`. Lỗi xảy ra trước khi đánh dấu hoàn tất và xóa giỏ.
>
> **Cách nhận biết** — Đối chiếu cả HTTP status, trạng thái đơn và tồn kho trước khi thử đặt lại. Tắt biến mô phỏng sau khi test. Email Worker ở mục 05 không đọc biến này.
>
> [Nơi tạo lỗi](../../packages/server/src/services/emailService.js#L20-L22) · [Trừ kho và lưu đơn](../../packages/server/src/controllers/orderController.js#L132-L172) · [Xử lý lỗi](../../packages/server/src/middleware/errorHandler.js#L1-L7) · [Bước xóa giỏ](../../packages/server/src/controllers/orderController.js#L193-L200)

</details>

<details>
<summary><strong>Async Infra · Xử lý nền</strong></summary>

### 04 · Công việc trong Order Worker

> [!NOTE]
> **Giả lập** — Worker chờ cố định 1.000 ms để tượng trưng cho bước kiểm tra và xử lý nghiệp vụ. Đổi `ORDER_PROCESS_DELAY_MS` không làm thay đổi khoảng chờ này.
>
> **Chạy thật** — API đã xử lý tồn kho. Worker đọc đơn, lưu `processing`, chờ, lưu `completed` rồi thêm job gửi email vào BullMQ.
>
> **Cách nhận biết** — Theo dõi cùng mã đơn trong log `[Order Worker]`. Đơn có thể hiện `completed` trước khi job email được tạo.
>
> [Tồn kho tại API](../../packages/server/src/controllers/orderController.js#L101-L140) · [Đoạn chờ và lưu trạng thái](../../packages/server/src/workers/orderWorker.js#L15-L32) · [Đưa email vào hàng đợi](../../packages/server/src/workers/orderWorker.js#L34-L49)

### 05 · Email Worker

> [!NOTE]
> **Giả lập** — Worker tự định dạng thư, in `[Email Worker]` và trả `sent: true`. Hàm này không gọi Email Service ở mục 01.
>
> **Chạy thật** — BullMQ nhận và xử lý job trên queue `email-notification`. Kết quả trả về thuộc về job. Worker này không cập nhật `Order.emailSent`.
>
> **Cách nhận biết** — Nếu log báo “Đã gửi” nhưng trường `emailSent` của đơn vẫn là `false`, kiểm tra xem server đang chạy chế độ nào.
>
> [Nhận job](../../packages/server/src/workers/emailWorker.js#L1-L9) · [In thư và trả kết quả](../../packages/server/src/workers/emailWorker.js#L19-L31) · [Log khi job hoàn tất](../../packages/server/src/workers/emailWorker.js#L38-L40)

### 06 · Nhắc khách bỏ quên giỏ hàng

> [!NOTE]
> **Giả lập** — Với sự kiện `CART_ABANDONED`, Outbox Processor ghi log và lưu `sent`. Nhánh này chưa tạo job email hay gửi thông báo cho khách.
>
> **Chạy thật** — Cron quét mỗi 60 giây, mặc định tìm giỏ còn sản phẩm và không cập nhật quá 30 phút. Cron kiểm tra trùng rồi ghi sự kiện vào MongoDB. Outbox Processor quét mỗi 30 giây.
>
> **Cách nhận biết** — Theo dõi một giỏ thử theo `sessionId`. Trạng thái `sent` ở đây chỉ xác nhận processor đã xử lý bản ghi.
>
> [Chu kỳ và ngưỡng](../../packages/server/src/crons/abandonedCartCron.js#L4-L6) · [Tạo sự kiện](../../packages/server/src/crons/abandonedCartCron.js#L28-L56) · [Chu kỳ Outbox](../../packages/server/src/crons/outboxProcessor.js#L6) · [Nhánh nhắc giỏ](../../packages/server/src/crons/outboxProcessor.js#L74-L83)

</details>

<details>
<summary><strong>Admin · Dùng cho cả hai chế độ</strong></summary>

### 07 · Nhãn “Đang chạy” của Cron Jobs

> [!IMPORTANT]
> **Giả lập** — `SystemPanel` ghi sẵn nhãn “Đang chạy” cho cả ba cron. Danh sách queue, số job chạy đồng thời và thông tin retry cũng là cấu hình hiển thị tĩnh.
>
> **Chạy thật** — Backend trả trạng thái cron của tiến trình hiện tại qua `/api/health`. Bảng Outbox trên giao diện nhận dữ liệu riêng qua prop `outbox`.
>
> **Cách nhận biết** — Ở Baseline V1, so sánh nhãn xanh với `crons: null`. Ở Async Infra, kiểm tra `running`, `lastRunAt` và `lastWarning` qua nhiều chu kỳ để biết tác vụ có thực sự chạy hay gặp lỗi.
>
> [Nhãn cố định](../../packages/client/src/components/admin/SystemPanel.jsx#L3-L25) · [Mô tả queue](../../packages/client/src/components/admin/SystemPanel.jsx#L27-L49) · [Chỗ hiển thị](../../packages/client/src/components/admin/SystemPanel.jsx#L183-L198) · [Dữ liệu Outbox](../../packages/client/src/components/admin/SystemPanel.jsx#L97-L110) · [Trạng thái backend](../../packages/server/src/index.js#L29-L42)

</details>

<details>
<summary><strong>Dữ liệu mẫu và hình minh họa</strong></summary>

| Thành phần | Cách phân biệt khi kiểm tra |
| --- | --- |
| [8 sản phẩm dự phòng](../../packages/client/src/data/products.js#L1-L10) | Khi [tải danh mục gặp lỗi](../../packages/client/src/store/productStore.js#L23-L32), giao diện có thể vẫn hiện sản phẩm với ID `f1` đến `f8`. Kiểm tra phản hồi `GET /api/products` trước khi kết luận API hoạt động. |
| [8 sản phẩm seed](../../packages/server/seed/products.js#L7-L114) | Đây là dữ liệu mẫu được ghi vào MongoDB. [Script seed](../../packages/server/seed/products.js#L118-L121) xóa toàn bộ sản phẩm hiện có trước khi tạo lại. Chỉ dùng với database thử nghiệm. |
| [Bảng kích thước](../../packages/client/src/pages/ProductPage.jsx#L196-L206) | Số đo được tính theo vị trí size S–XL. Ví dụ M luôn hiện ngang 53 cm, dài 67 cm. [Tồn kho từng size](../../packages/client/src/pages/ProductPage.jsx#L55-L59) được đọc riêng từ sản phẩm. |
| [Hình sản phẩm](../../packages/client/src/pages/ProductPage.jsx#L85-L99) | [GarmentSVG](../../packages/client/src/components/svg/GarmentSVG.jsx#L39-L69) vẽ hình theo dáng và màu. Đây là hình minh họa. |

</details>

<details>
<summary><strong>Ba kịch bản chủ động tạo lỗi trong Issue 2</strong></summary>

**Chỉ dùng database test riêng.** Script kết nối MongoDB, ghi đơn, thay đổi tồn kho rồi [dọn đơn có tiền tố email `repro-v1-` và đặt lại tồn kho](../../packages/server/scripts/repro-issue2-no-queue.js#L321-L333). Đặt `ENABLE_ASYNC_INFRA=false` trước khi chạy và chuẩn bị sản phẩm có ít nhất 12 chiếc size M. Từ thư mục gốc, chạy từng lệnh riêng.

| Bài thực hành | Lệnh | Điều cần quan sát |
| --- | --- | --- |
| 2.1 · Nghẽn checkout | `node packages/server/scripts/repro-issue2-no-queue.js --case=1` | [Route thử nghiệm](../../packages/server/scripts/repro-issue2-no-queue.js#L98-L107) ép 10 yêu cầu đi lần lượt qua một chuỗi Promise. Thời gian tăng dần phản ánh giới hạn do bài test đặt ra. Không thể suy ra API thông thường luôn xử lý tuần tự. |
| 2.2 · Email lỗi | `node packages/server/scripts/repro-issue2-no-queue.js --case=2` | [Bật lỗi SMTP và đọc lại DB](../../packages/server/scripts/repro-issue2-no-queue.js#L195-L225). So sánh HTTP 500 với đơn đã tồn tại và kho đã giảm. |
| 2.3 · Server dừng giữa chừng | `node packages/server/scripts/repro-issue2-no-queue.js --case=3` | [Script dừng tiến trình con bằng SIGKILL](../../packages/server/scripts/repro-issue2-no-queue.js#L279-L289), sau đó [đọc lại đơn](../../packages/server/scripts/repro-issue2-no-queue.js#L312-L318). Phân biệt đơn còn trong DB nhưng kẹt ở `processing` với đơn bị xóa. |

**Bài kiểm tra nhanh nhất** — Bắt đầu từ mục 07. Chỉ cần mở Admin và gọi `GET /api/health` là có thể đối chiếu nhãn giao diện với trạng thái backend mà không tạo đơn hay thay đổi tồn kho.

</details>
