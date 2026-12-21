# Sổ tay 36 vấn đề thực tế theo Keyword (TMF) — My Keywords

> **Bản chi tiết (AI Note):** [Xem bản Detail đầy đủ](./detail/3_VAN_DE_THUC_TE_THEO_KEYWORD.md)

<!-- AI điền sẵn tóm tắt ngắn để đọc nhanh; cậu tự do chỉnh sửa lại theo cách hiểu riêng. AI không tự ý ghi đè phần cậu đã sửa. -->

| Keyword | Tóm tắt / Cách tớ hiểu |
| --- | --- |
| Chuỗi nhân quả (Fix A → lòi B, C, D) | Sửa xong 1 lỗi thường kéo theo bài toán tiếp theo (ví dụ thêm Queue để hết treo checkout → lòi ra lỗi mất job, chạy trùng, kẹt DB). |
| Mức ưu tiên (P0 → P3) | Xếp thứ tự xử lý 36 vấn đề từ sống còn (`P0`: chặn treo/mất đơn) tới nâng cao (`P3`: môi trường test & tối ưu). |
| Chặng 1 (P0 · #01–#08) | Cấp bách: chặn treo checkout, mất đơn, crash mất job, gửi trùng và lỗi ghi Outbox rời rạc. |
| Chặng 2 (P1 · #09–#16) | Flash Sale & đông khách: chống bán âm kho (race condition), quá tải queue, idempotency và xử lý lỗi hàng loạt. |
| Chặng 3 (P1/P2 · #17–#24) | Tách Worker ra process riêng, scale nhiều API server (rate limit phân tán), chống nghẽn kết nối DB/Redis. |
| Chặng 4 (P2 · #25–#31) | Vận hành Production: bảo mật hạ tầng, quản lý bí mật, Cron chạy bền bỉ (chống trùng, chống lỡ lịch, cảnh báo chết im lặng). |
| Chặng 5 (P2/P3 · #32–#36) | Sandbox & kiểm thử an toàn: tách DB/Redis test, chặn cron/worker ghi nhầm, không lọt email/thanh toán thật hay dữ liệu khách (PII). |

## Ghi chú nhanh của tớ

- 
