# Sandbox & Infra — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/4_SANDBOX_AND_INFRA.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Thứ tự Middleware | Request đi qua các lớp gác cổng theo thứ tự trong `index.js`: Request Logger → Rate Limiter → Sandbox Mode → Routes → Error Handler. |
| Request Logger | Chỉ chạy ở `NODE_ENV=development`, in `[API] METHOD /path STATUS TIMEms` để theo dõi tốc độ và debug. |
| Rate Limiter | Lưu đếm request theo IP trong `Map` (mặc định 100 req/phút/IP), vượt ngưỡng trả ngay `HTTP 429` chống spam. |
| Sandbox Mode (Read-only) | Khi `SANDBOX_MODE=true`, chặn mọi `POST/PUT/PATCH/DELETE` trả `403`, chỉ cho `GET` để demo an toàn không hỏng dữ liệu. |
| Graceful Shutdown (SIGINT · SIGTERM) | Khi tắt server, đóng tuần tự: dừng Cron → đóng HTTP server (chờ request dở) → đóng Redis → đóng MongoDB. |
| Docker Compose Profiles | Tách profile `dev` (`npm run docker:dev`) để bật thêm Mongo Express (`8081`) và Redis Commander (`8082`) khi cần soi dữ liệu. |
| .env.example · Biến môi trường | File mẫu khai báo đầy đủ toàn bộ biến cấu hình (`ENABLE_ASYNC_INFRA`, `SANDBOX_MODE`, `PORT`, DB/Redis) để ai clone về cũng chạy đúng. |

## Ghi chú nhanh của tớ

- 
