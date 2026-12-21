# 6 Keyword Backend cần học (TMF) — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/0_KEYWORDS_LEARNING.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Baseline V1 | Bản E-commerce hoàn chỉnh chạy đồng bộ với MongoDB (Auth, kho theo size, giỏ DB, checkout, admin) làm mốc đối chiếu trước khi thêm infra. |
| Infrastructure (Infra) | Dùng Docker Compose + `.env` dựng đồng bộ MongoDB, Redis và các công cụ dev chỉ bằng 1 lệnh. |
| Cron Job | Tác vụ chạy tự động định kỳ theo lịch (quét giỏ hàng bỏ quên, tạo báo cáo ngày, quét Outbox). |
| Worker | Tiến trình chạy nền lấy việc từ Queue ra xử lý (Order Worker, Email Worker) để không chặn API chính. |
| Queue (BullMQ + Redis) | Hàng đợi lưu job bất đồng bộ trong Redis, có retry tự động khi lỗi và giữ job không mất khi crash. |
| Outbox Pattern | Ghi sự kiện vào bảng `Outbox` cùng lúc tạo đơn, rồi Outbox Relay quét đẩy lại vào Queue để không bao giờ thất lạc job khi Redis sập. |
| Sandbox | Môi trường test tách biệt (Docker profile, dữ liệu test, chế độ sandbox) để thử nghiệm mà không ảnh hưởng dữ liệu thật. |

## Ghi chú nhanh của tớ

- 
