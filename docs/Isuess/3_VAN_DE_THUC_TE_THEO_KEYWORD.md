# Sổ tay vấn đề thực tế theo Keyword — TMF (TuanMinh Fashion)

Tài liệu này liệt kê **36 vấn đề phổ biến ngoài thực tế** khi một website thương mại điện tử có nhiều người dùng truy cập và đặt hàng cùng lúc. Đợt 1 tập trung vào **6 keyword backend** cốt lõi của dự án TMF (đối chiếu trực tiếp trên code hiện tại để cậu tự tái hiện, tự phân tích và tự tìm cách sửa).

Tài liệu liên quan:
- [0_KEYWORDS_LEARNING.md](../keyword/0_KEYWORDS_LEARNING.md) — Danh sách 6 keyword trọng tâm
- [1_QUEUE_AND_WORKER.md](../keyword/1_QUEUE_AND_WORKER.md) — Giải thích luồng Queue & Worker trên shop thời trang TMF
- [1_TMF_12_van_de_khi_web_thoi_trang_dong_khach.pdf](./1_TMF_12_van_de_khi_web_thoi_trang_dong_khach.pdf) — 12 bài debug khởi đầu

---

## Cách đọc & Ký hiệu

- **Mức phổ biến**: `★` (ít gặp ở quy mô nhỏ) · `★★` (thường gặp khi tăng tải) · `★★★` (gặp ở hầu hết hệ thống có traffic thực tế).
- **Độ khó sửa**: `★` (sửa cấu hình / vài dòng) · `★★` (cần thiết kế lại luồng nhỏ hoặc thêm lock/index) · `★★★` (liên quan kiến trúc, transaction hoặc tách tiến trình).
- **Trạng thái trong TMF**:
  - `Đang dính`: Code hiện tại đang có điểm hở này.
  - `Một phần`: Đã có bước xử lý cơ bản nhưng chưa đủ cho môi trường nhiều người dùng / nhiều instance.
  - `Chưa áp dụng`: Chưa xuất hiện khi chạy 1 máy local, nhưng sẽ bùng phát ngay khi mở rộng.
- **Mã ID theo Keyword**:
  - `INF-xx`: Infrastructure (Docker, Redis, MongoDB, mạng, trạng thái tiến trình)
  - `CRON-xx`: Cron Job (tác vụ định kỳ)
  - `Q-xx`: Queue (hàng đợi BullMQ + Redis)
  - `W-xx`: Worker (tiến trình xử lý nền)
  - `OB-xx`: Outbox Pattern (đảm bảo nhất quán dữ liệu và sự kiện)
  - `SB-xx`: Sandbox (môi trường thử nghiệm tách biệt)

---

## Sơ đồ: Lỗi nằm ở đâu trên luồng đặt hàng TMF

```mermaid
flowchart LR
    C["Client - Trinh duyet"] -->|"INF-06 Rate limit & IP sai sau proxy"| API["API Server Express - INF-07, W-03, SB-02"]
    API -->|"OB-01 Khong Transaction"| MDB["MongoDB Order + Outbox - INF-04, INF-05"]
    API -->|"Q-02 Trung job, Q-07 Treo khi Redis loi"| RQ1["Redis Queue order-processing - INF-01, INF-02, Q-04"]
    RQ1 -->|"W-02 Stalled, W-05 Race ton kho"| OW["Order Worker - W-01, W-03, W-04"]
    OW -->|"Q-05 Payload lon, Q-06 Dao thu tu"| RQ2["Redis Queue email-notification - Q-01, Q-03"]
    RQ2 -->|"W-06 Khong timeout / rate limit"| EW["Email Worker - W-01, W-04"]

    CR1["Outbox Processor 30s - CRON-01, CRON-05, OB-03, OB-04"] -->|"OB-02, Q-02 Day lai trung"| RQ1
    CR1 -.->|"Quet pending"| MDB
    CR2["Abandoned Cart & Daily Report - CRON-02, CRON-03, CRON-04, CRON-06"] -.->|"Doc / ghi dinh ky"| MDB

    SB["Sandbox Mode - SB-01, SB-02, SB-03, SB-04, SB-05"] -.->|"Dung chung DB & Redis"| API
    SB -.->|"Cron & Worker van chay"| CR2
```

---

## Bảng tổng hợp 36 vấn đề

| ID | Vấn đề | Keyword | Phổ biến | Độ khó | Trong TMF | PDF |
|---|---|---|---|---|---|---|
| INF-01 | Redis mất job khi restart hoặc recreate container | Infrastructure | ★★★ | ★ | Đang dính | — |
| INF-02 | Redis hết RAM, sai eviction policy làm mất key BullMQ | Infrastructure | ★★★ | ★ | Chưa áp dụng | — |
| INF-03 | Service khởi động sai thứ tự hoặc chưa sẵn sàng | Infrastructure | ★★★ | ★ | Một phần | — |
| INF-04 | Lộ cổng DB/Redis/admin tool ra mạng không mật khẩu | Infrastructure | ★★★ | ★ | Đang dính | — |
| INF-05 | Cạn connection pool khi scale nhiều instance/worker | Infrastructure | ★★ | ★★ | Chưa áp dụng | — |
| INF-06 | State lưu trong RAM process và sai `req.ip` sau proxy | Infrastructure | ★★★ | ★★ | Đang dính | — |
| INF-07 | Lệch cấu hình hoặc lọt secret giữa các môi trường | Infrastructure | ★★★ | ★ | Một phần | — |
| CRON-01 | Cron chạy trùng khi có nhiều bản API | Cron Job | ★★★ | ★★ | Đang dính | Bài 09 |
| CRON-02 | Cron chạy chồng khi lượt trước chưa xong | Cron Job | ★★ | ★ | Một phần | — |
| CRON-03 | Lỡ lịch chạy khi server tắt hoặc deploy đúng giờ | Cron Job | ★★ | ★★ | Đang dính | — |
| CRON-04 | Lệch múi giờ làm sai ranh giới ngày trong báo cáo | Cron Job | ★★★ | ★ | Đang dính | — |
| CRON-05 | Quét toàn bảng không giới hạn khi dữ liệu lớn | Cron Job | ★★★ | ★★ | Đang dính | Bài 12 |
| CRON-06 | Cron chết im lặng, không có cảnh báo | Cron Job | ★★★ | ★★ | Đang dính | — |
| Q-01 | Backlog hàng đợi khi tốc độ đặt đơn vượt tốc độ xử lý | Queue | ★★★ | ★★ | Đang dính | Bài 05 |
| Q-02 | Job bị đẩy trùng cho cùng một đơn hàng | Queue | ★★★ | ★ | Đang dính | — |
| Q-03 | Poison message và bão retry đồng loạt (thundering herd) | Queue | ★★★ | ★★ | Đang dính | — |
| Q-04 | Mất dấu job lỗi và thiếu Dead Letter Queue để xử lý lại | Queue | ★★★ | ★★ | Đang dính | — |
| Q-05 | Payload job phình to và mang dữ liệu cũ | Queue | ★★ | ★★ | Đang dính | — |
| Q-06 | Đảo thứ tự xử lý khi tăng concurrency hoặc retry | Queue | ★★ | ★★ | Chưa áp dụng | — |
| Q-07 | Redis lỗi khiến API tạo đơn bị treo chờ timeout | Queue | ★★★ | ★★ | Đang dính | Bài 07 |
| W-01 | Worker không idempotent (trừ kho hoặc gửi mail 2 lần) | Worker | ★★★ | ★★ | Đang dính | Bài 06 |
| W-02 | Stalled job do tác vụ nặng chặn event loop quá hạn lock | Worker | ★★ | ★★ | Chưa áp dụng | — |
| W-03 | Worker chạy chung process với API server | Worker | ★★★ | ★★ | Đang dính | — |
| W-04 | Shutdown không đợi worker xử lý xong job đang chạy | Worker | ★★★ | ★★ | Đang dính | Bài 08 |
| W-05 | Race condition làm âm tồn kho khi tăng concurrency | Worker | ★★★ | ★★ | Chưa áp dụng | Bài 02 |
| W-06 | Gọi dịch vụ ngoài không timeout và không rate limit | Worker | ★★★ | ★★ | Chưa áp dụng | — |
| OB-01 | Ghi Order và Outbox tách rời, không nằm trong transaction | Outbox Pattern | ★★★ | ★★★ | Đang dính | Bài 04 |
| OB-02 | Dual write vừa đẩy queue trực tiếp vừa quét Outbox gây trùng | Outbox Pattern | ★★★ | ★★ | Đang dính | — |
| OB-03 | Nhiều Outbox relay cùng nhặt 1 bản ghi khi scale | Outbox Pattern | ★★★ | ★★ | Đang dính | — |
| OB-04 | Bản ghi Outbox `failed` bị bỏ rơi vĩnh viễn, không retry | Outbox Pattern | ★★ | ★★ | Đang dính | — |
| OB-05 | Bảng Outbox phình to và độ trễ polling 30 giây | Outbox Pattern | ★★ | ★★ | Một phần | — |
| SB-01 | Sandbox dùng chung DB/Redis với dữ liệu thật | Sandbox | ★★★ | ★★ | Đang dính | Bài 10 |
| SB-02 | Sandbox chỉ chặn HTTP, nhưng cron và worker vẫn ghi DB | Sandbox | ★★★ | ★ | Đang dính | Bài 10 |
| SB-03 | Side effect thật (email, thanh toán, SMS) lọt từ môi trường test | Sandbox | ★★★ | ★★ | Chưa áp dụng | — |
| SB-04 | Copy dữ liệu thật của khách (PII) sang môi trường thử nghiệm | Sandbox | ★★ | ★★ | Chưa áp dụng | — |
| SB-05 | Môi trường dev/sandbox lệch cấu hình so với production | Sandbox | ★★★ | ★★ | Đang dính | — |

