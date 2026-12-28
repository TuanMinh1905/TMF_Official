# TMF (TuanMinh Fashion) — Summary

> File nay mo ta tong quan he thong. Bat ky conversation nao doc file nay deu se hieu ro project.

## Tong quan
TMF la website thuong mai dien tu thoi trang unisex phong cach Seoul Earth. Project duoc xay dung voi muc dich hoc tap cac concept backend nang cao: Infrastructure, Cron Job, Worker, Queue, Outbox Pattern, Sandbox, Admin Dashboard.

## Tech Stack
| Layer | Cong nghe |
|-------|-----------|
| Frontend | React 18 + Vite + Tailwind CSS v3 + Zustand + React Router |
| Backend | Node.js + Express |
| Database | MongoDB (Mongoose) |
| Cache/Queue | Redis + BullMQ + IORedis |
| Container | Docker Compose (MongoDB + Redis + Mongo Express + Redis Commander) |
| Monorepo | npm workspaces |

## Cau truc thu muc
```
TMF_Official/
├── docker-compose.yml        # MongoDB + Redis + dev tools (profiles)
├── package.json              # Root workspace
├── .env / .env.example       # Bien moi truong
├── docs/
│   ├── SUMMARY.md            # File nay
│   ├── CODE_RULES.md         # Quy tac code
│   ├── RUN_PROJECT.md        # Huong dan chay du an
│   ├── issue/                # Ghi chú theo Issue (Keyword) + detail/ (Detail)
│   ├── notes/                # Ghi chu ca nhan: <Ten>.md (Keyword) + detail/<Ten>.md (AI Detail)
│   │   └── detail/           # 0_Mocking.md, 1_SoSanhInfra.md
│   ├── Issues_Target/        # Tai lieu muc tieu hoc 6 keyword va so tay van de thuc te (Keyword + detail/)
│   │   ├── Target/           # 0_KEYWORDS_LEARNING.md, 2_QUEUE_AND_WORKER.md, ... (+ detail/)
│   │   └── Isuess/           # 1_TMF_12_van_de_khi_web_thoi_trang_dong_khach.pdf, 3_VAN_DE_THUC_TE_THEO_KEYWORD.md (+ detail/)
│   ├── Issue_Solution/       # Bao cao tai hien loi thuc te (raw terminal output) & giai phap tung van de (Keyword + detail/)
│   │   └── 2_QUEUE_AND_WORKER/ # README.md + ISSUE_2_1..2_3 (Keyword) + detail/ (Detail & Raw Output)
│   └── design/               # File design goc (V3 + V4)
├── packages/
│   ├── client/               # Frontend React
│   │   ├── src/
│   │   │   ├── pages/        # 13 page components (SPA routing)
│   │   │   │   ├── HomePage, CatalogPage, ProductPage
│   │   │   │   ├── LookbookPage, WishlistPage
│   │   │   │   ├── CartPage, CheckoutPage, SuccessPage
│   │   │   │   ├── LoginPage, RegisterPage, AccountPage, OrdersPage
│   │   │   │   └── AdminPage                    # [GD5] Admin Dashboard
│   │   │   ├── components/   # React components
│   │   │   │   ├── layout/   # PromoBar, Navbar, RouteBar, Footer, ScrollToTop
│   │   │   │   ├── home/     # Hero, PaletteStrip, Categories, Lookbook, Manifesto, Perks
│   │   │   │   ├── shop/     # ProductGrid, ProductCard, ProductVCard, Filters, FilterPanel
│   │   │   │   ├── cart/     # CartDrawer, CartRow, OrderSummary
│   │   │   │   ├── product/  # ProductDetail, SizeSelector
│   │   │   │   ├── account/  # AccountMenu, OrderCard
│   │   │   │   ├── admin/    # [GD5] StatCard, AdminNav, OrderTable, ProductTable, SystemPanel
│   │   │   │   ├── search/   # SearchModal
│   │   │   │   ├── ui/       # Modal, Toast, RuleButton
│   │   │   │   └── svg/      # GarmentSVG, EditorialSVG
│   │   │   ├── store/        # Zustand stores (cart, product, ui, auth, admin)
│   │   │   ├── data/         # Fallback products, section rules
│   │   │   └── utils/        # Format helpers
│   │   └── ...config files
│   └── server/               # Backend Express
│       ├── src/
│       │   ├── config/       # DB, Redis, env, sandbox, shutdown
│       │   │   ├── db.js     # MongoDB connection
│       │   │   ├── env.js    # Bien moi truong
│       │   │   ├── redis.js  # IORedis connection (BullMQ)
│       │   │   ├── sandbox.js    # [GD4] Sandbox mode middleware
│       │   │   └── shutdown.js   # [GD4] Graceful shutdown
│       │   ├── crons/        # [GD3] Cron jobs dinh ky
│       │   │   ├── outboxProcessor.js  # Quet Outbox pending moi 30s
│       │   │   ├── abandonedCartCron.js # Gio hang bo quen moi 60s
│       │   │   └── dailyReportCron.js   # Bao cao ngay moi 2 phut
│       │   ├── queues/       # BullMQ queue definitions
│       │   │   ├── orderQueue.js   # Queue "order-processing"
│       │   │   ├── emailQueue.js   # Queue "email-notification"
│       │   │   └── reportQueue.js  # [GD3] Queue "daily-report"
│       │   ├── workers/      # BullMQ workers (xu ly bat dong bo)
│       │   │   ├── orderWorker.js  # Xu ly don hang: pending → completed
│       │   │   ├── emailWorker.js  # Gui email xac nhan (console.log)
│       │   │   └── reportWorker.js # [GD3] Tao bao cao ngay
│       │   ├── models/       # User, Product, Cart, Order, Outbox
│       │   ├── services/     # emailService.js (Baseline V1 dong bo)
│       │   ├── utils/        # authToken.js (scrypt + HMAC token)
│       │   ├── controllers/  # CRUD logic + queue dispatch + auth + stats
│       │   │   ├── authController.js
│       │   │   ├── productController.js
│       │   │   ├── cartController.js
│       │   │   ├── orderController.js
│       │   │   └── statsController.js  # [GD3] Dashboard stats + Outbox status
│       │   ├── routes/       # API routes
│       │   │   ├── authRoutes.js
│       │   │   ├── productRoutes.js
│       │   │   ├── cartRoutes.js
│       │   │   ├── orderRoutes.js
│       │   │   └── statsRoutes.js      # [GD3] /api/stats/*
│       │   └── middleware/   # Auth, error handler, rate limiter, request logger
│       │       ├── authMiddleware.js
│       │       ├── errorHandler.js
│       │       ├── rateLimiter.js      # [GD4] In-memory rate limiter
│       │       └── requestLogger.js    # [GD4] Dev request logger
│       ├── scripts/          # verify-baseline-v1.js, repro-issue2-no-queue.js
│       └── seed/             # Seed 8 san pham kem ton kho theo size
```

