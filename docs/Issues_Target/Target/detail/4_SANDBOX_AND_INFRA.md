# Sandbox & Infra — Giải thích chi tiết

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../4_SANDBOX_AND_INFRA.md)

## Ví dụ thực tế: Shop bán hàng thời trang (tiếp nối Giai đoạn 3)

Ở Giai đoạn 2 và 3, **shop thời trang TMF** đã có đầy đủ Thu ngân (`API Server`), Bảng dán phiếu (`Redis Queue`), Nhân viên kho (`Order Worker`), CSKH (`Email Worker`), Kế toán (`Report Worker`) và 3 quy trình tự động (`Outbox Processor`, `Abandoned Cart Cron`, `Daily Report Cron`).

Nhưng khi chuẩn bị mở cửa cho nhiều người vào xem, cho đối tác trải nghiệm hoặc vận hành hằng ngày, shop lại gặp **5 vấn đề về an toàn & hạ tầng**:

### Cách 1: Chưa có Sandbox & Infra (trước Giai đoạn 4)

> [!CAUTION]
> **🚨 VẤN ĐỀ:**
>
> 1. **Cho đối tác / người lạ vào xem web demo → Họ bấm "Đặt hàng", thêm/sửa/xóa giỏ hàng lung tung**
>    → Dữ liệu rác tràn ngập MongoDB thật ❌
>
> 2. **Một khách (hoặc bot) bấm F5 / spam gọi API 500 lần trong 1 phút**
>    → Thu ngân quá tải, sập luôn cả shop cho những khách bình thường khác ❌
>
> 3. **Dev muốn kiểm tra xem vừa có request nào gọi vào API, thành công hay lỗi, mất bao lâu**
>    → Terminal im re, không có nhật ký từng request lúc dev ❌
>
> 4. **Cuối ngày bấm `Ctrl+C` tắt server như cúp cầu dao đột ngột**
>    → Khách đang đặt hàng dở bị cắt ngang kết nối, 3 đồng hồ Cron đang chạy dở bị đứt, Redis & MongoDB không được đóng đàng hoàng ❌
>
> 5. **Muốn mở giao diện web để soi trực quan bảng dữ liệu MongoDB / Redis khi dev**
>    → Nếu bật sẵn luôn trên mọi môi trường thì tốn RAM và lộ cổng quản trị; nếu không có thì phải gõ lệnh CLI thủ công ❌

Đây chính là đoạn code **ở cuối Giai đoạn 3** trong `packages/server/src/index.js`:

```javascript
// index.js — TRƯỚC Giai đoạn 4
const app = express();

app.use(cors({ origin: config.clientUrl }));
app.use(express.json());
// ❌ Không có requestLogger → không thấy log từng API call
// ❌ Không có rateLimiter → ai spam cũng nhận hết
// ❌ Không có sandboxMiddleware → chế độ demo vẫn cho ghi thẳng vào DB

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/stats', statsRoutes);

connectDB().then(() => {
  startOutboxProcessor();
  startAbandonedCartCron();
  startDailyReportCron();

  app.listen(config.port, () => {
    console.log(`TMF Server chay tai port ${config.port}`);
  });
  // ❌ Không có setupGracefulShutdown → Ctrl+C là cúp điện ngang, không đóng DB/Redis/Cron
});
```

> [!WARNING]
> Trước Giai đoạn 4: Shop đã có quy trình xử lý đơn và cron rất mượt, nhưng **cửa ra vào chưa có bảo vệ & nhật ký**, **chưa có chế độ chỉ-xem để demo an toàn**, **tắt server chưa dọn dẹp gọn gàng**, và **chưa tách biệt công cụ soi DB cho môi trường dev**.

---

### Cách 2: Có Sandbox & Infra (sau Giai đoạn 4)

Shop lắp thêm **3 hệ thống bảo vệ & vận hành hạ tầng**:

