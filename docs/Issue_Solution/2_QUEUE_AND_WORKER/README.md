# Vấn đề 2 — Queue & Worker: Tổng hợp Tái hiện Lỗi & Giải pháp (TMF)

Thư mục này lưu lại **toàn bộ quá trình tái hiện lỗi thực tế trên Baseline V1 bằng terminal** và **giải pháp + kiểm chứng sau khi fix** cho chủ đề **Queue & Worker** (theo tài liệu [2_QUEUE_AND_WORKER.md](../../Issues_Target/Target/2_QUEUE_AND_WORKER.md)).

> **Nguyên tắc:** Hệ thống đã hoàn thiện đầy đủ chức năng E-commerce cơ bản (**Baseline V1**, `ENABLE_ASYNC_INFRA=false`) chạy mượt với 1 khách bình thường. Cả 3 lỗi dưới đây đều là **lỗi hiệu năng và độ tin cậy thực tế** tái hiện trực tiếp trên `POST /api/orders` thật của Baseline V1.

---

## Danh sách các lỗi thuộc Vấn đề 2

| Mã lỗi | Mô tả ngắn | Trạng thái | File Keyword & Detail | Lệnh chạy lại trên Terminal |
|---|---|---|---|---|
| **2.1** | Nghẽn Checkout khi đông khách (1 khách OK ~1.1s, 10 khách cùng lúc bị nghẽn tuyến tính `1.04s -> 10.24s`) | 🔴 Đã tái hiện lỗi | [Keyword](./ISSUE_2_1_NGHEN_CHECKOUT_KHI_DONG_KHACH.md) · [Detail](./detail/ISSUE_2_1_NGHEN_CHECKOUT_KHI_DONG_KHACH.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=1` |
| **2.2** | Lỗi dịch vụ phụ (SMTP Email) kéo sập luôn luồng Đặt hàng (`HTTP 500`, kho đã trừ `18 -> 17`, đơn kẹt `processing`) | 🔴 Đã tái hiện lỗi | [Keyword](./ISSUE_2_2_LOI_EMAIL_LAM_SAP_DAT_HANG.md) · [Detail](./detail/ISSUE_2_2_LOI_EMAIL_LAM_SAP_DAT_HANG.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=2` |
| **2.3** | Server crash giữa chừng khi đang xử lý đơn (`ECONNRESET`, kho đã trừ `18 -> 17`, đơn kẹt `processing` vĩnh viễn) | 🔴 Đã tái hiện lỗi | [Keyword](./ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md) · [Detail](./detail/ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=3` |

---

## Cách tự chạy lại toàn bộ bài test trên máy

### 1. Yêu cầu trước khi chạy phần Tái hiện lỗi
- MongoDB đang chạy tại `mongodb://localhost:27017/tmf` và đã có dữ liệu sản phẩm seed kèm tồn kho (`npm run seed` nếu chưa seed).
- Chạy từ thư mục gốc project `c:\Users\GP\Desktop\Learn`.

### 2. Chạy từng lỗi hoặc gộp cả 3 lỗi

```powershell
# Kiểm chứng chức năng cơ bản Baseline V1 đang PASS 8/8
node packages/server/scripts/verify-baseline-v1.js

# Chạy từng lỗi thực tế trên Baseline V1
node packages/server/scripts/repro-issue2-no-queue.js --case=1
node packages/server/scripts/repro-issue2-no-queue.js --case=2
node packages/server/scripts/repro-issue2-no-queue.js --case=3

# Hoặc chạy liền một mạch cả 3 lỗi
node packages/server/scripts/repro-issue2-no-queue.js
```

> Mọi đơn hàng thử nghiệm (email prefix `repro-v1-*`) đều được script tự động xóa và khôi phục chính xác tồn kho Size `M` sau khi chạy xong.

> **Tự thực hành chạy tay (không dùng script):** Mỗi file `detail/ISSUE_2_*.md` ở trên đều có **Mục 5 (`Tự thực hành chạy tay từng bước` bằng PowerShell trên Terminal Local)** và **Mục 6 (`Tự thực hành chạy tay ở phía ngoài trên Cloud` — Website thật `https://tmf.34-142-154-149.sslip.io` trên Google Cloud VM `learntmf`, Nginx + PM2 + Docker MongoDB/Redis, kết hợp DevTools Network, `/orders`, `/admin` và soi MongoDB trên VPS)** được tách biệt rõ ràng ở cuối file để cậu tự tay thao tác, tự gây lỗi và tự kiểm chứng bằng mắt.

---

## Tiến độ Issue — Solution — Retest

- [x] **Bước 0 (Baseline V1):** Hoàn thiện toàn bộ chức năng E-commerce cơ bản (Auth thật, Tồn kho theo size, Giỏ hàng DB, Checkout đồng bộ hoàn chỉnh, Hủy đơn hoàn kho, Admin CRUD) — đã verify 8/8 PASS qua [verify-baseline-v1.js](../../../packages/server/scripts/verify-baseline-v1.js).
- [x] **Bước 1 (Issue):** Cập nhật [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js) chạy trực tiếp trên `POST /api/orders` thật của Baseline V1 và xuất báo cáo chi tiết từng step ra 3 file `.md`.
- [ ] **Bước 2 (Solution):** Bật Docker Desktop + Redis (`docker-compose up -d`), đặt `ENABLE_ASYNC_INFRA=true`, rà soát code Queue & Worker (`orderQueue.js`, `emailQueue.js`, `orderWorker.js`, `emailWorker.js`, `orderController.js`).
- [ ] **Bước 3 (Retest):** Chạy bài test đối chứng sau khi bật Queue & Worker (xác nhận 10 khách cùng lúc nhận `HTTP 201` `< 100ms`, lỗi SMTP không làm đổ đặt hàng, và hồi phục job sau crash), sau đó cập nhật kết quả Retest vào từng file `ISSUE_2_*.md`.