## Routing (React Router)
| Route | Page | Mo ta |
|-------|------|-------|
| / | HomePage | Landing page day du |
| /catalog | CatalogPage | Product listing voi sidebar filter (danh muc, gia, mau, search) |
| /product/:id | ProductPage | Chi tiet san pham (thumbnails, size, accordion, related) |
| /lookbook | LookbookPage | 3 editorial looks (olive, denim, rose) |
| /wishlist | WishlistPage | Danh sach yeu thich |
| /cart | CartPage | Gio hang day du (+/- qty, coupon, summary) |
| /checkout | CheckoutPage | Form 3 buoc (lien he, dia chi, thanh toan) |
| /login | LoginPage | Dang nhap that (MongoDB + HMAC token) |
| /register | RegisterPage | Dang ky that (MongoDB + scrypt hash) |
| /account | AccountPage | Thong tin ca nhan, dia chi + so don hang that |
| /orders | OrdersPage | Tra cuu don hang tu MongoDB + huy don hoan kho |
| /success | SuccessPage | Xac nhan don hang that (ma don, tong tien, email) |
| /admin | AdminPage | [GD5] Admin Dashboard (CRUD san pham/kho, doi trang thai don, stats, system) |

## API Endpoints
| Method | Endpoint | Mo ta |
|--------|----------|-------|
| GET | /api/health | Health check + mode (`baseline-v1` / `async-infra`) + cron status + sandbox mode |
| POST | /api/auth/register | Dang ky tai khoan (luu MongoDB) |
| POST | /api/auth/login | Dang nhap, tra token HMAC |
| GET | /api/auth/me | Lay thong tin tai khoan dang dang nhap |
| PUT | /api/auth/profile | Cap nhat ten, SDT, dia chi giao hang |
| GET | /api/products | Danh sach san pham (filter: type, gender, search, sort, tag) |
| GET | /api/products/:id | Chi tiet san pham (kem ton kho theo size) |
| POST | /api/products | [Admin] Them san pham moi + ton kho theo size |
| PUT | /api/products/:id | [Admin] Sua san pham va cap nhat ton kho theo size |
| DELETE | /api/products/:id | [Admin] Xoa san pham |
| POST | /api/cart | Them vao gio hang (co kiem tra ton kho theo size) |
| GET | /api/cart/:sessionId | Xem gio hang |
| PUT | /api/cart/:sessionId/items/:itemId | Cap nhat so luong (co kiem tra ton kho) |
| DELETE | /api/cart/:sessionId/items/:itemId | Xoa san pham khoi gio |
| DELETE | /api/cart/:sessionId | Xoa toan bo gio hang |
| POST | /api/orders | Dat hang (kiem tra + tru kho, tinh tien server, xu ly dong bo o Baseline V1 hoac day queue khi ENABLE_ASYNC_INFRA=true) |
| GET | /api/orders | Danh sach don hang (ho tro ?email=, ?userId=, ?status=) |
| GET | /api/orders/:id | Xem chi tiet don hang |
| PATCH | /api/orders/:id/status | [Admin] Cap nhat trang thai don (tu hoan kho khi chuyen cancelled) |
| PATCH | /api/orders/:id/cancel | Huy don hang va hoan lai ton kho |
| GET | /api/stats/dashboard | [GD3] Thong ke tong quan (products, orders, revenue, by status) |
| GET | /api/stats/outbox | [GD3] Trang thai Outbox (grouped by status) |

