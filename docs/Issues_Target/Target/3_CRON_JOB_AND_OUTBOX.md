# Cron Job & Outbox — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/3_CRON_JOB_AND_OUTBOX.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Outbox Pattern | Ghi sự kiện `ORDER_CREATED` vào MongoDB làm sổ dự phòng song song lúc tạo đơn để chống mất việc khi Redis lỗi. |
| Outbox Processor | Quét bảng `Outbox` có `status: pending` mỗi 30s để đẩy lại job vào Queue rồi đánh dấu `sent`. |
| Abandoned Cart Cron | Quét mỗi 60s tìm giỏ còn hàng nhưng bỏ quên quá 30 phút, kiểm tra trùng rồi ghi sự kiện `CART_ABANDONED` vào Outbox. |
| Daily Report Cron | Chạy định kỳ (2 phút/lần bản demo) đẩy job vào `daily-report` queue để tổng hợp doanh thu và đơn hàng. |
| Report Queue · Report Worker | Hàng đợi và worker riêng (concurrency 1) thực hiện tổng hợp báo cáo ngày chạy nền không làm chậm API. |
| Chống overlap (isScanning) | Cờ khóa trong mỗi cron đảm bảo lượt quét trước chưa xong thì lượt sau tự bỏ qua, tránh chạy chồng. |
| Phục hồi khi Redis sập | Redis sập thì API vẫn tạo đơn + lưu Outbox `pending`; khi Redis sống lại, Outbox Processor tự cứu đơn kẹt trong vòng 30s. |

## Ghi chú nhanh của tớ

- 