```
Luồng 1 (3 lớp gác cổng mọi Request vào API):
  Khách gọi API
    → [1] Camera cửa ra vào (requestLogger): ghi METHOD, đường dẫn, status, ms
    → [2] Bảo vệ đếm lượt (rateLimiter): tối đa 100 request/phút/IP (vượt → 429)
    → [3] Chế độ trưng bày (sandboxMiddleware): nếu SANDBOX_MODE=true → chỉ cho GET (ghi → 403)
    → Vào quầy xử lý (/api/auth, /api/products, /api/cart, /api/orders, /api/stats) ✅

Luồng 2 (Docker Compose Profiles — tách công cụ soi kho lúc dev):
  Chạy bình thường (docker:up):      chỉ bật MongoDB + Redis (nhẹ, gọn)
  Chạy dev có kính soi (docker:dev): bật thêm Mongo Express (:8081) + Redis Commander (:8082) ✅

Luồng 3 (Quy trình đóng cửa an toàn — Graceful Shutdown):
  Nhận tín hiệu tắt (Ctrl+C / SIGTERM)
    → [1] Tắt 3 đồng hồ Cron (clearInterval)
    → [2] Đóng cửa đón khách mới, phục vụ nốt khách đang ở quầy (server.close)
    → [3] Khóa kết nối Redis (redisConnection.quit)
    → [4] Khóa kết nối MongoDB (mongoose.connection.close) → Tắt hoàn toàn ✅
```

**Lợi ích:** Mọi request đều được kiểm soát ngay từ cửa vào, bật chế độ demo chỉ với 1 biến môi trường không lo hỏng dữ liệu, dev có giao diện web soi thẳng MongoDB & Redis khi cần, và tắt server bất kỳ lúc nào cũng không đứt ngang kết nối hay treo tiến trình.

Bây giờ ánh xạ sang code:

| Shop thời trang (TMF) | Hệ thống TMF | Cụ thể là gì |
|---|---|---|
| Camera / sổ nhật ký cửa ra vào | **Request Logger** | `middleware/requestLogger.js` — ghi `[API] METHOD /path STATUS TIMEms` (chỉ dev) |
| Bảo vệ đếm lượt chống chen lấn | **Rate Limiter** | `middleware/rateLimiter.js` — tối đa 100 req/phút/IP, trả `429` nếu vượt |
| Chế độ "Cửa hàng trưng bày" (chỉ xem) | **Sandbox Mode** | `config/sandbox.js` — `SANDBOX_MODE=true` chặn POST/PUT/PATCH/DELETE (`403`) |
| Quy trình đóng cửa cuối ngày an toàn | **Graceful Shutdown** | `config/shutdown.js` — bắt `SIGINT`/`SIGTERM`, đóng Cron → HTTP → Redis → MongoDB |
| Kính soi kho chỉ bật khi cần kiểm tra | **Docker Compose Profiles** | `docker-compose.yml` — `profiles: ["dev"]` với Mongo Express (`8081`) & Redis Commander (`8082`) |
| Bản hướng dẫn điện nước cho nhân viên mới | **`.env.example` & npm scripts** | `.env.example` + `package.json` (`docker:dev`, `docker:dev:down`, `docker:logs`) |

Áp dụng các thuật ngữ của hệ thống TMF vào đúng luồng trên:

```
[1] Request Pipeline (index.js):
    Client ──→ cors ──→ express.json ──→ requestLogger ──→ rateLimiter ──→ sandboxMiddleware ──→ Routes

[2] Docker Infrastructure (docker-compose.yml):
    Default:     mongodb (:27017) + redis (:6379)
    Profile dev: + mongo-express (:8081) + redis-commander (:8082)

[3] Shutdown Pipeline (shutdown.js):
    SIGINT/SIGTERM ──→ clearInterval(3 crons) ──→ server.close() ──→ redis.quit() ──→ mongoose.close() ──→ exit(0)
```

---

## Đi qua code thật — từng dòng

### Phần 1: Thứ tự 3 lớp Middleware "gác cổng" (`packages/server/src/index.js`)