## Zustand Stores
| Store | Chuc nang |
|-------|-----------| 
| productStore | products[], fetchProducts(), filter (ho tro khong dau), sort, search, favorites, getFiltered() |
| cartStore | sessionId, items[], couponCode, isOpen, fetchCart(), addItem(), removeItem(), updateQty(), clearCart() |
| uiStore | productDetailId, searchOpen, toast, openProductDetail(), showToast() |
| authStore | user, token, register(), login(), fetchMe(), updateProfile(), logout(), isLoggedIn() |
| adminStore | stats, orders, products, outbox, activeTab, fetch*, updateOrderStatus(), create/update/deleteProduct() |

## Tinh nang da hoan thanh
- [x] Landing page day du theo design FORM. Seoul Earth V3
- [x] Multi-page SPA voi React Router (13 trang tu design V4 + admin)
- [x] Product catalog voi sidebar filter (danh muc, gia, mau sac, search)
- [x] Product detail page (doi mau, chon size, accordion, related products)
- [x] Lookbook page (3 editorial looks)
- [x] Wishlist page
- [x] Cart page day du (qty +/-, coupon FORM10, order summary)
- [x] Checkout page (3-panel form, COD/chuyen khoan)
- [x] Order success + order tracking page (timeline 4 buoc)
- [x] Login/Register demo (localStorage)
- [x] Account page (profile, don hang gan day)
- [x] RouteBar navigation
- [x] SVG garment illustrations (tee, polo, shirt, jeans, hoodie, cardigan, bag)
- [x] SVG editorial illustrations (hero, lookbook)
- [x] Product detail modal (homepage)
- [x] Cart drawer (homepage - localStorage)
- [x] Search modal
- [x] Nut Quy tac (RuleButton) tren moi section
- [x] Backend REST API (Products, Cart, Orders)
- [x] Outbox model (san sang cho giai doan sau)
- [x] Seed data 8 san pham
- [x] Docker Compose (MongoDB + Redis)
- [x] Responsive mobile/desktop
- [x] BullMQ Queue & Worker (Order Worker, Email Worker)
- [x] Redis connection dung chung (IORedis)
- [x] Order xu ly bat dong bo: pending → processing → completed
- [x] Email xac nhan don hang (console.log gia lap)
- [x] Retry mechanism (3 lan, exponential backoff)
- [x] Graceful degradation khi Redis down

