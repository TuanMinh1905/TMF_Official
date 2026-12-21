# Admin Dashboard — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/5_ADMIN_DASHBOARD.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| AdminPage (4 Tabs) | Giao diện `/admin` gồm 4 tab: Tổng quan (StatCard), Đơn hàng, Sản phẩm, Hệ thống — giúp chủ shop xem nhanh thay vì đọc JSON/log. |
| adminStore (Zustand) | Store tập trung lưu `stats`, `orders`, `products`, `outbox`; gọi 4 API 1 lần khi mở `/admin` nên chuyển tab tức thì không spam server. |
| Promise.all · MongoDB Aggregate | Backend chạy song song nhiều truy vấn `countDocuments`/`aggregate` cùng lúc để trả số liệu dashboard nhanh nhất. |
| Stats API (/api/stats/*) | Cung cấp `/api/stats/dashboard` (tổng sản phẩm, đơn, doanh thu, theo trạng thái) và `/api/stats/outbox` (nhóm trạng thái Outbox). |
| OrderTable · ProductTable | Bảng quản lý đơn (sort, mở rộng chi tiết, đổi trạng thái) và sản phẩm (CRUD, cập nhật tồn kho theo size). |
| SystemPanel (Outbox · Cron · Queue) | Tab theo dõi bảng Outbox thật từ API cùng thông tin cấu hình Cron Job và BullMQ Queue/Worker. |
| RuleButton | Nút quy tắc gắn trên từng section/tab mở modal giải thích mục đích, cách dùng và dữ liệu của khu vực đó. |

## Ghi chú nhanh của tớ

- 