Trong Express, **thứ tự gọi `app.use(...)` quyết định thứ tự xử lý request**. File `packages/server/src/index.js` gắn 3 lớp bảo vệ theo đúng thứ tự:

```javascript
const app = express();

app.use(cors({ origin: config.clientUrl }));
app.use(express.json());
app.use(requestLogger);      // Lớp 1: Bấm giờ & ghi log mọi request (dev)
app.use(rateLimiter);        // Lớp 2: Chặn spam (> 100 req/phút/IP → 429)
app.use(sandboxMiddleware);  // Lớp 3: Nếu SANDBOX_MODE=true, chặn thao tác ghi (→ 403)

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    message: 'TMF API hoat dong',
    sandbox: isSandbox,      // Báo rõ trạng thái Sandbox đang bật hay tắt
    crons: { ... },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/stats', statsRoutes);

app.use(errorHandler);
```

**Vì sao thứ tự này rất quan trọng?**
- `requestLogger` đứng **đầu tiên** (sau `cors` và `express.json()`) → nhờ vậy kể cả request bị `rateLimiter` trả `429` hay bị `sandboxMiddleware` trả `403` thì vẫn được ghi log đầy đủ ra terminal.
- `rateLimiter` đứng **trước** `sandboxMiddleware` và các route → chặn ngay kẻ spam trước khi server tốn công kiểm tra logic hay query MongoDB.
- `sandboxMiddleware` đứng **trước** toàn bộ `/api/products`, `/api/cart`, `/api/orders`, `/api/stats` → không cần sửa từng controller một, chỉ cần chặn tập trung ở một chỗ là toàn bộ API chuyển sang chế độ chỉ đọc.

---

### Phần 2: Request Logger — Nhật ký request dev

File: `packages/server/src/middleware/requestLogger.js`

```javascript
export default function requestLogger(req, res, next) {
  const env = process.env.NODE_ENV || 'development';
  // 1. Chỉ ghi log chi tiết khi đang chạy development
  if (env !== 'development') {
    return next();
  }

  // 2. Bấm đồng hồ lúc request vừa bước vào cửa
  const start = Date.now();

  // 3. ⭐ Đợi tới khi response gửi xong mới tính tổng thời gian & in log
  res.on('finish', () => {
    const duration = Date.now() - start;
    const url = req.originalUrl || req.url;
    console.log(`[API] ${req.method} ${url} ${res.statusCode} ${duration}ms`);
  });

  return next();
}
```

**Vì sao phải dùng `res.on('finish')` mà không `console.log` ngay lập tức?**
- Lúc mới vào `requestLogger`, controller chưa chạy nên chưa biết `res.statusCode` (`200`, `201`, `403`, `429`, `500`...) và cũng chưa biết xử lý tốn bao nhiêu ms.
- Lắng nghe sự kiện `'finish'` của `res` giúp log luôn có đủ: `[API] POST /api/orders 201 18ms` hoặc `[API] POST /api/orders 403 1ms`.

---

### Phần 3: Rate Limiter — Chống spam 100 req/phút/IP

File: `packages/server/src/middleware/rateLimiter.js`