### Baseline V1 (Chuc nang co ban E-commerce end-to-end) ✅
- [x] Auth that luu MongoDB (`User` model, `scrypt` password hash, HMAC-SHA256 token)
- [x] Ton kho that theo size (`stock` Map, `totalStock`, `inStock` tu dong dong bo)
- [x] Gio hang dong bo MongoDB (`/api/cart/*`, chan them/sua vuot ton kho)
- [x] Checkout & xu ly don hang dong bo tron ven (`ENABLE_ASYNC_INFRA=false`, khong can Redis): kiem tra/tru kho, tinh tien & coupon `FORM10` tren server, gui email xac nhan gia lap, chuyen `completed`
- [x] Theo doi don hang that (`/orders` tra cuu MongoDB) + huy don tu dong hoan ton kho
- [x] Admin CRUD san pham/ton kho + doi trang thai don hang truc tiep (tu hoan kho khi huy)
- [x] Co che chuyen doi che do qua bien moi truong `ENABLE_ASYNC_INFRA=false/true` (dong bo Baseline V1 vs Redis/BullMQ/Cron nang cao)

### Giai doan 3: Cron Job & Outbox ✅
- [x] Outbox Processor — quet Outbox pending moi 30s, day lai job vao queue
- [x] Abandoned Cart Cron — phat hien gio hang bo quen (>30 phut), tao Outbox event
- [x] Daily Report Cron — tong hop don hang, doanh thu, top san pham (2 phut/lan demo)
- [x] Report Queue & Report Worker — xu ly bao cao qua BullMQ
- [x] Stats API — /api/stats/dashboard (thong ke tong quan), /api/stats/outbox (outbox status)
- [x] Orders list API — GET /api/orders (danh sach tat ca don hang)

### Giai doan 4: Sandbox & Infra ✅
- [x] Docker Compose profiles — dev profile voi Mongo Express (8081) va Redis Commander (8082)
- [x] Sandbox Mode — SANDBOX_MODE=true chan POST/PUT/DELETE, chi cho GET
- [x] Rate Limiter — in-memory, 100 req/phut/IP, tra 429 khi vuot nguong
- [x] Request Logger — [API] METHOD /path STATUS TIMEms (chi development)
- [x] Graceful Shutdown — SIGINT/SIGTERM dong cron, HTTP, Redis, MongoDB an toan
- [x] .env.example — mau bien moi truong day du
- [x] npm scripts moi: docker:dev, docker:dev:down, docker:logs

### Giai doan 5: Admin Dashboard ✅
- [x] Admin page (/admin) — 4 tabs: Tong quan, Don hang, San pham, He thong
- [x] Stat cards — tong san pham, don hang, doanh thu, don hoan thanh
- [x] Order table — sortable, expandable rows, status badges (mau theo trang thai)
- [x] Product table — danh sach san pham, trang thai kho (con/het hang)
- [x] System panel — Outbox monitor, Cron Job info, Queue & Worker info
- [x] Admin store (Zustand) — fetchStats, fetchOrders, fetchProducts, fetchOutbox
- [x] Admin nav link tren Navbar (icon gear)
- [x] RuleButton cho admin, cronJobs, sandbox sections

## Giai doan tiep theo
- [x] Giai doan 2: Queue & Worker (BullMQ, Order Worker, Email Worker)
- [x] Giai doan 3: Cron Job & Outbox (Outbox Processor, Abandoned Cart, Daily Report)
- [x] Giai doan 4: Sandbox & Infra (Docker profiles, Sandbox mode, Rate Limiter, Graceful Shutdown)
- [x] Giai doan 5: Admin Dashboard (4 tabs, stats, orders, products, system monitoring)

## Cach chay
```bash
# 1. Start MongoDB + Redis
docker-compose up -d

# 1b. (Optional) Start voi dev tools: Mongo Express + Redis Commander
npm run docker:dev

# 2. Cai dependencies
npm install

# 3. Seed data
npm run seed

# 4. Chay backend
npm run dev:server

# 5. Chay frontend (tab khac)
npm run dev:client

# Truy cap: http://localhost:3000
# Admin:   http://localhost:3000/admin
# Mongo Express (dev): http://localhost:8081
# Redis Commander (dev): http://localhost:8082
```

