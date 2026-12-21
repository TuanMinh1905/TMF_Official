# TMF Official · 7 phần đang giả lập (Mocking) — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/0_Mocking.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Mocking | Giả lập hành vi (gửi mail, delay, lỗi SMTP, nhãn UI) để test mà không cần dịch vụ thật; check chế độ qua `GET /api/health`. |
| Baseline V1 | Chế độ đồng bộ (`ENABLE_ASYNC_INFRA=false`): API tự trừ kho, chờ `emailService` xong rồi mới trả `201`. |
| Email Service · SMTP | In nội dung thư ra terminal và trả `sent: true`; hỗ trợ `ORDER_PROCESS_DELAY_MS` (mặc định 250ms) và `SIMULATE_EMAIL_ERROR=true` (trả HTTP 500). |
| Async Infra | Chế độ bất đồng bộ (`ENABLE_ASYNC_INFRA=true`): API lưu đơn + ghi Outbox + đẩy job BullMQ rồi trả khách ngay. |
| Order Worker | Chờ cố định 1000ms (không đọc `ORDER_PROCESS_DELAY_MS`), đổi đơn `processing → completed` rồi đẩy job sang Email Queue. |
| Email Worker | Tự in log `[Email Worker]` và trả `sent: true` trên job, không gọi `emailService` và không cập nhật `Order.emailSent`. |
| Cron Job · Outbox | Abandoned Cart cron (60s) ghi sự kiện `CART_ABANDONED`, Outbox Processor (30s) chỉ log và đánh dấu `sent` (chưa gửi mail thật); nhãn "Đang chạy" ở `SystemPanel` là text tĩnh. |
| Seed · Fallback | 8 sản phẩm seed ghi vào MongoDB (`npm run seed` xóa tạo lại); 8 sản phẩm fallback (`f1`–`f8`) hiện khi gọi API lỗi; bảng size & SVG là minh họa. |

## Ghi chú nhanh của tớ

- 