---

## 1. Infrastructure (`INF`)

### INF-01 · Redis mất job khi restart hoặc recreate container
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Khách đã nhận thông báo đặt hàng thành công, nhưng toàn bộ đơn đang nằm trong hàng đợi biến mất sạch sau khi container Redis khởi động lại hoặc cập nhật cấu hình. |
| Nguyên nhân gốc | Mặc định Redis lưu dữ liệu trên RAM; nếu không gắn volume lưu đĩa và không bật cơ chế ghi log xuống đĩa (AOF/RDB), mọi job trong queue sẽ mất trắng khi container bị xóa/tạo lại. |
| Trong TMF | Đang dính — trong [docker-compose.yml](../../docker-compose.yml), service `mongodb` có volume `mongo-data`, còn service `redis` (`redis:7-alpine`) không có `volumes` và không bật `--appendonly yes`. |
| Cách tái hiện / phát hiện | Tạm tắt worker hoặc dừng API sau khi đẩy job vào `order-processing`, chạy `docker compose up -d --force-recreate redis`, rồi kiểm tra lại trong Redis Commander (`8082`) sẽ thấy danh sách job trống rỗng. |
| Hướng sửa (gợi ý) | Gắn named volume (ví dụ `redis-data:/data`) cho service `redis` và bật persistence bằng lệnh `--appendonly yes --appendfsync everysec`. |
| Liên quan | `OB-01` (có Outbox sẽ cứu được phần đơn chưa xử lý nếu lưu kịp) |

> Tự hỏi: Nếu mất toàn bộ Redis nhưng MongoDB vẫn còn bảng Outbox, cần cơ chế gì để các đơn hàng cũ tự quay lại hàng đợi?

---

### INF-02 · Redis hết RAM, sai eviction policy làm mất key BullMQ
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Queue hoạt động chập chờn, job tự nhiên biến mất hoặc Worker báo lỗi mất lock dù server không restart; tình trạng nặng hơn khi lượng đơn tăng đột biến. |
| Nguyên nhân gốc | Nếu sau này dùng chung Redis cho cả cache lẫn queue, cấu hình eviction kiểu `allkeys-lru` sẽ tự xóa các key của BullMQ khi Redis chạm trần bộ nhớ `maxmemory`. |
| Trong TMF | Chưa áp dụng — service `redis` trong [docker-compose.yml](../../docker-compose.yml) chưa khai báo `--maxmemory` và `--maxmemory-policy`. |
| Cách tái hiện / phát hiện | Kiểm tra bằng lệnh `redis-cli CONFIG GET maxmemory-policy`; khi dùng cache chung với BullMQ, bơm hàng nghìn key rác cho tới khi chạm `maxmemory` sẽ thấy key queue bị đẩy ra. |
| Hướng sửa (gợi ý) | Đặt `--maxmemory-policy noeviction` cho Redis dùng cho BullMQ (BullMQ bắt buộc điều này để không mất metadata job), và tách riêng một instance Redis khác nếu muốn làm cache có LRU. |
| Liên quan | `Q-04`, `Q-05` |

> Tự hỏi: Khi Redis bật `noeviction` mà bị đầy RAM do quên dọn job cũ, điều gì sẽ xảy ra với API đặt hàng lúc gọi `orderQueue.add()`?

---

### INF-03 · Service khởi động sai thứ tự hoặc chưa sẵn sàng
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Vừa chạy lệnh khởi động hệ thống, API crash ngay vì MongoDB mới tạo container chứ chưa mở xong cổng nhận kết nối, hoặc cron chạy lượt đầu báo lỗi Redis chưa sẵn sàng. |
| Nguyên nhân gốc | `depends_on` mặc định của Docker Compose chỉ chờ container khởi tạo xong tiến trình, không đợi dịch vụ bên trong thực sự sẵn sàng nhận truy vấn. |
| Trong TMF | Một phần — trong [docker-compose.yml](../../docker-compose.yml), `mongo-express` và `redis-commander` chỉ dùng `depends_on` dạng cơ bản không có `healthcheck`; backend API hiện chưa đưa vào Compose. |
| Cách tái hiện / phát hiện | Chạy toàn bộ stack từ trạng thái tắt hoàn toàn hoặc khởi động API song song lúc MongoDB đang replay dữ liệu sẽ thấy log kết nối lỗi ngay giây đầu tiên. |
| Hướng sửa (gợi ý) | Khai báo `healthcheck` (`mongosh --eval "db.adminCommand('ping')"` và `redis-cli ping`) kèm `condition: service_healthy` trong Compose; thêm retry kết nối lúc boot ở tầng app. |
| Liên quan | `Q-07` |

> Tự hỏi: Vì sao không thể chỉ dựa vào `healthcheck` lúc boot mà bỏ qua việc xử lý rớt mạng giữa chừng khi app đang chạy?

---

### INF-04 · Lộ cổng DB/Redis/admin tool ra mạng không mật khẩu
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Dữ liệu đơn hàng, email khách bị rò rỉ hoặc bị bot quét xóa sạch/tống tiền chỉ sau vài giờ đưa lên VPS công khai. |
| Nguyên nhân gốc | Các cổng mặc định như `27017`, `6379` được mở thẳng ra `0.0.0.0` mà không đặt mật khẩu, không tường lửa; công cụ quản trị đi kèm tắt xác thực. |
| Trong TMF | Đang dính (ở cấu hình dev) — [docker-compose.yml](../../docker-compose.yml) publish trực tiếp cổng `27017`, `6379`, `8081`, `8082` không password, và `mongo-express` đặt `ME_CONFIG_BASICAUTH: "false"`. |
| Cách tái hiện / phát hiện | Từ một máy khác trong cùng mạng (hoặc kiểm tra `docker ps`), thử truy cập `http://<IP>:8081` hoặc kết nối `redis-cli -h <IP> -p 6379` đều vào thẳng không cần đăng nhập. |
| Hướng sửa (gợi ý) | Ở môi trường local chỉ bind `127.0.0.1:6379:6379`; khi lên server thật không publish cổng DB/Redis ra ngoài (chỉ giao tiếp qua Docker network nội bộ) và bắt buộc bật authentication + ACL. |
| Liên quan | `SB-04` |

> Tự hỏi: Nếu API Server chạy trong cùng Docker network với MongoDB và Redis, tại sao API vẫn kết nối được mà không cần mở cổng `27017` và `6379` ra máy host?

---

### INF-05 · Cạn connection pool khi scale nhiều instance/worker
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Khi chạy thêm nhiều bản API và Worker lúc cao điểm, xuất hiện lỗi `Too many connections` hoặc truy vấn DB đứng hình chờ lượt mượn kết nối. |
| Nguyên nhân gốc | Mỗi tiến trình Node.js mở một pool kết nối MongoDB (mặc định Mongoose giữ tới vài chục/trăm socket) và mỗi BullMQ Worker lại giữ thêm kết nối Redis riêng cho lệnh blocking (`BZPOPMIN`). Nhân với nhiều container sẽ vượt ngưỡng giới hạn của DB/Redis. |
| Trong TMF | Chưa áp dụng — hiện chạy 1 process duy nhất trong [index.js](../../packages/server/src/index.js) dùng chung [redis.js](../../packages/server/src/config/redis.js), nhưng sẽ bùng lỗi khi tách Worker (`W-03`) và scale ngang. |
| Cách tái hiện / phát hiện | Tăng số container API + Worker lên 10–20 process rồi kiểm tra số connection đang mở bằng `db.serverStatus().connections` trên MongoDB và `INFO clients` trên Redis. |
| Hướng sửa (gợi ý) | Giới hạn `maxPoolSize` trên Mongoose phù hợp cho API và Worker; theo dõi số lượng `connected_clients` của Redis và tránh tạo `new IORedis()` bừa bãi trong mỗi module. |
| Liên quan | `W-03`, `Q-07` |

> Tự hỏi: Một tiến trình Worker chỉ xử lý queue có cần `maxPoolSize` lớn bằng API Server phục vụ hàng trăm request đọc/ghi cùng lúc không?

---

### INF-06 · State lưu trong RAM process và sai `req.ip` sau proxy
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Giới hạn 100 request/phút bị vô hiệu khi chạy 2 bản API (user gửi được 200 request), hoặc tệ hơn: một người spam làm tất cả người dùng khác bị chặn 429 theo. |
| Nguyên nhân gốc | Dữ liệu đếm request lưu trong biến `Map` nằm riêng trong RAM từng process; đồng thời nếu server đứng sau Nginx/Cloudflare mà không cấu hình `trust proxy`, `req.ip` luôn là IP nội bộ của proxy nên mọi khách bị gom chung 1 bucket. |
| Trong TMF | Đang dính khi scale — [rateLimiter.js](../../packages/server/src/middleware/rateLimiter.js) dùng `new Map()` trong RAM và lấy `req.ip`; [index.js](../../packages/server/src/index.js) chưa thiết lập `app.set('trust proxy', ...)`. |
| Cách tái hiện / phát hiện | Chạy 2 instance API ở 2 port sau một reverse proxy (hoặc gửi giả lập header `X-Forwarded-For` khác nhau): các request vẫn dùng chung `req.ip` và mỗi instance đếm độc lập. |
| Hướng sửa (gợi ý) | Đưa bộ đếm rate limit lên Redis (dùng `INCR` + `EXPIRE` hoặc thư viện `rate-limit-redis`) để dùng chung giữa mọi instance, và cấu hình `trust proxy` đúng với lớp proxy phía trước. |
| Liên quan | `CRON-01`, `CRON-02` |

