# ISSUE 2.2 · Lỗi Email/SMTP làm sập Đặt hàng — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/ISSUE_2_2_LOI_EMAIL_LAM_SAP_DAT_HANG.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Coupling (Dịch vụ phụ kéo sập luồng chính) | Email/SMTP lỗi tạm thời làm đổ luôn API Đặt hàng dù nghiệp vụ lưu đơn đã xong. |
| SIMULATE_EMAIL_ERROR · HTTP 500 | Bật `SIMULATE_EMAIL_ERROR=true` làm `emailService` ném lỗi `503`, `errorHandler` trả khách `HTTP 500`. |
| Lệch trạng thái (Kho đã trừ, đơn kẹt processing) | Trước khi gửi mail thì kho đã trừ (`18 → 17`), đơn đã tạo ở `processing` nhưng khách tưởng đặt thất bại và đặt lại. |
| Hướng fix (Tách Email sang Queue + Retry) | Đặt hàng chỉ tạo đơn và đẩy job; Email Worker gửi riêng và tự retry khi SMTP lỗi mà không ảnh hưởng `POST /api/orders`. |

## Ghi chú nhanh của tớ

- 
