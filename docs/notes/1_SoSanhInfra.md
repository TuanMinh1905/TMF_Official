# So sánh Infra · Local và doanh nghiệp

## My Keywords

<!-- Phần ghi chú cá nhân. Chỉ người học tự điền và chỉnh sửa. -->

| Keyword | Cách tớ hiểu |
| --- | --- |
| Structure |  |
| Infrastructure |  |
| Architecture |  |
| Environment |  |
| Sandbox |  |
| Deployment |  |
| Public |  |
| Local · Production |  |

## Detail

<details>
<summary><strong>Tổng quan · Phân biệt các khái niệm</strong></summary>

**Cùng một website TMF, điều gì thay đổi khi bắt đầu nhận đơn thật?** Khi thử trên laptop, mình có thể dừng server để sửa lỗi. Khi có khách đang thanh toán, mình cần biết đơn đã được lưu chưa, ai sẽ xử lý phần còn lại và làm sao cập nhật website mà khách vẫn mua được hàng.

| Khái niệm | Câu hỏi cần trả lời | Ví dụ trong TMF |
| --- | --- | --- |
| **Structure** · Cấu trúc | Mã nguồn được sắp xếp ở đâu? | Thư mục `packages/client` chứa giao diện, `packages/server` chứa backend. |
| **Infrastructure** · Hạ tầng | Ứng dụng dùng tài nguyên nào để chạy? | Laptop, mạng, ổ đĩa, MongoDB và Redis. |
| **Architecture** · Kiến trúc | Các phần của ứng dụng phối hợp ra sao? | API lưu đơn, hàng đợi nhận việc, worker xử lý tiếp. |
| **Environment** · Môi trường | Phiên bản này đang kết nối với dữ liệu nào? | Bản thử nghiệm dùng dữ liệu mẫu, bản vận hành dùng dữ liệu thật. |
| **Sandbox** · Môi trường thử nghiệm cách ly | Có thể thử đặt hàng mà không ảnh hưởng khách thật không? | Dùng database, hàng đợi và dịch vụ gửi thư riêng cho thử nghiệm. |
| **Deployment** · Triển khai | Đưa phiên bản nào lên môi trường nào? | Triển khai bản sửa lỗi đặt hàng lên máy chủ thử nghiệm. |
| **Public** · Truy cập công khai | Ai có thể truy cập từ Internet? | Khách mở được trang bán hàng. Database vẫn có thể nằm trong mạng riêng. |

> **Cách đọc ba bảng** · Local là nơi lập trình viên chạy thử. Hai cột doanh nghiệp minh họa cách vận hành khi có khách thật ở hai quy mô. Lập trình viên ở cả hai loại doanh nghiệp vẫn dùng Local. Công nghệ được chọn theo tải, rủi ro và chi phí.

</details>

<details>
<summary><strong>A. Infrastructure – Hạ tầng</strong></summary>

**Nếu tắt laptop, khách còn mua được hàng không?** Điều này phụ thuộc vào nơi chạy website, API và các dịch vụ mà chúng cần.

| Thành phần | Local cơ bản | Doanh nghiệp nhỏ | Doanh nghiệp lớn |
| --- | --- | --- | --- |
| Máy chủ | Laptop cá nhân | Một VPS hoặc dịch vụ chạy ứng dụng | Nhiều máy chủ để dự phòng và chia tải |
| CPU và RAM | Dùng chung với ứng dụng trên máy | Chọn cấu hình theo nhu cầu | Có thể tự tăng hoặc giảm số máy theo tải |
| Hệ điều hành | Windows, macOS hoặc Linux | Thường dùng Linux trên máy chủ | Thường chuẩn hóa môi trường Linux |
| Database | MongoDB trên máy | Database có sao lưu tự động | Nhiều bản sao, có cơ chế chuyển sang máy dự phòng |
| Cache · Bộ nhớ đệm | Có thể chưa cần | Lưu tạm dữ liệu được đọc nhiều | Chia tải và dự phòng cho cache khi cần |
| Ảnh sản phẩm | File trong dự án | Kho lưu trữ tệp trên cloud | Kho lưu trữ kết hợp CDN để phục vụ ảnh gần người xem |
| Mạng | Truy cập qua `localhost` | Mở HTTPS cho khách, giới hạn truy cập database | Tách mạng công khai và mạng nội bộ theo dịch vụ |
| Địa chỉ web | `localhost:3000` | Tên miền cửa hàng | Có thể tách địa chỉ web, API và ảnh |
| Container | Docker Compose trên laptop | Docker hoặc nền tảng quản lý container | Có thể dùng Kubernetes để điều phối nhiều container |
| Cân bằng tải | Gọi trực tiếp một API | Thêm khi chạy nhiều bản API | Chia yêu cầu cho các máy còn khỏe |
| Sao lưu | Tạo lại dữ liệu mẫu khi cần | Sao lưu định kỳ và thử khôi phục | Đặt mục tiêu khôi phục, diễn tập sự cố và lưu bản sao ở nơi khác |