> Tự hỏi: Nếu Redis bị chậm hoặc mất kết nối, middleware rate limiter nên chọn "cho request đi qua" (fail-open) hay "chặn hết" (fail-close)?

---

### INF-07 · Lệch cấu hình hoặc lọt secret giữa các môi trường
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Server khởi động vẫn bình thường nhưng chạy nửa ngày mới crash do thiếu biến môi trường, hoặc vô tình kết nối nhầm về `localhost` / DB dev khi deploy. |
| Nguyên nhân gốc | Code dùng giá trị fallback ngầm định khi thiếu biến môi trường (ví dụ tự rơi về `mongodb://localhost:27017/tmf`), không validate config ngay lúc khởi động. |
| Trong TMF | Một phần — dự án đã có [.env.example](../../.env.example), nhưng [env.js](../../packages/server/src/config/env.js) luôn fallback về giá trị dev mà không báo lỗi nếu thiếu biến bắt buộc ở production. |
| Cách tái hiện / phát hiện | Thử xóa hoặc đổi tên file `.env`, chạy server với `NODE_ENV=production`: app vẫn khởi động và âm thầm nối vào DB local thay vì fail-fast. |
| Hướng sửa (gợi ý) | Validate toàn bộ biến môi trường ngay đầu file boot (bằng schema như Zod/Joi hoặc hàm kiểm tra bắt buộc khi `NODE_ENV=production`) để dừng ngay nếu thiếu/sai cấu hình. |
| Liên quan | `SB-05` |

> Tự hỏi: Vì sao fail-fast (crash ngay lúc khởi động) lại tốt hơn việc âm thầm dùng giá trị mặc định khi chạy trên môi trường thật?

---

## 2. Cron Job (`CRON`)

### CRON-01 · Cron chạy trùng khi có nhiều bản API
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Khách nhận 2–3 email nhắc giỏ hàng bỏ quên giống hệt nhau; admin nhận nhiều báo cáo ngày cùng một thời điểm; cùng một đơn được đẩy vào queue nhiều lần. |
| Nguyên nhân gốc | Mỗi bản API khởi động bộ `setInterval` riêng trong tiến trình của nó; cờ `isChecking`/`isScanning` chỉ tồn tại trong RAM từng bản nên các bản không biết nhau đang chạy. |
| Trong TMF | Đang dính — [index.js](../../packages/server/src/index.js) khởi động cả 3 cron trên mỗi instance; cờ `isChecking` trong [abandonedCartCron.js](../../packages/server/src/crons/abandonedCartCron.js) và kiểm tra `Outbox.exists` không có khóa phân tán. |
| Cách tái hiện / phát hiện | Mở 2 terminal chạy API server ở 2 port khác nhau trỏ chung 1 MongoDB và Redis; để một giỏ hàng quá hạn rồi theo dõi log của cả 2 terminal khi hết 60 giây. |
| Hướng sửa (gợi ý) | Dùng **distributed lock** trên Redis (`SET key value NX PX ttl`) trước khi chạy cron, hoặc tách cron thành một service scheduler duy nhất / dùng BullMQ Repeatable Jobs kèm `jobId` cố định. |
| Liên quan | PDF Bài 09, `OB-03` |

> Tự hỏi: Nếu server giữ lock Redis bị treo giữa chừng mà không set thời gian hết hạn (TTL) cho lock thì chuyện gì sẽ xảy ra với các lần cron sau?

---

### CRON-02 · Cron chạy chồng khi lượt trước chưa xong
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★ |
| Triệu chứng | Khi số lượng đơn hàng tăng lên hàng chục nghìn, truy vấn tổng hợp báo cáo hoặc quét giỏ hàng mất nhiều phút, lượt cron mới lại kích hoạt đè lên lượt cũ làm DB quá tải dây chuyền. |
| Nguyên nhân gốc | Dùng `setInterval` cố định chu kỳ mà không đợi lượt trước hoàn tất hoặc không có khóa ngăn chạy song song. |
| Trong TMF | Một phần — [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) và [abandonedCartCron.js](../../packages/server/src/crons/abandonedCartCron.js) có cờ RAM (`isScanning`, `isChecking`), nhưng [dailyReportCron.js](../../packages/server/src/crons/dailyReportCron.js) không có cờ chống chồng. |
| Cách tái hiện / phát hiện | Thêm độ trễ giả lập lớn hơn chu kỳ chạy vào `generateDailyReport()` (hoặc chèn lượng lớn đơn hàng) rồi quan sát nhiều job báo cáo dồn liên tiếp vào `daily-report` queue. |
| Hướng sửa (gợi ý) | Thay `setInterval` bằng vòng lặp `setTimeout` (chỉ đặt lịch lượt kế tiếp sau khi `finally` lượt hiện tại xong) hoặc dùng lock kèm TTL lớn hơn thời gian chạy tối đa. |
| Liên quan | `CRON-01`, `CRON-05` |

> Tự hỏi: Nếu dùng `setTimeout` nối đuôi thay cho `setInterval`, điều gì xảy ra nếu có một exception không được `catch` trước khi đặt lịch lượt tiếp theo?

---

### CRON-03 · Lỡ lịch chạy khi server tắt hoặc deploy đúng giờ
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Báo cáo doanh thu ngày hôm qua bị mất trắng không có bản ghi nào, hoặc chiến dịch nhắc giỏ hàng bỏ lỡ toàn bộ khách hàng trong khung giờ bảo trì. |
| Nguyên nhân gốc | `setInterval` chỉ đếm thời gian sống của tiến trình trong RAM; mỗi lần server restart, bộ đếm bị reset về 0 và hoàn toàn không biết lịch trước đó đã chạy hay chưa. |
| Trong TMF | Đang dính — cả 3 cron trong `packages/server/src/crons/` đều dùng `setInterval` thuần, `cronState.lastRunAt` chỉ giữ trong RAM nên mất sạch khi restart. |
| Cách tái hiện / phát hiện | Restart server liên tục mỗi 90 giây: `dailyReportCron` (chu kỳ 2 phút) sẽ không bao giờ chạy được một lần nào. |
| Hướng sửa (gợi ý) | Lưu lịch sử lần chạy thành công cuối cùng (`lastRunAt`, `reportDate`) vào MongoDB; khi scheduler khởi động hoặc chạy định kỳ, kiểm tra các mốc thời gian bị lỡ để chạy bù (idempotent). |
| Liên quan | `CRON-04` |

> Tự hỏi: Nếu thiết kế hệ thống chạy bù cho ngày hôm qua khi server vừa bật lại, làm sao đảm bảo báo cáo ngày hôm qua không bị tổng hợp nhầm dữ liệu của ngày hôm nay?

---

### CRON-04 · Lệch múi giờ làm sai ranh giới ngày trong báo cáo
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Khách Việt Nam đặt mua lúc 00:30 sáng (giờ VN) nhưng báo cáo ngày lại tính doanh thu đó vào ngày hôm trước, hoặc báo cáo cuối ngày gửi lệch 7 tiếng. |
| Nguyên nhân gốc | Dùng `new Date().setHours(0, 0, 0, 0)` phụ thuộc vào múi giờ hệ điều hành của server; phần lớn container Docker và cloud VPS chạy mặc định ở UTC thay vì `Asia/Ho_Chi_Minh` (UTC+7). |
| Trong TMF | Đang dính — [dailyReportCron.js](../../packages/server/src/crons/dailyReportCron.js) dùng `startOfDay.setHours(0, 0, 0, 0)` và `toLocaleDateString('en-CA')` theo giờ cục bộ của máy chạy Node.js. |
| Cách tái hiện / phát hiện | Chạy server với biến môi trường `TZ=UTC`, tạo đơn hàng lúc 01:00 giờ VN (18:00 UTC hôm trước) rồi kiểm tra báo cáo ngày: đơn rơi sai ngày. |
| Hướng sửa (gợi ý) | Chuẩn hóa mọi tính toán ranh giới ngày theo múi giờ nghiệp vụ cố định (ví dụ `Asia/Ho_Chi_Minh` bằng `date-fns-tz` / `luxon`) thay vì dựa vào giờ máy chủ, và lưu DB theo chuẩn UTC. |
| Liên quan | `CRON-03`, `SB-05` |

> Tự hỏi: Nếu shop TMF sau này bán hàng thêm ở Hàn Quốc (UTC+9), nên lấy ranh giới ngày theo giờ server, giờ cửa hàng hay giờ từng chi nhánh?

---

