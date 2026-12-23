# 2.1 · Queue & Worker — Khách chờ gì?

[Xem bản Detail](./detail/2_1_Queue_Worker.md)

| Keyword | Cách tớ nhớ |
| --- | --- |
| **Issue** | Thu ngân giữ khách ở quầy để chờ email. |
| Baseline | 10 đơn cùng lúc, đủ tài nguyên → khách 1 ≈ khách 10 ≈ 8s. |
| Bẫy 10,2s | Script ép từng đơn chạy nối đuôi, 1s/đơn. |
| **Target** | Khách nhận mã đơn sớm. Email xong lúc nào đo riêng. |
| **Solution** | Trừ kho → lưu đơn + Outbox → thử đưa vào Queue → `201`. |
| Queue | Ghi 10.000 việc cần làm, đâu cần mở 10.000 Chrome. |
| Worker | Order xử lý 1 đơn/lượt · Email xử lý tối đa 3 thư cùng lúc. |
| Đánh đổi | Ít việc chạy cùng lúc → nhẹ tải hơn, hàng chờ có thể dài hơn. |
| **Test A/B** | Giữ email 8s · chỉ đổi `ENABLE_ASYNC_INFRA` · dùng đơn mới. |
| Đối chiếu | Cùng mã đơn · Network `orders` ↔ PM2 `emailMs` ↔ MongoDB `emailSentAt`. |
