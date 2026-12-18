# Vấn đề 2 — Queue & Worker: Tổng hợp Tái hiện Lỗi & Giải pháp (TMF)

Thư mục này lưu lại **toàn bộ quá trình tái hiện lỗi thực tế bằng terminal** và **giải pháp + kiểm chứng sau khi fix** cho chủ đề **Queue & Worker** (theo tài liệu [2_QUEUE_AND_WORKER.md](../Issues_Target/Target/2_QUEUE_AND_WORKER.md)).

---

## Danh sách các lỗi thuộc Vấn đề 2

| Mã lỗi | Mô tả ngắn | Trạng thái | File chi tiết & Raw Output | Lệnh chạy lại trên Terminal |
|---|---|---|---|---|
| **2.1** | Không có Queue & Worker -> Đơn kẹt `pending` mãi mãi, `0` email | 🔴 Đã tái hiện lỗi | [ISSUE_2_1_DON_KET_PENDING_MAI_MAI.md](./ISSUE_2_1_DON_KET_PENDING_MAI_MAI.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=1` |
| **2.2** | Thu ngân tự vào kho -> 10 khách đặt cùng lúc bị nghẽn tuyến tính (`1.1s -> 10.2s`) | 🔴 Đã tái hiện lỗi | [ISSUE_2_2_NGHEN_API_KHI_DONG_KHACH.md](./ISSUE_2_2_NGHEN_API_KHI_DONG_KHACH.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=2` |
| **2.3** | Server crash giữa chừng khi không có Queue -> Mất đơn (kẹt `processing` vĩnh viễn) | 🔴 Đã tái hiện lỗi | [ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md](./ISSUE_2_3_MAT_DON_KHI_SERVER_CRASH.md) | `node packages/server/scripts/repro-issue2-no-queue.js --case=3` |

---

## Cách tự chạy lại toàn bộ bài test trên máy

### 1. Yêu cầu trước khi chạy phần Tái hiện lỗi
- MongoDB đang chạy tại `mongodb://localhost:27017/tmf` và đã có dữ liệu sản phẩm seed (`npm run seed` nếu chưa seed).
- Chạy từ thư mục gốc project `c:\Users\GP\Desktop\Learn`.

### 2. Chạy từng lỗi hoặc gộp cả 3 lỗi

```powershell
# Chạy từng lỗi riêng lẻ
node packages/server/scripts/repro-issue2-no-queue.js --case=1
node packages/server/scripts/repro-issue2-no-queue.js --case=2
node packages/server/scripts/repro-issue2-no-queue.js --case=3

# Hoặc chạy liền một mạch cả 3 lỗi
node packages/server/scripts/repro-issue2-no-queue.js
```

> Mọi dữ liệu đơn hàng thử nghiệm (prefix `DEMO-ISSUE2-`) đều được script tự động dọn dẹp khỏi MongoDB sau khi chạy xong.

---

## Tiến độ Issue — Solution — Retest

- [x] **Bước 1 (Issue):** Xây dựng script tái hiện [repro-issue2-no-queue.js](../../../packages/server/scripts/repro-issue2-no-queue.js), chạy thực tế trên MongoDB và xuất báo cáo chi tiết từng step ra 3 file `.md`.
- [ ] **Bước 2 (Solution):** Bật Docker Desktop + Redis (`docker-compose up -d`), rà soát code Queue & Worker hiện có (`orderQueue.js`, `emailQueue.js`, `orderWorker.js`, `emailWorker.js`, `orderController.js`) và xử lý các điểm còn thiếu nếu có.
- [ ] **Bước 3 (Retest):** Viết & chạy bài test đối chứng sau khi fix (xác nhận đơn `pending -> completed`, 10 khách đặt cùng lúc nhận response `< 100ms`, và hồi phục job sau crash), sau đó cập nhật kết quả Retest vào từng file `ISSUE_2_*.md`.