### CRON-05 · Quét toàn bảng không giới hạn khi dữ liệu lớn
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Cứ mỗi 30–60 giây, CPU MongoDB lại vọt lên cao, API đặt hàng và xem sản phẩm bị giật chậm theo chu kỳ; nặng hơn là tiến trình Node.js tràn RAM (OOM). |
| Nguyên nhân gốc | Cron chạy câu `find()` không có `.limit()`, không phân lô (batch) và thiếu index hỗ trợ, khiến mỗi lượt quét nạp toàn bộ bản ghi thỏa điều kiện vào RAM. |
| Trong TMF | Đang dính — [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) gọi `Outbox.find({ status: 'pending' })` không giới hạn; [abandonedCartCron.js](../../packages/server/src/crons/abandonedCartCron.js) gọi `Cart.find(...)` không limit và query `Outbox.exists(...)` lặp N+1 lần trong vòng `for`. |
| Cách tái hiện / phát hiện | Seed khoảng 10.000 giỏ hàng cũ và 5.000 Outbox `pending`, chạy `.explain('executionStats')` trên các truy vấn cron hoặc đo RAM process Node.js khi cron kích hoạt. |
| Hướng sửa (gợi ý) | Thêm `.limit(100)` để xử lý theo từng lô nhỏ, tạo compound index phù hợp (ví dụ `{ status: 1, createdAt: 1 }` trên `Outbox`, `{ updatedAt: 1 }` trên `Cart`), và gom kiểm tra trùng thay vì query trong vòng lặp. |
| Liên quan | PDF Bài 12, `OB-05` |

> Tự hỏi: Khi giới hạn `.limit(100)` cho Outbox `pending`, chuyện gì xảy ra nếu 100 bản ghi đầu tiên đều bị lỗi kẹt lại mãi ở trạng thái `pending`?

---

### CRON-06 · Cron chết im lặng, không có cảnh báo
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Không ai biết job nhắc giỏ hàng hoặc đồng bộ Outbox đã ngừng chạy từ tuần trước cho đến khi đối soát cuối tháng thấy doanh thu tụt hoặc hàng loạt đơn treo. |
| Nguyên nhân gốc | Lỗi trong cron chỉ được `console.warn` rồi nuốt mất hoặc trạng thái chỉ lưu trong biến nhớ cục bộ, không có hệ thống giám sát chủ động báo khi cron quá hạn không chạy. |
| Trong TMF | Đang dính — `cronState` trong các file cron chỉ xem được khi chủ động gọi `/api/health`; khi gặp lỗi chỉ ghi `console.warn` và cập nhật `lastWarning`. |
| Cách tái hiện / phát hiện | Cố tình làm sai URI hoặc ngắt mạng tạm thời lúc cron chạy, không mở terminal xem log: toàn bộ hệ thống không phát cảnh báo nào cho admin. |
| Hướng sửa (gợi ý) | Áp dụng mô hình "dead man's switch" / heartbeat (mỗi lần cron chạy xong ghi mốc thời gian vào DB/Redis hoặc ping endpoint giám sát) và cảnh báo nếu quá `2 x interval` chưa thấy nhịp mới. |
| Liên quan | `OB-04` |

> Tự hỏi: Tại sao việc kiểm tra "cron vẫn đang bật (`running: true`)" lại không đủ để kết luận cron đang hoạt động bình thường?

---

## 3. Queue (`Q`)

### Q-01 · Backlog hàng đợi khi tốc độ đặt đơn vượt tốc độ xử lý
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Đợt Flash Sale khách đặt hàng báo thành công ngay, nhưng phải chờ 5–10 phút sau đơn mới chuyển từ `pending` sang `completed` và mới nhận được email xác nhận. |
| Nguyên nhân gốc | Tốc độ sản sinh job (`arrival rate`) lớn hơn tốc độ tiêu thụ của worker (`processing rate`). Hàng đợi ngày càng phình dài. |
| Trong TMF | Đang dính — [orderWorker.js](../../packages/server/src/workers/orderWorker.js) chạy với `concurrency: 1` và `setTimeout(1000)` mỗi job, tức tối đa chỉ xử lý được 1 đơn/giây (~60 đơn/phút). |
| Cách tái hiện / phát hiện | Gửi đồng loạt 30 request `POST /api/orders` trong 2 giây; theo dõi số lượng `waiting` trong Redis Commander hoặc đo độ trễ từ `order.createdAt` đến lúc log `completed` (đơn thứ 30 phải chờ ~30 giây). |
| Hướng sửa (gợi ý) | Đo bước gây chậm thật sự trong worker; nếu do chờ I/O thì tăng `concurrency` hợp lý hoặc chạy nhiều worker container song song (cùng với sửa race condition ở `W-05`), đồng thời theo dõi chỉ số `waiting` và tuổi của job cũ nhất. |
| Liên quan | PDF Bài 05, `W-05` |

> Tự hỏi: Nếu bước xử lý trong Worker nặng CPU chứ không phải chờ I/O, việc tăng `concurrency` trong cùng 1 tiến trình Node.js có giúp xử lý nhanh hơn không?

---

### Q-02 · Job bị đẩy trùng cho cùng một đơn hàng
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Cùng một `orderId` xuất hiện 2 job nằm chờ trong `order-processing`, dẫn tới worker xử lý lại đơn hàng vừa xong hoặc gây nghẽn hàng đợi lúc đông khách. |
| Nguyên nhân gốc | Producer gọi `queue.add()` mà không gắn định danh duy nhất `jobId`; hoặc cơ chế quét bù (relay) thấy đơn chưa `completed` nên đẩy thêm bản sao trong khi job gốc vẫn đang nằm chờ trong queue. |
| Trong TMF | Đang dính — [orderController.js](../../packages/server/src/controllers/orderController.js) gọi `orderQueue.add('process-order', { orderId })` không có `jobId`; [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) cũng đẩy lại nếu đơn chưa `completed`/`processing` (trùng với job đang `waiting` khi backlog cao). |
| Cách tái hiện / phát hiện | Tạm tắt worker hoặc tạo backlog > 30 giây bằng cách gửi 40 đơn liên tiếp; đợi `outboxProcessor` chạy lượt quét 30s rồi kiểm tra queue `order-processing` sẽ thấy cùng `orderId` có 2 job. |
| Hướng sửa (gợi ý) | Truyền option `{ jobId: orderId }` khi gọi `orderQueue.add(...)` để BullMQ tự động chống trùng tại Redis (nếu job có ID đó chưa hoàn tất/chưa bị xóa thì không thêm bản thứ hai). |
| Liên quan | `OB-02`, `W-01` |

> Tự hỏi: Vì sao `jobId` của BullMQ chỉ chống trùng được khi job cũ vẫn còn nằm trong Redis, và chuyện gì xảy ra nếu bật `removeOnComplete: true`?

---

### Q-03 · Poison message và bão retry đồng loạt (thundering herd)
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Một job bị lỗi dữ liệu (không tìm thấy đơn hoặc sai định dạng) vẫn bị thử đi thử lại 3 lần vô ích; hoặc khi cổng thanh toán/SMTP vừa hồi phục sau sự cố, hàng trăm job lỗi cùng lúc ập vào thử lại làm dịch vụ đó sập tiếp lần 2. |
| Nguyên nhân gốc | Không phân biệt lỗi nghiệp vụ (không thể tự khỏi) với lỗi tạm thời; các job dùng lịch backoff cố định giống hệt nhau nên bật dậy cùng một thời điểm. |
| Trong TMF | Đang dính — trong [orderWorker.js](../../packages/server/src/workers/orderWorker.js), trường hợp không tìm thấy đơn ném `new Error(...)` bình thường nên [orderQueue.js](../../packages/server/src/queues/orderQueue.js) vẫn retry 3 lần; backoff dùng delay cố định `1000ms` không có jitter. |
| Cách tái hiện / phát hiện | Đẩy một job chứa `orderId` không tồn tại vào `order-processing`: quan sát log thấy worker chạy thất bại đủ 3 lần mất tổng cộng 7 giây vô ích trước khi dừng. |
| Hướng sửa (gợi ý) | Với lỗi dữ liệu/nghiệp vụ không thể tự sửa, ném `UnrecoverableError` của BullMQ để chuyển thẳng sang failed không retry; với lỗi tạm thời, dùng backoff có thêm yếu tố ngẫu nhiên (jitter) để phân tán thời điểm retry. |
| Liên quan | `Q-04`, `W-06` |

> Tự hỏi: Hãy phân loại 3 ví dụ lỗi trong shop thời trang TMF: lỗi nào nên retry, lỗi nào phải dừng retry ngay lập tức?

---

### Q-04 · Mất dấu job lỗi và thiếu Dead Letter Queue để xử lý lại
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Đợt sale lớn có 80 đơn bị lỗi gửi email hoặc lỗi trừ kho do sự cố mạng; 50 job giữ lại mới nhất bị đẩy trôi 30 job lỗi trước đó, admin không có cách nào tìm lại hay bấm chạy lại. |
| Nguyên nhân gốc | Cấu hình xóa bớt job failed (`removeOnFail: 50`) nhưng không chuyển các job hết lượt retry sang nơi lưu trữ bền vững (Dead Letter Queue / DB) và không có API/giao diện thao tác lại. |
| Trong TMF | Đang dính — [orderQueue.js](../../packages/server/src/queues/orderQueue.js) và [emailQueue.js](../../packages/server/src/queues/emailQueue.js) đều đặt `removeOnFail: 50`; chưa có endpoint hay tab trên Admin Dashboard để xem và retry job failed. |
| Cách tái hiện / phát hiện | Tạo 60 job cố ý lỗi liên tiếp vào `order-processing`: kiểm tra Redis chỉ còn 50 job cuối, 10 job đầu biến mất hoàn toàn không còn dấu vết lý do lỗi. |
| Hướng sửa (gợi ý) | Giữ log lỗi/payload vào collection `DeadLetter` trong MongoDB khi job đạt ngưỡng retry cuối cùng, hoặc dùng `removeOnFail: { age: ... }` kết hợp xây API xem danh sách failed job và kích hoạt `job.retry()` trên Admin Dashboard. |
| Liên quan | `INF-02`, `OB-04` |

