# Queue & Worker — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/2_QUEUE_AND_WORKER.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Xử lý đồng bộ (Baseline V1) | Thu ngân tự làm từ A–Z trong 1 HTTP request → đông khách bị nghẽn tuyến tính, lỗi email kéo sập đặt hàng, crash là kẹt đơn. |
| Queue (Redis · BullMQ) | "Bảng dán phiếu" lưu danh sách job trên Redis giúp API dán phiếu xong trả `201` ngay cho khách. |
| Job | Object JSON nhỏ chứa thông tin việc cần làm (ví dụ `{ orderId }`) được đẩy vào Queue bằng `orderQueue.add()`. |
| Order Worker | Tự động lấy job từ `order-processing` (concurrency 1) để xử lý đơn `pending → processing → completed` rồi đẩy tiếp sang Email Queue. |
| Email Worker | Lấy job từ `email-notification` (concurrency 3) để gửi email xác nhận song song, tách biệt hoàn toàn với luồng đặt hàng. |
| Retry · Exponential Backoff | Job lỗi tự thử lại tối đa 3 lần với thời gian chờ tăng dần thay vì thất bại luôn. |
| Persistence (Job không mất khi crash) | Job nằm trong Redis nên server sập giữa chừng rồi bật lại, Worker vẫn nhận tiếp job để xử lý nốt. |

## Ghi chú nhanh của tớ

- 