```javascript
export function createRateLimiter(options = {}) {
  const windowMs = options.windowMs ?? 60000;   // Cửa sổ thời gian: 60 giây (1 phút)
  const maxRequests = options.maxRequests ?? 100; // Tối đa 100 request / IP / phút
  const clients = new Map();                      // Bộ nhớ tạm lưu { count, resetTime } theo IP

  // 1. Dọn dẹp định kỳ các IP đã hết hạn để tránh rò rỉ RAM (memory leak)
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [ip, entry] of clients.entries()) {
      if (now > entry.resetTime) {
        clients.delete(ip);
      }
    }
  }, windowMs);

  // ⭐ Không giữ event loop sống khi server đang tắt
  cleanupTimer.unref?.();

  return function rateLimiterMiddleware(req, res, next) {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = clients.get(ip);

    // 2. Khách mới hoặc đã sang phút mới → reset bộ đếm về 1
    if (!entry || now > entry.resetTime) {
      entry = { count: 1, resetTime: now + windowMs };
      clients.set(ip, entry);
    } else {
      entry.count += 1;
    }

    // 3. Gắn header chuẩn để client biết hạn mức còn lại
    const remaining = Math.max(0, maxRequests - entry.count);
    res.setHeader?.('X-RateLimit-Limit', String(maxRequests));
    res.setHeader?.('X-RateLimit-Remaining', String(remaining));
    res.setHeader?.('X-RateLimit-Reset', String(Math.ceil(entry.resetTime / 1000)));

    // 4. ⭐ Vượt quá 100 request trong 1 phút → chặn ngay với mã 429
    if (entry.count > maxRequests) {
      return res.status(429).json({
        success: false,
        message: 'Too Many Requests - Qua nhieu yeu cau, vui long thu lai sau',
      });
    }

    return next();
  };
}
```

Ngoài ra, file export `rateLimiter` mặc định rất linh hoạt:

```javascript
const defaultLimiter = createRateLimiter();

// Có thể dùng trực tiếp `app.use(rateLimiter)`
// hoặc tùy chỉnh riêng cho 1 route: `app.use(rateLimiter({ windowMs: 10000, maxRequests: 5 }))`
export default function rateLimiter(reqOrOptions, res, next) {
  if (typeof res === 'undefined' && typeof next === 'undefined') {
    return createRateLimiter(reqOrOptions);
  }
  return defaultLimiter(reqOrOptions, res, next);
}
```

**Hai điểm kỹ thuật đáng chú ý trong `rateLimiter.js`:**
1. **`cleanupTimer.unref?.()`**: Mặc định `setInterval` làm tiến trình Node.js không thể tự thoát nếu chưa `clearInterval`. Gọi `.unref()` báo với Node rằng *"timer này chỉ để dọn rác ngầm, khi server tắt thì đừng vì nó mà kẹt lại"*.
2. **In-memory `Map` vs Redis**: Hiện tại `clients` lưu trong RAM của 1 server Node.js — cực nhanh và đơn giản cho 1 instance. Khi mở rộng chạy nhiều server song song (load balancer), có thể chuyển bộ đếm này sang Redis để các server dùng chung số đếm.

---

### Phần 4: Sandbox Mode — Chế độ trưng bày chỉ đọc

File: `packages/server/src/config/sandbox.js`

```javascript
export const isSandbox = process.env.SANDBOX_MODE === 'true';

export const sandboxConfig = {
  readOnly: isSandbox,
  maxRequestsPerMinute: 100,
  allowedOrigins: [process.env.CLIENT_URL || 'http://localhost:3000'],
};

/**
 * Chặn các thao tác ghi (POST/PUT/PATCH/DELETE) khi hệ thống đang chạy ở chế độ Sandbox.
 * Chỉ cho phép các request GET đọc dữ liệu.
 */
export function sandboxMiddleware(req, res, next) {
  const active = isSandbox || process.env.SANDBOX_MODE === 'true';
  if (!active) {
    return next();
  }

  if (req.method !== 'GET') {
    return res.status(403).json({
      success: false,
      message: 'Che do Sandbox dang bat: chi cho phep thao tac doc du lieu (GET)',
    });
  }

  return next();
}
```

**Chuyện gì xảy ra khi bật `SANDBOX_MODE=true` trong `.env`?**
- Khi server khởi động, terminal in thêm dòng: `[Sandbox] Che do Sandbox dang bat (chi cho phep GET)`.
- `GET /api/health` trả về `"sandbox": true` (Admin Dashboard hoặc client có thể đọc cờ này để biết đang ở chế độ chỉ đọc).
- Khách xem trang chủ, lọc sản phẩm (`GET /api/products`), xem chi tiết (`GET /api/products/:id`), xem thống kê (`GET /api/stats/dashboard`) → **hoạt động bình thường (`200 OK`)**.
- Ai đó bấm thêm giỏ hàng (`POST /api/cart`), sửa số lượng (`PUT /api/cart/...`), xóa sản phẩm (`DELETE /api/cart/...`) hoặc đặt hàng (`POST /api/orders`) → bị chặn ngay ở cửa với **`403 Forbidden`**, database thật hoàn toàn nguyên vẹn.