> Tự hỏi: Nếu giữ lại 100% job failed trong Redis mãi mãi mà không đưa về MongoDB, hệ lụy gì sẽ xảy ra sau vài tháng chạy production?

---

### Q-05 · Payload job phình to và mang dữ liệu cũ
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | RAM Redis tăng nhanh bất thường khi đơn hàng có nhiều sản phẩm/thuộc tính; email xác nhận đôi khi hiển thị thông tin cũ nếu khách kịp sửa/hủy đơn trong lúc job đang chờ trong queue. |
| Nguyên nhân gốc | Nhét toàn bộ object lớn (danh sách sản phẩm, địa chỉ, metadata) vào payload của job thay vì chỉ truyền ID rồi để worker đọc dữ liệu mới nhất từ DB lúc thực thi. |
| Trong TMF | Đang dính — [orderWorker.js](../../packages/server/src/workers/orderWorker.js) đẩy đầy đủ `customerEmail`, `customerName`, `orderNumber`, `totalAmount`, `items` vào `emailQueue` (trong khi `orderQueue` truyền gọn chỉ `{ orderId }`). |
| Cách tái hiện / phát hiện | Tạo đơn hàng có 50 dòng sản phẩm và kiểm tra kích thước JSON của job trong `email-notification` qua Redis Commander so với `order-processing`. |
| Hướng sửa (gợi ý) | Chỉ truyền định danh nhẹ (`{ orderId }`) cho các tác vụ cần trạng thái mới nhất (claim-check pattern); chỉ snapshot dữ liệu vào payload nếu bắt buộc cần đóng băng đúng nội dung tại thời điểm phát sự kiện. |
| Liên quan | `INF-02` |

> Tự hỏi: Khi nào thì truyền mỗi `orderId` là tốt hơn, và trường hợp nào lại bắt buộc phải snapshot nội dung ngay vào payload?

---

### Q-06 · Đảo thứ tự xử lý khi tăng concurrency hoặc retry
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Khách bấm đặt đơn rồi bấm hủy ngay sau 1 giây, nhưng job hủy đơn chạy xong trước, sau đó job tạo/xác nhận đơn mới retry thành công và ghi đè lại thành `completed`. |
| Nguyên nhân gốc | Queue chỉ đảm bảo FIFO tương đối ở đầu vào khi có 1 worker tuần tự; khi có từ 2 worker trở lên, hoặc job trước gặp lỗi phải chờ retry, job đến sau sẽ vượt lên chạy xong trước. |
| Trong TMF | Chưa áp dụng — hiện tại TMF chưa có API hủy đơn qua queue và `orderWorker` đang để `concurrency: 1`; vấn đề sẽ xuất hiện ngay khi tăng `concurrency` hoặc thêm loại job cập nhật trạng thái cùng một đơn. |
| Cách tái hiện / phát hiện | Giả lập đẩy 2 job cho cùng 1 `orderId`: job A (xác nhận, bị delay/retry) và job B (hủy đơn) khi worker có `concurrency >= 2`: job B hoàn tất trước rồi bị job A ghi đè. |
| Hướng sửa (gợi ý) | Không dựa vào thứ tự hàng đợi để đảm bảo tính đúng trạng thái: dùng state machine có kiểm tra trạng thái hợp lệ khi update DB (chỉ cho `pending → processing`, không cho `cancelled → completed`), kèm `version` / timestamp. |
| Liên quan | `W-01`, `W-05` |

> Tự hỏi: Ngoài việc kiểm tra state machine trong DB, làm sao để chỉ 1 job được xử lý cho cùng một `orderId` tại một thời điểm nếu có 5 worker đang chạy?

---

### Q-07 · Redis lỗi lúc enqueue khiến API tạo đơn bị treo chờ timeout
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Khi Redis sập hoặc mất mạng chập chờn, người dùng bấm "Đặt hàng" thấy vòng xoay quay mãi hàng chục giây dù đơn hàng đã được lưu xong vào MongoDB. |
| Nguyên nhân gốc | API `await queue.add(...)` trước khi trả HTTP response, trong khi kết nối `IORedis` dùng chung với Worker bắt buộc cấu hình `maxRetriesPerRequest: null` (chờ kết nối lại vô thời hạn thay vì fail nhanh). |
| Trong TMF | Đang dính — [orderController.js](../../packages/server/src/controllers/orderController.js) `await orderQueue.add(...)` dùng chung `redisConnection` từ [redis.js](../../packages/server/src/config/redis.js) có `maxRetriesPerRequest: null`. |
| Cách tái hiện / phát hiện | Dừng container `tmf-redis` bằng `docker stop tmf-redis`, sau đó gửi `POST /api/orders` và đo thời gian chờ response của HTTP request. |
| Hướng sửa (gợi ý) | Tách riêng kết nối Redis cho Producer (API) với `enableOfflineQueue: false` và timeout ngắn (hoặc `Promise.race` giới hạn vài trăm ms); nếu Redis chậm/lỗi thì trả 201 ngay và để Outbox Relay đẩy bù sau. |
| Liên quan | PDF Bài 07, `OB-01`, `OB-02` |

> Tự hỏi: Tại sao BullMQ Worker bắt buộc `maxRetriesPerRequest: null`, còn phía API Producer lại không nên dùng cấu hình đó?

---

## 4. Worker (`W`)

### W-01 · Worker không idempotent (trừ kho hoặc gửi mail 2 lần)
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Một đơn hàng nhưng khách nhận 2–3 email xác nhận giống nhau, hoặc sau khi thêm logic trừ tồn kho thì đơn đó bị trừ số lượng áo 2 lần. |
| Nguyên nhân gốc | BullMQ đảm bảo cơ chế **at-least-once delivery** (ít nhất 1 lần); nếu job chạy xong phần nghiệp vụ nhưng bị ngắt trước lúc báo hoàn tất, hoặc bị đẩy trùng, worker sẽ chạy lại hàm xử lý từ đầu mà không kiểm tra trạng thái trước đó. |
| Trong TMF | Đang dính — [orderWorker.js](../../packages/server/src/workers/orderWorker.js) không kiểm tra `if (order.status === 'completed') return;` ở đầu job, luôn chạy lại bước lưu trạng thái và gọi `emailQueue.add(...)`. |
| Cách tái hiện / phát hiện | Đặt `orderWorker` tạo email rồi cố tình ném lỗi ở dòng cập nhật Outbox (`OB` bước 6), hoặc gọi lại `orderQueue.add` cho một đơn đã `completed`: terminal sẽ in thêm một email xác nhận mới. |
| Hướng sửa (gợi ý) | Thiết kế worker **idempotent**: chỉ cho phép chuyển trạng thái bằng cập nhật có điều kiện (`findOneAndUpdate({ _id, status: 'pending' }, { status: 'processing' })`), và lưu khóa duy nhất (như `orderId + eventType`) trước khi gửi email. |
| Liên quan | PDF Bài 06, `Q-02`, `OB-02` |

> Tự hỏi: Nếu dùng `if (order.status === 'completed') return;` nhưng không dùng cập nhật điều kiện nguyên tử, điều gì xảy ra nếu 2 worker cùng đọc thấy `pending` cùng lúc?

---

### W-02 · Stalled job do tác vụ nặng CPU chặn event loop quá hạn lock
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Job đang chạy dở bỗng bị BullMQ đánh dấu là "stalled" và cấp cho worker khác chạy lại song song, cuối cùng lỗi `Missing lock for job` dù worker đầu không hề crash. |
| Nguyên nhân gốc | BullMQ giữ một khóa (`lockDuration`, mặc định 30s) cho mỗi job đang chạy và định kỳ gia hạn lock; nếu code trong worker có vòng lặp đồng bộ nặng CPU (tạo PDF lớn, xử lý ảnh, regex nặng) làm nghẽn event loop Node.js, timer gia hạn lock không chạy kịp. |
| Trong TMF | Chưa áp dụng — các worker hiện tại nhẹ (giả lập `setTimeout`), nhưng sẽ gặp ngay khi thêm tác vụ xuất báo cáo/CSV lớn hoặc render hóa đơn PDF, nhất là khi chạy chung process với API. |
| Cách tái hiện / phát hiện | Chèn một vòng lặp tính toán đồng bộ nặng (~35 giây) vào trong hàm xử lý của worker với `lockDuration` mặc định 30s và quan sát event `stalled` / `failed`. |
| Hướng sửa (gợi ý) | Không chạy tác vụ CPU nặng đồng bộ trên main thread Node.js: tách sang `worker_threads` / tiến trình riêng, chia nhỏ dữ liệu xử lý bất đồng bộ (`setImmediate`), hoặc cấu hình `lockDuration` phù hợp kèm thiết kế idempotent. |
| Liên quan | `W-03`, `W-01` |

> Tự hỏi: Tại sao BullMQ phải có cơ chế phát hiện "stalled job" thay vì cứ tin rằng worker đang giữ job sẽ luôn làm xong?

---