## Tai lieu hoc tap
> **Co che 2 ban:** Moi tai lieu duoi day gom 2 file rieng — `<dir>/<TenFile>.md` la **ban Keyword** ngan gon (AI tom tat san 1 cau/keyword, nguoi hoc tu chinh lai theo y minh) va `<dir>/detail/<TenFile>.md` la **ban Detail** day du (AI ghi, khong cat bo).

- `docs/notes/0_Mocking.md` (+ `detail/0_Mocking.md`): 7 phan dang gia lap (Mocking) trong TMF.
- `docs/notes/1_SoSanhInfra.md` (+ `detail/1_SoSanhInfra.md`): So sanh ha tang, kien truc va moi truong trien khai (Local vs doanh nghiep).
- [Issue 2.1 · Queue & Worker](./issue/2_1_Queue_Worker.md) · [Detail và cách test](./issue/detail/2_1_Queue_Worker.md) — thời gian khách chờ và thời gian xử lý email.
- [Issue 2.2 · Lỗi Email làm sập Đặt hàng](./issue/2_2_Loi_Email_Sap_Dat_Hang.md) · [Detail và cách test](./issue/detail/2_2_Loi_Email_Sap_Dat_Hang.md) — cô lập lỗi SMTP và retry bằng Queue & Worker.
- [Issue 2.3 · Mất đơn khi Server crash](./issue/2_3_Mat_Don_Khi_Server_Crash.md) · [Detail và cách test](./issue/detail/2_3_Mat_Don_Khi_Server_Crash.md) — giữ job trong Redis/Outbox để tự hồi phục sau SIGKILL.
- `docs/Issues_Target/Target/0_KEYWORDS_LEARNING.md` (+ `detail/0_KEYWORDS_LEARNING.md`): Muc tieu hoc 6 keyword backend (Infrastructure, Cron Job, Worker, Queue, Outbox Pattern, Sandbox).
- `docs/Issues_Target/Target/2_QUEUE_AND_WORKER.md` (+ `detail/2_QUEUE_AND_WORKER.md`): Giai thich chi tiet luong Queue & Worker theo vi du shop thoi trang TMF.
- `docs/Issues_Target/Target/3_CRON_JOB_AND_OUTBOX.md` (+ `detail/3_CRON_JOB_AND_OUTBOX.md`): Giai thich chi tiet luong Cron Job & Outbox (Outbox Processor, Abandoned Cart, Daily Report) theo vi du shop thoi trang TMF.
- `docs/Issues_Target/Target/4_SANDBOX_AND_INFRA.md` (+ `detail/4_SANDBOX_AND_INFRA.md`): Giai thich chi tiet Giai doan 4 Sandbox & Infra (Request Logger, Rate Limiter, Sandbox Mode, Graceful Shutdown, Docker Compose Profiles) theo vi du shop thoi trang TMF.
- `docs/Issues_Target/Target/5_ADMIN_DASHBOARD.md` (+ `detail/5_ADMIN_DASHBOARD.md`): Giai thich chi tiet luong Admin Dashboard (Giai doan 5: 4 tabs, adminStore, Stats API, OrderTable, ProductTable, SystemPanel) theo vi du shop thoi trang TMF.
- `docs/Issues_Target/Isuess/1_TMF_12_van_de_khi_web_thoi_trang_dong_khach.pdf`: So tay 12 bai debug thuc hanh tren TMF.
- `docs/Issues_Target/Isuess/3_VAN_DE_THUC_TE_THEO_KEYWORD.md` (+ `detail/3_VAN_DE_THUC_TE_THEO_KEYWORD.md`): So tay 36 van de thuc te khi web dong nguoi dung sap xep theo 5 chang uu tien (P0 -> P3) va chuoi nhan qua #01 -> #36 (so do Mermaid, bang tong hop, goi y huong sua va cach tu luyen).
- `docs/Issue_Solution/2_QUEUE_AND_WORKER/README.md`: Tong hop & link toi ca 2 ban (Keyword / Detail) cua 3 loi tai hien tren terminal cho Van de 2 (Queue & Worker).