---

### Phần 5: Graceful Shutdown — Tắt hệ thống an toàn

File: `packages/server/src/config/shutdown.js`

```javascript
export function setupGracefulShutdown(server, cronIntervals = []) {
  let isShuttingDown = false; // Cờ chống chạy trùng nếu người dùng bấm Ctrl+C 2 lần liên tiếp

  async function shutdown(signal) {
    if (isShuttingDown) {
      return;
    }
    isShuttingDown = true;

    console.log(`[Shutdown] Nhan tin hieu ${signal}, bat dau tat he thong...`);

    // ⭐ Phao cứu sinh 10 giây: nếu đóng bị treo quá 10s thì buộc thoát để không kẹt mãi
    const forceExitTimer = setTimeout(() => {
      console.error('[Shutdown] Qua thoi gian cho, buoc thoat tien trinh');
      process.exit(1);
    }, 10000);
    forceExitTimer.unref?.();

    // Bước 1: Dừng toàn bộ 3 Cron intervals (Outbox, Abandoned Cart, Daily Report)
    if (Array.isArray(cronIntervals)) {
      let stoppedCount = 0;
      for (const interval of cronIntervals) {
        if (interval) {
          clearInterval(interval);
          stoppedCount += 1;
        }
      }
      if (stoppedCount > 0) {
        console.log(`[Shutdown] Da dung ${stoppedCount} cron interval`);
      }
    }

    // Bước 2: Ngừng nhận HTTP request mới, chờ request đang chạy xử lý xong
    if (server && typeof server.close === 'function') {
      await new Promise((resolve) => {
        server.close((err) => {
          if (err) {
            console.error('[Shutdown] Loi dong HTTP server:', err.message);
          } else {
            console.log('[Shutdown] Da dong HTTP server');
          }
          resolve();
        });
      });
    }

    // Bước 3: Đóng kết nối Redis gọn gàng bằng .quit()
    try {
      if (redisConnection && redisConnection.status !== 'end') {
        await redisConnection.quit();
        console.log('[Shutdown] Da dong ket noi Redis');
      }
    } catch (err) {
      console.error('[Shutdown] Loi dong ket noi Redis:', err.message);
      redisConnection?.disconnect();
    }

    // Bước 4: Cuối cùng mới đóng kết nối MongoDB
    try {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
        console.log('[Shutdown] Da dong ket noi MongoDB');
      }
    } catch (err) {
      console.error('[Shutdown] Loi dong ket noi MongoDB:', err.message);
    }

    console.log('[Shutdown] Hoan tat tat he thong');
    process.exit(0);
  }

  process.on('SIGINT', () => shutdown('SIGINT'));   // Khi nhấn Ctrl+C
  process.on('SIGTERM', () => shutdown('SIGTERM')); // Khi Docker / OS ra lệnh dừng
}
```

**Dòng thời gian khi bấm `Ctrl+C` tắt backend:**

```
0ms     Nhận SIGINT → đặt isShuttingDown = true + hẹn phao cứu sinh 10.000ms
1ms     [1] clearInterval 3 cron (Outbox, Abandoned Cart, Daily Report) → không phát sinh job mới
2ms     [2] server.close() → khóa cổng 5000 với khách mới, đợi request đang dở chạy xong
~10ms   [3] redisConnection.quit() → gửi lệnh QUIT, đóng socket Redis sạch sẽ
~20ms   [4] mongoose.connection.close() → đóng pool kết nối MongoDB an toàn
~25ms   [5] process.exit(0) → Thoát êm ru, mã thoát 0 ✅
```

---

### Phần 6: Infrastructure — Docker Compose Profiles, `.env.example` & npm scripts