### W-03 · Worker chạy chung process với API server
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Khi Worker xử lý hàng loạt báo cáo hoặc gặp lỗi tràn bộ nhớ (`Out of Memory` / uncaught exception), toàn bộ website và API xem sản phẩm/giỏ hàng cũng chết theo; không thể mở rộng riêng Worker lúc sale. |
| Nguyên nhân gốc | Nhúng trực tiếp worker vào chung một tiến trình Node.js với Express API server; cả hai chia sẻ chung 1 CPU thread, 1 vùng RAM và 1 vòng đời crash/restart. |
| Trong TMF | Đang dính — [index.js](../../packages/server/src/index.js) import trực tiếp `orderWorker.js`, `emailWorker.js`, `reportWorker.js` để chạy cùng API server. |
| Cách tái hiện / phát hiện | Kích hoạt một lỗi chưa bắt hoặc cấp phát bộ nhớ lớn bên trong `reportWorker.js` và thử gửi `GET /api/products`: toàn bộ API ngưng phản hồi cùng lúc. |
| Hướng sửa (gợi ý) | Tách entry point riêng cho worker (ví dụ `packages/server/src/worker.js` chỉ nạp kết nối DB, Redis và các worker) để chạy thành container/tiến trình độc lập với API server. |
| Liên quan | `INF-05`, `W-02`, `W-04` |

> Tự hỏi: Nếu tách Worker sang file `worker.js` chạy riêng, file `index.js` của API Server còn cần import những gì từ `queues/` và `workers/`?

---

### W-04 · Shutdown không đợi worker xử lý xong job đang chạy
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Mỗi lần deploy bản mới hoặc bấm Ctrl+C tắt server đúng lúc có đơn đang xử lý, đơn hàng bị kẹt ở trạng thái `processing` hoặc văng lỗi đóng kết nối giữa chừng. |
| Nguyên nhân gốc | Tiến trình đóng kết nối Redis và MongoDB ngay lập tức mà không báo cho BullMQ Worker ngừng nhận job mới và chờ job đang xử lý hoàn tất. |
| Trong TMF | Đang dính — [shutdown.js](../../packages/server/src/config/shutdown.js) dừng cron và đóng HTTP server rồi gọi thẳng `redisConnection.quit()` và `mongoose.connection.close()`, chưa gọi `worker.close()`. |
| Cách tái hiện / phát hiện | Gửi một đơn hàng mới, trong vòng 500ms đầu (lúc `orderWorker` đang ở trạng thái `processing` chờ 1s) nhấn `Ctrl+C` tắt server; kiểm tra DB sẽ thấy đơn kẹt ở `processing`. |
| Hướng sửa (gợi ý) | Lưu reference các worker và gọi `await Promise.all([orderWorker.close(), emailWorker.close(), reportWorker.close()])` **trước** khi đóng Redis và MongoDB trong hàm shutdown (đảm bảo timeout tổng đủ dài). |
| Liên quan | PDF Bài 08, `W-03` |

> Tự hỏi: Thứ tự đóng đúng khi shutdown tiến trình vừa có HTTP, Cron, Worker, Redis, MongoDB là gì và tại sao không được đóng MongoDB trước `worker.close()`?

---

### W-05 · Race condition làm âm tồn kho khi tăng concurrency
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Một mẫu áo chỉ còn đúng 1 chiếc size M cuối cùng, nhưng đợt Flash Sale có 2 khách cùng đặt và cả 2 đơn đều được xác nhận thành công, tồn kho xuống `-1`. |
| Nguyên nhân gốc | Nhiều worker chạy song song theo mẫu "đọc số lượng → kiểm tra trong code JS → ghi trừ kho" (`read-modify-write`), cả 2 đều đọc thấy còn 1 chiếc trước khi bên kia kịp lưu 0. |
| Trong TMF | Chưa áp dụng — [Product.js](../../packages/server/src/models/Product.js) mới có `inStock: Boolean` chứ chưa có tồn kho theo size, và [orderWorker.js](../../packages/server/src/workers/orderWorker.js) đang đặt `concurrency: 1` với `setTimeout` giả lập. Sẽ dính ngay khi làm chức năng trừ kho thật và tăng concurrency. |
| Cách tái hiện / phát hiện | Thêm trường `stock: 1` cho sản phẩm, viết logic kiểm tra `if (product.stock >= qty)` rồi lưu, tăng `concurrency: 5` và bắn 10 request đặt cùng lúc sẽ thấy kho bị âm. |
| Hướng sửa (gợi ý) | Thay kiểm tra trên JS bằng cập nhật nguyên tử tại MongoDB: dùng `findOneAndUpdate({ _id, 'variants.stock': { $gte: qty } }, { $inc: { 'variants.$.stock': -qty } })`; nếu trả về `null` thì hủy đơn vì hết hàng. |
| Liên quan | PDF Bài 01, PDF Bài 02, `Q-01` |

> Tự hỏi: Nếu một đơn hàng có 3 sản phẩm khác nhau, sản phẩm 1 và 2 trừ kho thành công nhưng sản phẩm 3 hết hàng, xử lý sao để không làm mất tồn kho của sản phẩm 1 và 2?

---

### W-06 · Gọi dịch vụ ngoài không timeout và không rate limit
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Worker bị treo cứng vô thời hạn khi API nhà vận chuyển hoặc SMTP server lag không phản hồi; hoặc khi có 500 đơn cùng lúc, `emailWorker` xả quá nhanh khiến nhà cung cấp email khóa tài khoản vì trả lỗi `429 Too Many Requests`. |
| Nguyên nhân gốc | Gọi HTTP/SMTP ra ngoài mà không đặt `timeout` cho socket/request và không giới hạn tần suất tiêu thụ của worker. |
| Trong TMF | Chưa áp dụng — [emailWorker.js](../../packages/server/src/workers/emailWorker.js) đang `console.log` giả lập với `concurrency: 3`, chưa có cấu hình `limiter` hay `AbortController` timeout cho dịch vụ ngoài. |
| Cách tái hiện / phát hiện | Trỏ worker gọi tới một mock server cố tình treo không trả lời hoặc trả `429` sau 10 request/giây để quan sát toàn bộ slot concurrency của worker bị chiếm hết. |
| Hướng sửa (gợi ý) | Luôn đặt `timeout` (ví dụ 5–10s) cho mọi lệnh gọi mạng; cấu hình `limiter: { max, duration }` trực tiếp trên BullMQ Worker để ép tốc độ gửi nằm trong ngưỡng cho phép của nhà cung cấp. |
| Liên quan | `Q-03` |

> Tự hỏi: Khác biệt giữa `concurrency: 3` và `limiter: { max: 3, duration: 1000 }` trong BullMQ Worker là gì?

---

## 5. Outbox Pattern (`OB`)

### OB-01 · Ghi Order và Outbox tách rời, không nằm trong transaction
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★★ |
| Triệu chứng | Trong database có đơn hàng trạng thái `pending` đã tạo thành công, nhưng mãi mãi không chuyển sang `completed` và không có bất kỳ bản ghi Outbox nào để relay quét bù. |
| Nguyên nhân gốc | Thực hiện 2 câu lệnh ghi độc lập (`Order.create` rồi mới `Outbox.create`); nếu giữa 2 lệnh server sập hoặc DB gặp lỗi ở bước 2, đơn hàng bị "mồ côi" không có sự kiện đi kèm. |
| Trong TMF | Đang dính — [orderController.js](../../packages/server/src/controllers/orderController.js) gọi tuần tự `await Order.create(...)` (dòng 17) rồi `await Outbox.create(...)` (dòng 32), và [docker-compose.yml](../../docker-compose.yml) đang chạy MongoDB standalone (chưa bật replica set nên chưa dùng được multi-document transaction). |
| Cách tái hiện / phát hiện | Cố tình ném lỗi ngay trước dòng `Outbox.create`: trong DB xuất hiện 1 `Order` mới nhưng bảng `outboxes` có 0 bản ghi tương ứng. |
| Hướng sửa (gợi ý) | Cấu hình MongoDB chạy dạng Replica Set (1 node cũng được trên Compose), mở `mongoose.startSession()` và bọc cả `Order.create`, `Outbox.create` (và xóa/cập nhật Cart) trong `session.withTransaction(...)`. |
| Liên quan | PDF Bài 04, `SB-05` |

> Tự hỏi: Vì sao MongoDB chỉ hỗ trợ transaction nhiều collection (`Order` + `Outbox`) khi chạy Replica Set chứ không hỗ trợ ở chế độ standalone?

---

### OB-02 · Dual write vừa đẩy queue trực tiếp vừa quét Outbox gây trùng
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Một đơn hàng bình thường nhưng relay vẫn có lúc đẩy lại job sang queue, hoặc relay bị crash ngay sau khi đẩy job vào Redis nhưng chưa kịp cập nhật `Outbox.status = 'sent'`, dẫn tới lượt sau đẩy lần nữa. |
| Nguyên nhân gốc | Vừa dùng đường tắt đẩy thẳng vào Redis ngay trong API, vừa dùng Outbox relay chạy song song theo cơ chế **at-least-once**; trạng thái Outbox không được cập nhật cùng pha đẩy job. |
| Trong TMF | Đang dính — [orderController.js](../../packages/server/src/controllers/orderController.js) tự đẩy `orderQueue.add` trong khi Outbox vẫn ở `pending`; [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) sau khi đẩy lại job mới cập nhật `record.status = 'sent'`. |
| Cách tái hiện / phát hiện | Cho API đẩy job thành công nhưng tắt worker (hoặc giả lập ngắt kết nối ngay trước dòng `record.save()` trong `outboxProcessor.js`), xem số lượng job phát sinh cho 1 đơn hàng. |
| Hướng sửa (gợi ý) | Luôn đảm bảo cặp đôi: dùng `jobId` chống trùng ở Producer (`Q-02`) và giữ Consumer/Worker idempotent (`W-01`); cân nhắc đánh dấu trạng thái hoặc chỉ dùng 1 nguồn phát sự kiện nếu độ trễ relay chấp nhận được. |
| Liên quan | `Q-02`, `W-01` |