Khi toàn bộ hệ thống chạy trên laptop, tắt máy sẽ khiến khách mất kết nối. Nếu đã triển khai website, API và các dịch vụ liên quan trên máy chủ độc lập, khách vẫn có thể mua hàng khi laptop của mình tắt.

</details>

<details>
<summary><strong>B. Architecture – Kiến trúc phần mềm</strong></summary>

**Khách bấm “Đặt hàng” có phải chờ gửi email xong không?** Cùng một laptop có thể chạy cả hai cách xử lý dưới đây.

| Thành phần | Local cơ bản | Doanh nghiệp nhỏ | Doanh nghiệp lớn |
| --- | --- | --- | --- |
| Frontend | Một ứng dụng React | Website bán hàng và trang quản trị | Có thể tách ứng dụng theo nhóm người dùng |
| Backend | Một tiến trình Node.js | Một hoặc vài bản API | Nhiều bản API và dịch vụ tùy theo tải |
| Tổ chức mã nguồn | Một ứng dụng chung (monolith) | Chia module theo sản phẩm, giỏ hàng, đơn hàng | Giữ các module chung hoặc tách dịch vụ cần vận hành độc lập |
| Xử lý yêu cầu | API có thể chờ gửi email | Chuyển việc gửi email sang chạy nền | Tách các bước cần phản hồi ngay khỏi tác vụ có thể chờ |
| Queue · Hàng đợi | Có thể chưa dùng | BullMQ giữ việc cần xử lý | Chia hàng đợi theo loại việc và mức ưu tiên |
| Worker · Thành phần xử lý việc nền | Có thể chạy cùng API | Worker lấy việc từ hàng đợi | Tăng riêng số worker khi việc tồn đọng |
| Cron job · Việc định kỳ | Hẹn giờ trong ứng dụng | Lên lịch quét đơn quá hạn | Phối hợp nhiều máy để tránh xử lý trùng một đợt |
| Outbox · Nơi ghi sự kiện chờ gửi | Có thể chưa dùng | Ghi sự kiện cần phát sau khi tạo đơn | Ghi đơn và sự kiện trong cùng giao dịch, xử lý an toàn khi nhận lặp |
| API Gateway · Cổng API | Frontend gọi thẳng API | Có thể dùng máy chủ trung gian để định tuyến | Quản lý định tuyến, xác thực và giới hạn lượt gọi cho nhiều dịch vụ |
| Nhất quán dữ liệu | Thử với vài đơn mẫu | Cập nhật tồn kho có điều kiện, dùng giao dịch khi cần | Ngăn tạo đơn trùng khi thử lại, phối hợp thay đổi giữa các dịch vụ |



Xem thêm [Order Worker](../../packages/server/src/workers/orderWorker.js), [Email Worker](../../packages/server/src/workers/emailWorker.js) và [Outbox Processor](../../packages/server/src/crons/outboxProcessor.js).

</details>

<details>
<summary><strong>C. Môi trường và triển khai</strong></summary>

**Muốn thử lỗi đặt hàng mà không đụng đến đơn thật thì cần tách những gì?** Hãy kiểm tra cả database, hàng đợi và dịch vụ bên ngoài mà bản thử nghiệm đang kết nối.

| Thành phần | Local cơ bản | Doanh nghiệp nhỏ | Doanh nghiệp lớn |
| --- | --- | --- | --- |
| Development · Phát triển | Chạy và sửa code trên laptop | Local và máy chủ thử chung | Có thể tạo môi trường riêng cho từng nhánh code |
| Sandbox · Thử nghiệm cách ly | Dữ liệu mẫu, dịch vụ giả lập | Database thử và tài khoản thanh toán thử | Tách dữ liệu, hàng đợi, quyền truy cập và dịch vụ tích hợp |
| Staging · Kiểm tra trước phát hành | Có thể chưa có | Một bản để kiểm tra trước khi đưa lên web thật | Mô phỏng cấu hình Production và kiểm thử tích hợp |
| Production · Vận hành thật | Chưa phục vụ khách thật | Website nhận đơn thật | Hệ thống phục vụ khách, có dự phòng và giám sát |
| Deploy · Triển khai | Chạy thử bằng lệnh trên máy | Đưa bản đã kiểm tra lên máy chủ | CI/CD tự động kiểm tra, đóng gói và triển khai theo quy trình |
| Cập nhật phiên bản | Lưu file, chạy lại ứng dụng | Phát hành phiên bản đã chọn | Thay lần lượt từng bản chạy hoặc cho một nhóm nhỏ dùng trước |
| Rollback · Quay lại bản cũ | Chạy lại phiên bản trước | Triển khai lại bản ổn định | Có thể tự động quay lại khi tỷ lệ lỗi tăng, kiểm tra tương thích dữ liệu |
| Cấu hình và bí mật | File `.env` riêng trên máy | Biến môi trường riêng cho từng môi trường | Kho bí mật tập trung, giới hạn quyền đọc theo dịch vụ |