#### Bước 6A: Docker Compose Profiles (`docker-compose.yml`)

```yaml
services:
  mongodb:
    image: mongo:7
    container_name: tmf-mongodb
    ports:
      - "27017:27017"
    volumes:
      - mongo-data:/data/db
    environment:
      MONGO_INITDB_DATABASE: tmf

  redis:
    image: redis:7-alpine
    container_name: tmf-redis
    ports:
      - "6379:6379"

  mongo-express:
    image: mongo-express:1
    container_name: tmf-mongo-express
    profiles: ["dev"]                 # ⭐ Chỉ chạy khi truyền --profile dev
    ports:
      - "8081:8081"
    environment:
      ME_CONFIG_MONGODB_URL: mongodb://tmf-mongodb:27017/tmf
      ME_CONFIG_BASICAUTH: "false"
    depends_on:
      - mongodb

  redis-commander:
    image: rediscommander/redis-commander:latest
    container_name: tmf-redis-commander
    profiles: ["dev"]                 # ⭐ Chỉ chạy khi truyền --profile dev
    ports:
      - "8082:8081"
    environment:
      REDIS_HOSTS: local:tmf-redis:6379
    depends_on:
      - redis
```

**Vì sao trong `docker-compose.yml` lại ghi `tmf-mongodb:27017` và `tmf-redis:6379` thay vì `localhost`?**
- Bên trong mạng nội bộ Docker Compose, mỗi container là một máy riêng. `localhost` bên trong container `mongo-express` là chính nó, không phải máy thật của bạn.
- Docker Compose tự động tạo DNS nội bộ để các container gọi nhau bằng **tên service hoặc `container_name`** (`tmf-mongodb`, `tmf-redis`). Còn máy thật của bạn truy cập từ trình duyệt thì vào qua cổng map ra ngoài (`localhost:8081`, `localhost:8082`).

#### Bước 6B: Mẫu biến môi trường (`.env.example`) & npm scripts (`package.json`)

File `.env.example` liệt kê đầy đủ 6 biến cần thiết để bất kỳ máy mới nào clone repo về chỉ cần copy sang `.env` là chạy được:

```env
MONGODB_URI=mongodb://localhost:27017/tmf
REDIS_URL=redis://localhost:6379
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000
SANDBOX_MODE=false
```

Và `package.json` ở thư mục gốc bổ sung các lệnh tiện lợi cho Infra:

```json
"docker:up": "docker-compose up -d",
"docker:down": "docker-compose down",
"docker:dev": "docker-compose --profile dev up -d",
"docker:dev:down": "docker-compose --profile dev down",
"docker:logs": "docker-compose logs -f"
```

- Muốn chạy gọn nhẹ (chỉ DB + Redis): `npm run docker:up`
- Muốn soi dữ liệu trực quan trên web: `npm run docker:dev` → mở `http://localhost:8081` (Mongo Express) và `http://localhost:8082` (Redis Commander)
- Muốn tắt sạch toàn bộ (kể cả dev profile): `npm run docker:dev:down`
- Muốn xem log realtime của các container: `npm run docker:logs`

---

## "Tắt server không đứt đơn & Demo không hỏng dữ liệu" — nghĩa là gì?

### Tình huống: Tắt server đúng lúc có khách đang thao tác & Cron sắp chạy

```
1. Khách vừa bấm Đặt hàng (request đang ghi MongoDB)
2. Dev bấm Ctrl+C (gửi SIGINT)
3. Graceful Shutdown vào cuộc:
   - Tắt 3 Cron trước → Không có vòng quét Outbox mới nào bắt đầu nửa chừng ✅
   - Đóng HTTP server → Không nhận khách mới, nhưng CHỜ request đặt hàng đang chạy xong rồi mới đóng ✅
   - Đóng Redis (.quit()) → Dọn sạch kết nối đang mở ✅
   - Đóng MongoDB (.close()) → Đảm bảo dữ liệu đã ghi xong xuôi mới ngắt DB ✅
```

