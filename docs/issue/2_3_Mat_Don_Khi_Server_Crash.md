# 2.3 · Mất đơn khi Server crash giữa chừng

[Xem bản Detail](./detail/2_3_Mat_Don_Khi_Server_Crash.md)

| Keyword | Ý tớ |
| --- | --- |
| 1. Issue | Server sập (`SIGKILL`) đúng lúc đơn đang chờ gửi email → mất ngữ cảnh xử lý |
| Không có Queue bền vững | Việc làm dở chỉ nằm trong RAM Node.js, mất điện là bốc hơi sạch |
| PM2 tự restart vẫn mất đơn | PM2 chỉ cứu **Process**, không nhớ đơn nào đang treo ở `processing` |
| 2. Target sau khi fix | Khách nhận `201` sớm; sau khi `tmf-api` sống lại, Worker tự làm nốt tới `completed` và gửi email |
| 3. Solution | Đẩy job ra khỏi RAM sang Redis Queue (`BullMQ`) kèm `Outbox` dự phòng trong MongoDB |
| Stalled Job Recovery (BullMQ) | Hết hạn lock (~30s) sau crash, BullMQ tự trả job `active` về hàng đợi để Worker mới chạy tiếp |
| `kill -9` vs `pm2 restart` | `pm2 restart` gửi `SIGINT` (Graceful Shutdown đợi 10s), chỉ `kill -9` mới mô phỏng crash thật |
| 4. Test sau khi fix bug xong | Giữ delay 8s · bắn `kill -9` đúng lúc đang xử lý · tắt / bật Infra · chờ 30–60s soi MongoDB |
