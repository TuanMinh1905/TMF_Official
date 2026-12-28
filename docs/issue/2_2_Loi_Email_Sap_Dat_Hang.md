# 2.2 · Lỗi Email/SMTP làm sập Đặt hàng

[Xem bản Detail](./detail/2_2_Loi_Email_Sap_Dat_Hang.md)

| Keyword | Ý tớ |
| --- | --- |
| 1. Issue | Thu ngân A tự gửi email, SMTP chết `503` kéo sập luôn luồng đặt hàng (`HTTP 500`) |
| Coupling | Dịch vụ phụ lỗi làm đổ luôn nghiệp vụ chính dù đơn đã tạo xong |
| Lệch kho · Đặt trùng | Kho đã trừ, đơn kẹt `processing`, giỏ chưa xóa nên khách bấm mua lại bị trùng đơn |
| 2. Target sau khi fix | SMTP có chết thì khách vẫn nhận `201`, dọn giỏ, đơn vẫn `completed` |
| 3. Solution | Tách 2 Queue độc lập (`order-processing` & `email-notification`) |
| Fault Isolation | Email Worker lỗi không chạm tới API đặt hàng hay Order Worker |
| Retry (Exponential Backoff) | Email tự thử lại tối đa 3 lần (`2s → 4s`), có check `order.emailSent` tránh gửi trùng |
| 4. Test sau khi fix bug xong | Giữ `SIMULATE_EMAIL_ERROR=true` · tắt / bật Infra · so `HTTP 500` với `HTTP 201` và log retry |
