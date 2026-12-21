# So sánh Infra · Local và doanh nghiệp — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/1_SoSanhInfra.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Structure | Cách sắp xếp thư mục mã nguồn (`packages/client` chứa React, `packages/server` chứa Express). |
| Infrastructure | Phần cứng & tài nguyên để app chạy (laptop/VPS/server, mạng, ổ đĩa, MongoDB, Redis, Docker). |
| Architecture | Cách các phần mềm phối hợp xử lý (monolith hay tách service, đồng bộ hay Queue + Worker + Outbox). |
| Environment | Ngữ cảnh chạy & dữ liệu kết nối (Dev dùng data mẫu, Staging test trước phát hành, Production phục vụ khách thật). |
| Sandbox | Môi trường thử nghiệm cách ly (DB/queue/mail test riêng); trong TMF cờ `SANDBOX_MODE=true` mới chỉ chặn POST/PUT/DELETE trả `403`. |
| Deployment | Quy trình đưa phiên bản code lên môi trường chạy (chạy tay trên máy, lên VPS, hoặc CI/CD + rollback). |
| Public | Mức độ mở truy cập ra Internet (website mở công khai, còn DB/Redis nên giữ trong mạng nội bộ). |
| Local · Production | Local chạy trên laptop để dev/test (tắt máy là mất web); Production chạy trên server độc lập có sao lưu & dự phòng cho khách thật. |

## Ghi chú nhanh của tớ

- 
