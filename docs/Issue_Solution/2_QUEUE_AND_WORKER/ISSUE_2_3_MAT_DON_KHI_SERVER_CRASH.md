# ISSUE 2.3 · Mất đơn khi Server crash giữa chừng — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Server Crash giữa chừng (SIGKILL · ECONNRESET) | Server sập đột ngột ngay khi đang chờ gửi email làm khách đứt kết nối `ECONNRESET`. |
| Đơn kẹt processing vĩnh viễn | Sau khi server bật lại, kho đã bị trừ (`18 → 17`), đơn vẫn treo mãi ở `status: "processing"`, `emailSent: false`. |
| Mất ngữ cảnh khi không có Queue bền vững | Không có hàng đợi bên ngoài ghi nhớ việc làm dở nên server restart xong không biết đơn nào cần xử lý tiếp. |
| Hướng fix (Redis Queue + Outbox phục hồi sau restart) | Lưu job trong Redis Queue (kèm Outbox dự phòng) để khi server/worker khởi động lại tự động lấy đơn làm nốt tới `completed`. |

## Ghi chú nhanh của tớ

- 