Để thử cả quá trình thanh toán, dùng tài khoản thanh toán thử, dữ liệu khách hàng giả lập, email giả lập và cấu hình kết nối dành riêng cho môi trường thử nghiệm.

</details>

<details>
<summary><strong>D. Đối chiếu với mã nguồn TMF</strong></summary>

### Hạ tầng

[Docker Compose](../../docker-compose.yml) chạy MongoDB và Redis trên máy. MongoDB lưu dữ liệu trong volume `mongo-data`. Volume giúp dữ liệu tồn tại khi tạo lại container, nhưng nếu ổ đĩa hỏng thì vẫn cần bản sao lưu riêng. [BullMQ dùng Redis](../../packages/server/src/queues/orderQueue.js) để lưu hàng đợi xử lý đơn. Thấy Redis trong dự án chưa đủ để kết luận website đang cache sản phẩm.

### Xử lý đơn hàng

Xem [hai nhánh xử lý đơn](../../packages/server/src/controllers/orderController.js#L167-L197) và [nơi khởi động worker](../../packages/server/src/index.js#L59-L82).

- **`baseline-v1`** · API chờ hàm gửi email giả lập trả kết quả rồi mới hoàn tất đơn và phản hồi. Nếu hàm chờ 2 giây, khách cũng phải chờ thêm khoảng 2 giây.
- **`async-infra`** · API ghi sự kiện `ORDER_CREATED` vào Outbox rồi thử thêm việc vào BullMQ. API có thể phản hồi trước khi worker xử lý xong. Trong TMF, worker được nạp cùng tiến trình với API.

**Điểm cần nhớ** · TMF đang ghi đơn và bản ghi Outbox ở hai bước riêng. Nếu server dừng giữa hai lần ghi, đơn có thể đã tồn tại nhưng thiếu sự kiện. Transactional Outbox giải quyết rủi ro này bằng cách ghi cả hai trong cùng một giao dịch. Xem thêm [7 phần đang giả lập trong TMF](./0_Mocking.md).

### Sandbox

Khi bật `SANDBOX_MODE=true`, [middleware Sandbox](../../packages/server/src/config/sandbox.js) chỉ cho yêu cầu `GET` đi tiếp. Yêu cầu đặt hàng `POST /api/orders` bị chặn với mã `403`. Cờ này không tự tạo database hay hàng đợi riêng. Muốn **thử tạo đơn thành công**, cần môi trường cho phép ghi vào dữ liệu thử và dùng dịch vụ thử tương ứng.

**Tự kiểm tra trên máy** · Khi backend chạy ở cổng mặc định, mở [GET /api/health](http://localhost:5000/api/health) và đọc hai trường trong [phản hồi của server](../../packages/server/src/index.js#L29-L43).

- `mode` cho biết đơn đi theo nhánh `baseline-v1` hay `async-infra`.
- `sandbox` cho biết chế độ hạn chế yêu cầu đang bật hay tắt.

Cả hai trường đều có thể kiểm tra ngay trên laptop. Muốn biết website đã công khai hay chưa, cần xem thêm cấu hình mạng và quyền truy cập.

</details>

<details>
<summary><strong>E. Sơ đồ đặt hàng và triển khai</strong></summary>

### Đặt hàng đồng bộ

```mermaid
flowchart TD
    A["Khách đặt hàng"] --> B["API lưu đơn"]
    B --> C["Chờ hàm gửi email"]
    C --> D["Cập nhật đơn"]
    D --> E["Phản hồi khách"]
```

Nếu hàm gửi email mất 5 giây, khách phải chờ thêm khoảng 5 giây.

### Đặt hàng bất đồng bộ trong TMF

```mermaid
flowchart TD
    A["API lưu đơn"] --> B["Ghi sự kiện Outbox"]
    B --> C["Thử thêm việc vào Queue"]
    C --> D["Phản hồi khách"]
    C -->|Thêm thành công| E["Order Worker xử lý đơn"]
    E --> F["Đưa việc gửi thư vào Queue"]
    F --> G["Email Worker giả lập gửi thư"]
```

API có thể trả kết quả trước khi worker làm xong. Cả hai chế độ trong TMF đều đang giả lập việc gửi thư.

### Ví dụ quy trình triển khai

```mermaid
flowchart TD
    A["Local"] --> B["GitHub"]
    B --> C["Kiểm thử tự động"]
    C --> D["Development"]
    D --> E["Staging"]
    E --> F["Production"]
    D --> G["Sandbox riêng"]
```

Sandbox có thể vận hành độc lập với quy trình phát hành. Đây là ví dụ để học, không mô tả một hệ thống triển khai đã được cài đặt sẵn trong TMF.

</details>