> Tự hỏi: Nếu bỏ hẳn `orderQueue.add()` trong `orderController` và giao hoàn toàn cho `outboxProcessor` đẩy job, ưu điểm và nhược điểm về trải nghiệm người dùng là gì?

---

### OB-03 · Nhiều Outbox relay cùng nhặt 1 bản ghi khi scale
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Khi chạy 2 bản backend trở lên, cả 2 bản cùng quét thấy một bản ghi `Outbox` đang `pending` tại cùng mili-giây và cùng đẩy job ra queue rồi cùng xử lý sự kiện đó. |
| Nguyên nhân gốc | Mẫu đọc danh sách `pending` (`Outbox.find`) rồi vòng lặp cập nhật sau không có khóa hay bước "giành quyền sở hữu" (claim) ở cấp database. |
| Trong TMF | Đang dính — [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) gọi `Outbox.find({ status: 'pending' })` và xử lý trực tiếp trên từng bản ghi; nếu chạy 2 instance sẽ cùng đọc chung một tập bản ghi. |
| Cách tái hiện / phát hiện | Chạy 2 tiến trình gọi `processOutbox()` cùng lúc khi trong DB có 1 bản ghi `Outbox` `pending`: cả 2 tiến trình đều log `Da day lai job cho don ...` cho cùng một bản ghi. |
| Hướng sửa (gợi ý) | Dùng **atomic claim** với `Outbox.findOneAndUpdate({ status: 'pending' }, { status: 'processing', lockedAt: new Date() })` (kèm xử lý giải phóng lock nếu quá hạn) hoặc khóa phân tán trước khi quét. |
| Liên quan | `CRON-01`, `OB-02` |

> Tự hỏi: Nếu bản ghi Outbox được chuyển sang trạng thái `processing` để claim nhưng server relay bị sập điện ngay lúc đó, làm sao bản ghi đó được nhặt lại?

---

### OB-04 · Bản ghi Outbox `failed` bị bỏ rơi vĩnh viễn, không retry
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Chỉ vì một trục trặc mạng ngắn hạn ở lần quét đầu tiên, bản ghi Outbox chuyển sang `failed` và nằm chết mãi trong DB; đơn hàng tương ứng không bao giờ được tự phục hồi. |
| Nguyên nhân gốc | Khối `catch` của relay đánh dấu `status: 'failed'` ngay lần lỗi đầu tiên mà không phân biệt lỗi tạm thời, không lưu số lần thử (`attempts`) hay thời điểm thử lại (`nextRetryAt`). |
| Trong TMF | Đang dính — trong [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js), mọi lỗi rơi vào `catch (recordErr)` đều gán ngay `record.status = 'failed'` (và [Outbox.js](../../packages/server/src/models/Outbox.js) chưa có field `attempts`, `lastError`, `nextRetryAt`). |
| Cách tái hiện / phát hiện | Tạo một bản ghi Outbox có lỗi kết nối tạm thời lúc `processOutbox` chạy: sau 1 lần lỗi duy nhất, trạng thái chuyển thành `failed` và các chu kỳ 30s tiếp theo bỏ qua hoàn toàn. |
| Hướng sửa (gợi ý) | Thêm `attempts`, `maxAttempts`, `nextRetryAt`, `lastError` vào [Outbox.js](../../packages/server/src/models/Outbox.js); giữ `status: 'pending'` khi chưa vượt `maxAttempts` và tăng dần `nextRetryAt` (exponential backoff), chỉ đẩy sang `failed` khi hết lượt. |
| Liên quan | `Q-03`, `Q-04` |

> Tự hỏi: Khi gặp lỗi như `Order` bị xóa nhầm hoặc `eventType` không hợp lệ, Outbox Processor có nên retry đủ `maxAttempts` hay đánh dấu `failed` ngay?

---

### OB-05 · Bảng Outbox phình to và độ trễ polling 30 giây
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Bảng `outboxes` tích tụ hàng triệu bản ghi `sent` cũ làm chậm mọi truy vấn thống kê trên Admin Dashboard; đồng thời khi Redis vừa lỗi ở API, đơn hàng phải đợi tới tối đa 30 giây mới được relay cứu. |
| Nguyên nhân gốc | Không có chính sách dọn dẹp dữ liệu `sent` cũ (TTL) và chưa đặt index trên cặp trường truy vấn; việc quét định kỳ (polling) luôn có độ trễ tỉ lệ với chu kỳ quét. |
| Trong TMF | Một phần — [Outbox.js](../../packages/server/src/models/Outbox.js) chưa khai báo index `{ status: 1, createdAt: 1 }` hay TTL index trên `processedAt`; chu kỳ quét trong [outboxProcessor.js](../../packages/server/src/crons/outboxProcessor.js) cố định `30s`. |
| Cách tái hiện / phát hiện | Bơm 100.000 bản ghi `sent` vào collection `outboxes` rồi chạy `Outbox.find({ status: 'pending' }).explain('executionStats')` sẽ thấy MongoDB phải quét toàn bảng (`COLLSCAN`). |
| Hướng sửa (gợi ý) | Thêm compound index `{ status: 1, createdAt: 1 }` để quét `pending` tức thì; thêm partial TTL index (`expireAfterSeconds` trên `processedAt` với điều kiện `status: 'sent'`) để MongoDB tự xóa lịch sử cũ; cân nhắc MongoDB Change Streams nếu muốn giảm độ trễ relay về gần 0ms. |
| Liên quan | `CRON-05` |

> Tự hỏi: Giữa việc dùng Polling mỗi 5–30 giây và dùng MongoDB Change Streams cho Outbox Relay, đánh đổi về độ phức tạp vận hành là gì?

---

## 6. Sandbox (`SB`)

### SB-01 · Sandbox dùng chung DB/Redis với dữ liệu thật
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Doanh thu trên Admin Dashboard bất ngờ tăng vọt do nhân viên QA/dev đặt hàng test; hoặc khi test tính năng xóa giỏ hàng/reset seed thì bay luôn dữ liệu thật của khách. |
| Nguyên nhân gốc | Môi trường Sandbox trỏ tới cùng chuỗi kết nối `MONGODB_URI`, cùng `REDIS_URL` và cùng tên queue (`order-processing`) với môi trường chính. |
| Trong TMF | Đang dính — [sandbox.js](../../packages/server/src/config/sandbox.js) chỉ gắn cờ `SANDBOX_MODE=true` dùng chung hoàn toàn DB và Redis; chưa tách database, Docker profile riêng hay `prefix` queue cho BullMQ. |
| Cách tái hiện / phát hiện | Bật chế độ Sandbox hoặc tạo môi trường thử thứ 2 trỏ về cùng `.env`, đặt 1 đơn hàng thử hoặc chạy seed: dữ liệu trên môi trường chính bị trộn lẫn hoặc ghi đè. |
| Hướng sửa (gợi ý) | Tách riêng `MONGODB_URI` (database khác tên), dùng Redis DB/prefix riêng cho BullMQ (`prefix: 'tmf-sandbox'`), và cấu hình Docker Compose profile `sandbox` chạy cặp Mongo/Redis độc lập. |
| Liên quan | PDF Bài 10, `SB-02` |

> Tự hỏi: Nếu dùng chung 1 instance Redis cho cả Production và Sandbox nhưng đổi option `prefix` của BullMQ, còn rủi ro nào về tài nguyên và bảo mật?

---

### SB-02 · Sandbox chỉ chặn HTTP, nhưng cron và worker vẫn ghi DB
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★ |
| Triệu chứng | Bật `SANDBOX_MODE=true` với mục đích "chỉ cho đọc, cấm thay đổi dữ liệu", nhưng kiểm tra DB vẫn thấy cron ghi thêm bản ghi `CART_ABANDONED`, chạy báo cáo, và worker vẫn xử lý chuyển trạng thái đơn. |
| Nguyên nhân gốc | Middleware Sandbox chỉ chặn ở tầng HTTP (`POST`/`PUT`/`PATCH`/`DELETE`), bỏ quên các tiến trình chạy ngầm không đi qua HTTP là Cron Job và Worker. |
| Trong TMF | Đang dính — [sandbox.js](../../packages/server/src/config/sandbox.js) chỉ chặn tại `sandboxMiddleware` trên Express, trong khi [index.js](../../packages/server/src/index.js) vẫn khởi động đủ 3 cron và 3 worker bình thường ngay cả khi `isSandbox === true`. |
| Cách tái hiện / phát hiện | Đặt `SANDBOX_MODE=true` trong `.env`, khởi động server và đợi 1–2 phút: log vẫn in `[Abandoned Cart]`, `[Report Worker]` và DB vẫn bị ghi thêm dữ liệu Outbox mới. |
| Hướng sửa (gợi ý) | Kiểm tra cờ `isSandbox` ngay lúc boot trong [index.js](../../packages/server/src/index.js): ở chế độ read-only sandbox thì không khởi động cron ghi dữ liệu và không chạy worker tiêu thụ queue thật (hoặc trỏ sang sandbox DB/queue riêng). |
| Liên quan | PDF Bài 10, `SB-01` |

> Tự hỏi: Nếu muốn chế độ Sandbox **vẫn cho phép** khách test đặt đơn hàng giả lập (`POST /api/orders`) mà không làm bẩn dữ liệu thật, cần thay đổi thiết kế từ `readOnly` sang hướng nào?

---

