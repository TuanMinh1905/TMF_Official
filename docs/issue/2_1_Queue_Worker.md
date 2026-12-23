# 2.1 · Queue and Worker

[Xem bản Detail](./detail/2_1_Queue_Worker.md)

| Keyword | Ý tớ |
| --- | --- |
| 1. Issue | Thu ngân A tự gửi email xác nhận cho khách (chờ SMTP xong) |
| NodeJS · đủ tài nguyên, email giả lập 8s | 1 = 10 = 8s |
| 10.000 khách | Một cái máy mở cùng lúc 10.000 cái chrome lên thì đảm bảo máy nổ cmnl |
| 2. Target sau khi fix | Đồng thời cùng 10.000 khách hàng nhận thông báo đã Đặt Hàng Thành Công |
| 3. Solution | Còn xử lí Backend phía sau thì ta xử lí sau |
| Queue | Kiểm soát Tài Nguyên để ko bị tắc nghẽn và sập |
| Queue and Worker | Ta có thể cân bằng lựa chọn giữa Tài Nguyên và Thời Gian. |
| 4. Test sau khi fix bug xong | Giữ email 8s · tắt / bật Infra · so `orders` với `emailMs` |