**So sánh nếu không có Graceful Shutdown:**

```
1. Khách đang ghi Order hoặc Outbox Processor đang chạy dở
2. Bấm Ctrl+C → Tiến trình Node chết ngay lập tức
3. HTTP socket bị cắt ngang → Client nhận lỗi rớt mạng
4. Kết nối MongoDB / Redis bị ngắt đột ngột, timer chưa dọn
5. ❌ RỦI RO ĐỨT GÃY DỮ LIỆU GIỮA CHỪNG
```

Quay lại ví dụ shop thời trang:
- **Không có Graceful Shutdown**: Hết giờ là kéo cầu dao tổng cái rụp — khách đang trả tiền ở quầy tối thui, nhân viên đang kiểm kho giật mình bỏ dở.
- **Có Graceful Shutdown**: Treo biển *"Ngừng nhận khách mới"*, tắt đồng hồ báo ca, phục vụ nốt vị khách cuối cùng đang đứng ở quầy, kiểm tra khóa tủ kho & sổ sách xong xuôi rồi mới tắt đèn ra về.

---

### Cách tự test ngay trên máy bạn

1. **Test Sandbox Mode**:
   - Mở file `.env`, đổi `SANDBOX_MODE=true` rồi khởi động lại backend (`npm run dev:server`).
   - Quan sát log khởi động có dòng `[Sandbox] Che do Sandbox dang bat (chi cho phep GET)`.
   - Gọi `GET http://localhost:5000/api/health` → thấy `"sandbox": true`.
   - Vào web `http://localhost:3000`: xem sản phẩm (`GET`) vẫn bình thường, nhưng bấm **Thêm vào giỏ** hoặc **Đặt hàng** (`POST`) → API trả **`403`** và chặn ghi DB.
   - Đổi lại `SANDBOX_MODE=false` sau khi test xong.

2. **Test Rate Limiter & Request Logger**:
   - Bật backend ở chế độ `NODE_ENV=development` (mặc định trong `.env.example`).
   - Gọi thử `curl.exe -i http://localhost:5000/api/products`:
     - Terminal backend in `[API] GET /api/products 200 ...ms`.
     - Response header có đủ `X-RateLimit-Limit: 100`, `X-RateLimit-Remaining: 99`, `X-RateLimit-Reset: ...`.
   - Thử bắn liên tục 105 request trong 1 phút (ví dụ bằng vòng lặp PowerShell `1..105 | ForEach-Object { ... }`) → từ request thứ 101 trở đi nhận HTTP **`429 Too Many Requests`**.

3. **Test Docker Dev Profile**:
   - Chạy `npm run docker:dev` ở thư mục gốc.
   - Mở trình duyệt:
     - `http://localhost:8081` → **Mongo Express** (xem trực quan các collection `products`, `carts`, `orders`, `outboxes`).
     - `http://localhost:8082` → **Redis Commander** (xem các key của BullMQ queue `order-processing`, `email-notification`, `daily-report`).
   - Xong việc tắt bằng `npm run docker:dev:down`.

4. **Test Graceful Shutdown**:
   - Ở terminal đang chạy `npm run dev:server`, bấm **`Ctrl+C`**.
   - Quan sát terminal lần lượt in đúng 4 bước:
     - `[Shutdown] Nhan tin hieu SIGINT, bat dau tat he thong...`
     - `[Shutdown] Da dung 3 cron interval`
     - `[Shutdown] Da dong HTTP server`
     - `[Shutdown] Da dong ket noi Redis`
     - `[Shutdown] Da dong ket noi MongoDB`
     - `[Shutdown] Hoan tat tat he thong`

---

## Tóm tắt bằng 1 hình