### SB-03 · Side effect thật (email, thanh toán, SMS) lọt từ môi trường test
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Khi chạy test tự động hoặc tái hiện lỗi từ dữ liệu sao chép, hệ thống gửi hàng loạt email xác nhận đơn hàng giả hoặc gọi nhầm API giao hàng/thanh toán thật tới khách hàng thật. |
| Nguyên nhân gốc | Code tích hợp dịch vụ ngoài gắn trực tiếp API key thật hoặc không dùng lớp trừu tượng (provider adapter) theo môi trường. |
| Trong TMF | Chưa áp dụng — hiện tại [emailWorker.js](../../packages/server/src/workers/emailWorker.js) mới `console.log` ra terminal; nguy cơ sẽ xảy ra ngay khi tích hợp Nodemailer/SendGrid/cổng thanh toán nếu không tách adapter. |
| Cách tái hiện / phát hiện | Khi tích hợp SMTP thật, dùng bản sao DB thật chạy ở local rồi kích hoạt `outboxProcessor` hoặc `abandonedCartCron`: email test sẽ bay thẳng tới email khách hàng thật. |
| Hướng sửa (gợi ý) | Tách lớp `EmailProvider` / `PaymentProvider` theo biến môi trường: ở dev/sandbox bắt buộc dùng hộp thư giả lập (Mailpit, Mailtrap, Ethereal) hoặc sandbox key của cổng thanh toán, kèm kiểm tra chặn gửi ra domain thật. |
| Liên quan | `SB-04` |

> Tự hỏi: Để vừa kiểm thử được giao diện email HTML đẹp mắt ở Sandbox vừa chắc chắn 0% lọt ra ngoài Internet, công cụ nào phù hợp nhất để thêm vào `docker-compose.yml`?

---

### SB-04 · Copy dữ liệu thật của khách (PII) sang môi trường thử nghiệm
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★ / ★★ |
| Triệu chứng | Lập trình viên hoặc tester có toàn bộ họ tên, số điện thoại, email, địa chỉ giao hàng thật của khách trên máy cá nhân khi dump DB về để debug. |
| Nguyên nhân gốc | Lấy thẳng bản backup production đưa sang sandbox/dev mà không qua bước ẩn danh hóa (anonymization) thông tin nhạy cảm. |
| Trong TMF | Chưa áp dụng — hiện tại mới dùng seed data giả lập; sẽ phát sinh khi dự án có dữ liệu người dùng thật cần tái hiện bug. |
| Cách tái hiện / phát hiện | Thử xuất dữ liệu đơn hàng thật về môi trường thử rồi mở `Orders` kiểm tra `customerEmail`, `customerPhone`: thông tin định danh cá nhân hiển thị nguyên vẹn. |
| Hướng sửa (gợi ý) | Không bao giờ dump thẳng bảng khách hàng/đơn hàng thật về local; viết script anonymize sau khi restore (mask số điện thoại, đổi email thành `user_<id>@sandbox.local`, xóa token/mật khẩu) hoặc dùng bộ dữ liệu sinh giả lập quy mô lớn. |
| Liên quan | `INF-04`, `SB-03` |

> Tự hỏi: Ngoài việc bảo vệ quyền riêng tư khách hàng, việc ẩn danh hóa email sang `@sandbox.local` còn giúp ngăn chặn luôn vấn đề nào ở phía trên?

---

### SB-05 · Môi trường dev/sandbox lệch cấu hình so với production
| Mục | Nội dung |
|---|---|
| Phổ biến / Độ khó | ★★★ / ★★ |
| Triệu chứng | Câu kinh điển "trên máy tôi chạy bình thường": chức năng qua hết bài test ở sandbox nhưng vừa đưa lên server chính thì lỗi transaction, lỗi múi giờ hoặc tràn RAM. |
| Nguyên nhân gốc | Dev chạy trực tiếp Node.js ngoài host, MongoDB standalone, Redis không giới hạn RAM và dữ liệu ít ỏi (8 sản phẩm), khác hẳn môi trường thật chạy container, Replica Set, múi giờ UTC và hàng vạn bản ghi. |
| Trong TMF | Đang dính — [docker-compose.yml](../../docker-compose.yml) hiện chạy MongoDB standalone, không giới hạn tài nguyên, múi giờ phụ thuộc máy host, và seed dữ liệu chỉ có 8 sản phẩm. |
| Cách tái hiện / phát hiện | Viết code dùng Mongoose Transaction (hoặc phụ thuộc `TZ=Asia/Ho_Chi_Minh`) chạy trên máy Windows dev thấy ổn, đưa vào Linux container UTC hoặc DB standalone sẽ văng lỗi ngay. |
| Hướng sửa (gợi ý) | Đóng gói cả API & Worker bằng `Dockerfile` trong Compose để đồng nhất môi trường; cấu hình MongoDB Replica Set ngay từ Compose dev, cố định `TZ` và có script seed dữ liệu lớn để test tải. |
| Liên quan | `OB-01`, `CRON-04`, `INF-07` |

> Tự hỏi: Nếu muốn giả lập 10.000 đơn hàng và nhiều instance ngay trên máy cá nhân bằng Docker Compose, phần nào trong dự án hiện tại cần bổ sung đầu tiên?

---

## Lộ trình gợi ý: 10 vấn đề nên tự sửa trước

Thứ tự dưới đây đi từ những lỗi **dễ tái hiện nhất và ảnh hưởng trực tiếp tới đơn hàng** sang các vấn đề về tính bền vững và mở rộng hệ thống:

| Thứ tự | ID | Lý do nên làm ở bước này |
|---|---|---|
| 1 | **Q-02** | Sửa nhanh nhất (thêm `jobId`), giúp hiểu ngay cơ chế chống trùng của BullMQ trên Redis. |
| 2 | **W-01** | Bắt buộc phải đi kèm với `Q-02` để hiểu vì sao "chống trùng ở đầu vào" vẫn chưa đủ nếu Worker không idempotent. |
| 3 | **OB-01** | Học cách bật MongoDB Replica Set trong Docker Compose và viết Transaction bảo vệ `Order` + `Outbox`. |
| 4 | **W-04** | Dễ thấy bug nhất khi bấm `Ctrl+C` lúc đặt đơn; sửa vài dòng trong `shutdown.js` để hiểu vòng đời kết nối. |
| 5 | **INF-01** | Sửa 2 dòng trong `docker-compose.yml` (volume + AOF cho Redis) để không mất sạch hàng đợi khi recreate container. |
| 6 | **CRON-01** | Thử chạy 2 instance API cùng lúc sẽ thấy ngay lỗi trùng lặp, từ đó thực hành khóa phân tán Redis `SET NX PX`. |
| 7 | **OB-03** | Nối tiếp bài học khóa phân tán nhưng ở tầng database với `findOneAndUpdate` atomic claim. |
| 8 | **Q-04** | Tạo API + tab trên Admin Dashboard để xem và retry job lỗi, biến lý thuyết Dead Letter Queue thành công cụ thật. |
| 9 | **W-05** | Thêm số lượng tồn kho thật theo size và bắn script đồng thời để tận mắt chứng kiến race condition và sửa bằng `$inc`. |
| 10 | **SB-02** | Khóa chặt chế độ Sandbox ở cả HTTP, Cron và Worker để môi trường thử không làm bẩn dữ liệu chính. |

---

## Đợt sau (mở rộng khi hoàn thành 6 keyword)

Sau khi đã nắm chắc và tự xử lý được phần lớn các vấn đề ở Đợt 1, bộ vấn đề thực tế Đợt 2 sẽ mở rộng sang các nhóm bài toán chuyên sâu hơn của một trang thương mại điện tử đông khách:

1. **Caching & Cache Stampede**: Cache danh mục sản phẩm/chi tiết áo trên Redis, hết hạn cache đồng loạt lúc cao điểm (thundering herd), lệch dữ liệu cache khi admin sửa giá.
2. **Database Index, Pagination & Contention**: Tối ưu truy vấn danh mục hàng vạn sản phẩm, cursor/offset pagination, tách đọc/ghi khi Admin Dashboard làm chậm luồng checkout (PDF Bài 11–12).
3. **Auth & Bảo mật**: JWT refresh token rotation, thu hồi token khi đổi mật khẩu, chống brute force đăng nhập, bảo vệ route Admin.
4. **Thanh toán & Webhook**: Tích hợp cổng thanh toán (VNPay/MoMo/Stripe), xác thực chữ ký webhook, xử lý callback trùng hoặc đến trễ sau khi khách đã đóng trình duyệt.
5. **Tồn kho nâng cao & Flash Sale**: Giữ hàng tạm thời có thời hạn (inventory reservation TTL 15 phút), giải phóng tồn kho khi hết giờ (PDF Bài 01–02).
6. **Upload & CDN ảnh sản phẩm**: Upload trực tiếp lên object storage (S3/R2) bằng presigned URL, worker resize/nén ảnh bất đồng bộ.
7. **Load Balancing & Scale ngang**: Nginx reverse proxy phân tải nhiều API container, health probe liveness/readiness, zero-downtime deployment.
8. **Observability (Giám sát hệ thống)**: Structured logging kèm `requestId`/`correlationId` xuyên suốt từ API → Queue → Worker, đo độ trễ p95/p99, metrics hàng đợi và cảnh báo.
9. **Tìm kiếm sản phẩm (Search)**: Từ `$regex` chậm chạp trong MongoDB sang text index hoặc search engine chuyên dụng (Meilisearch/Elasticsearch) có dấu tiếng Việt.
