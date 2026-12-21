# ISSUE 2.1 · Nghẽn Checkout khi đông khách — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/ISSUE_2_1_NGHEN_CHECKOUT_KHI_DONG_KHACH.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Nghẽn Checkout đồng bộ | Trên Baseline V1, 1 khách đặt mất ~1.1s bình thường nhưng 10 khách mua cùng lúc bị xếp hàng chờ tuyến tính (`1.04s → 10.24s`). |
| ORDER_PROCESS_DELAY_MS | Biến mô phỏng độ trễ xử lý/gửi email trên mỗi đơn; tăng bao nhiêu thì request đặt hàng bị giữ lâu bấy nhiêu. |
| Độ trễ cộng dồn (1 → 10 khách) | 1.000 khách cùng lúc sẽ khiến người cuối chờ ~16.7 phút → timeout toàn tập. |
| Nguyên nhân gốc (API tự chờ việc phụ) | `POST /api/orders` tự `await sendOrderConfirmationEmail()` ngay trong luồng HTTP thay vì giao ra nền. |
| Hướng fix (Queue + Worker trả 201 ngay) | Bật `ENABLE_ASYNC_INFRA=true`: API lưu đơn + đẩy BullMQ Queue rồi trả `201` dưới 100ms, để Worker xử lý sau. |

## Ghi chú nhanh của tớ

- 