```
╔══════════════════════════════════════════════════════════════════════════════╗
║                  TRƯỚC (chỉ có Giai đoạn 3: Cron Job & Outbox)               ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  Client ──→ cors ──→ json ──→ Routes (Ai vào cũng được, spam cũng nhận ❌)   ║
║                                   └── Demo bật lên là ghi thẳng DB thật ❌   ║
║  Terminal: Không có log từng request lúc dev ❌                              ║
║  Ctrl+C:   Ngắt ngang tiến trình, không dọn Cron / HTTP / Redis / Mongo ❌   ║
║  Docker:   Chỉ có DB + Redis, chưa có profile bật UI soi dữ liệu dev ❌      ║
╚══════════════════════════════════════════════════════════════════════════════╝

╔══════════════════════════════════════════════════════════════════════════════╗
║                   SAU (có Giai đoạn 4: Sandbox & Infra)                      ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  [1] 3 lớp Middleware:                                                       ║
║      Client ──→ requestLogger (dev log)                                      ║
║             ──→ rateLimiter (100 req/phút/IP → vượt trả 429) ✅              ║
║             ──→ sandboxMiddleware (SANDBOX_MODE=true → chặn ghi 403) ✅      ║
║             ──→ Routes                                                       ║
║                                                                              ║
║  [2] Docker Compose Profiles:                                                ║
║      docker:up  ──→ mongodb + redis                                          ║
║      docker:dev ──→ + mongo-express (:8081) + redis-commander (:8082) ✅     ║
║                                                                              ║
║  [3] Graceful Shutdown (SIGINT / SIGTERM, timeout cưỡng chế 10s):            ║
║      Dừng 3 Cron ──→ server.close() ──→ redis.quit() ──→ mongoose.close() ✅ ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

---

## 5 câu hỏi kiểm tra hiểu

1. **Tại sao `requestLogger` được đặt trước `rateLimiter` và `sandboxMiddleware` trong `index.js`?**
   → ✅ Để **mọi request** đi vào server — kể cả request bị chặn ở cửa với mã `429` (quá giới hạn) hay `403` (Sandbox chặn ghi) — đều được ghi nhận đầy đủ status code và thời gian phản hồi trên log dev.

2. **Khi `SANDBOX_MODE=true`, người dùng có xem sản phẩm (`GET`) được không, và nếu bấm đặt hàng (`POST`) thì nhận mã lỗi gì?**
   → ✅ Xem sản phẩm (`GET`) vẫn hoạt động bình thường. Mọi request khác `GET` (`POST`, `PUT`, `PATCH`, `DELETE`) đều bị `sandboxMiddleware` chặn ngay với HTTP **`403 Forbidden`** để bảo vệ dữ liệu.

3. **Trong `Rate Limiter`, tại sao phải có `cleanupTimer` và gọi `cleanupTimer.unref()`?**
   → ✅ `cleanupTimer` định kỳ xóa các IP đã hết cửa sổ 60 giây khỏi `Map` để tránh tốn RAM vô hạn (memory leak). Còn `.unref()` giúp timer dọn rác này không giữ event loop sống khi server đang tắt.

4. **Tại sao `Graceful Shutdown` phải dừng Cron và đóng HTTP Server *trước* khi đóng Redis và MongoDB? Nếu một bước bị treo mãi thì sao?**
   → ✅ Phải ngừng phát sinh việc mới (dừng Cron + ngừng nhận HTTP mới, chờ request đang chạy xong) *trước* khi cắt kết nối DB/Redis để tránh request đang dở bị lỗi mất kết nối. Nếu chẳng may một bước bị kẹt quá **10 giây (`10000ms`)**, `forceExitTimer` sẽ gọi `process.exit(1)` để tiến trình không bị treo vĩnh viễn.

5. **Tại sao `mongo-express` và `redis-commander` được gắn `profiles: ["dev"]` trong `docker-compose.yml`?**
   → ✅ Để tách rõ hạ tầng lõi (`mongodb`, `redis`) với công cụ giao diện quản trị chỉ dành cho dev. Khi chạy `docker-compose up -d` bình thường hệ thống nhẹ gọn; chỉ khi dev cần soi dữ liệu mới chạy `npm run docker:dev` (`--profile dev`).
