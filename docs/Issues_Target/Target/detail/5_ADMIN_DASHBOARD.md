# Admin Dashboard — Giải thích chi tiết

> **Bản tóm tắt nhanh (Keyword cá nhân):** [Quay lại bản Keyword](../5_ADMIN_DASHBOARD.md)

## Ví dụ thực tế: Shop bán hàng thời trang (tiếp nối Giai đoạn 2–4)

Ở Giai đoạn 2, 3 và 4, **shop thời trang TMF** đã có đầy đủ bộ máy hậu cần: Thu ngân (`API Server`), Bảng dán phiếu (`Redis Queue`), Nhân viên kho (`Order Worker`), CSKH (`Email Worker`), Sổ dự phòng & Đồng hồ hẹn giờ (`Outbox` & `Cron Job`), cùng hàng rào bảo vệ (`Sandbox`, `Rate Limiter`, `Graceful Shutdown`).

Nhưng chủ shop lại gặp một vấn đề rất thực tế: **Mọi thứ đều chạy ngon ở phía sau, nhưng chủ shop... KHÔNG NHÌN THẤY GÌ CẢ!**

### Cách 1: Không có Admin Dashboard (trước Giai đoạn 5)

> [!CAUTION]
> **🚨 VẤN ĐỀ:**
>
> ```
> Chủ shop muốn xem tình hình bán hàng hôm nay:
>   → Phải mở Postman / gõ curl gọi GET /api/stats/dashboard (trả về JSON thô) ❌
>   → Muốn xem danh sách toàn bộ đơn hàng → KHÔNG CÓ chỗ xem trên web ❌
>   → Muốn xem tồn kho, giá từng sản phẩm → Phải mở Mongo Express (port 8081) soi từng dòng DB ❌
>   → Muốn kiểm tra Outbox có đơn nào bị kẹt 'pending' hay 'failed' → Lại gọi API hoặc đọc terminal log ❌
> ```
>
> Mọi số liệu nằm rải rác ở 4 nơi khác nhau: Terminal log của Backend, Mongo Express, Redis Commander và các chuỗi JSON trả về từ API. Chủ shop (hoặc người quản trị) không có một "phòng điều hành" trực quan để nhìn phát biết ngay shop đang bán thế nào, đơn nào đang `pending`, món nào hết hàng.

Đây chính là cách bạn phải kiểm tra hệ thống **trước Giai đoạn 5**:

```bash
# Muốn xem doanh thu & tổng đơn → gọi API lấy JSON thô
curl http://localhost:5000/api/stats/dashboard

# Muốn xem sổ dự phòng Outbox → gọi API khác lấy JSON thô
curl http://localhost:5000/api/stats/outbox

# Muốn xem chi tiết 1 đơn → phải nhớ chính xác ID của đơn đó
curl http://localhost:5000/api/orders/6b079c...

# Muốn biết Cron & Worker đang chạy ra sao → căng mắt đọc terminal log
# [Outbox Processor] Da day lai job cho don TMF-5DGTIE...
```

> [!WARNING]
> Trước Giai đoạn 5: Dữ liệu đã có sẵn trong MongoDB và các API thống kê (`statsController.js`) đã được xây dựng từ Giai đoạn 3, nhưng **chưa có giao diện quản trị (`/admin`)**. Không có bảng tổng hợp KPI, không có bảng sắp xếp/mở rộng chi tiết đơn hàng, và không có màn hình theo dõi Outbox/Cron/Queue trực tiếp trên web.

---

### Cách 2: Có Admin Dashboard (sau Giai đoạn 5)

```
Chủ shop bấm icon ⚙ Admin trên thanh Navbar → Mở Phòng Điều Hành Trung Tâm (/admin)
                                                     ↓
                                   Thư ký (adminStore) chạy đi gom 4 nguồn số liệu
                                   (/stats/dashboard, /orders, /products, /stats/outbox)
                                                     ↓
                    ┌──────────────────┬──────────────────┬──────────────────┬──────────────────┐
                    ↓                  ↓                  ↓                  ↓                  ↓
              Tab Tổng quan       Tab Đơn hàng       Tab Sản phẩm       Tab Hệ thống       Nút Quy tắc (?)
           (4 thẻ KPI + tiến    (Sắp xếp cột +     (Giá, size, màu     (Outbox Monitor    (Giải thích mục
            độ trạng thái)       bấm mở chi tiết)   + còn/hết hàng)     + Cron + Queue)    đích & cách dùng)
```

**Lợi ích:** Chỉ cần mở **1 đường dẫn duy nhất (`/admin`)**, toàn bộ bức tranh kinh doanh lẫn hạ tầng chạy ngầm của TMF hiện ra rõ ràng trên 4 tab. Chủ shop xem doanh thu trong 1 giây, click mở rộng xem từng món trong đơn hàng, kiểm tra tồn kho và theo dõi sổ `Outbox` xem có sự kiện nào bị kẹt hay không.

Bây giờ ánh xạ sang code:

| Shop thời trang (TMF) | Hệ thống TMF | Cụ thể là gì |
|---|---|---|
| Cánh cửa vào phòng quản lý | **Route & Navbar Link** | `App.jsx` (route `/admin`) & `Navbar.jsx` (nút `⚙ Admin`) |
| Thư ký tổng hợp số liệu từ các bộ phận | **Admin Store (Zustand)** | `store/adminStore.js` — gọi 4 API, giữ state chung cho cả 4 tab |
| Phòng điều hành trung tâm | **Admin Page** | `pages/AdminPage.jsx` — điều phối layout, tính KPI, render 4 tab |
| Bảng chuyển khu vực theo dõi | **Admin Navigation** | `components/admin/AdminNav.jsx` — 4 tab: Tổng quan, Đơn hàng, Sản phẩm, Hệ thống |
| 4 bảng đèn KPI gắn tường | **Stat Cards** | `components/admin/StatCard.jsx` — Tổng sản phẩm, Tổng đơn hàng, Doanh thu, Đơn hoàn thành |
| Sổ theo dõi đơn hàng chi tiết | **Order Table** | `components/admin/OrderTable.jsx` — sắp xếp cột, mở rộng chi tiết, badge trạng thái |
| Sổ kiểm kê kho & bảng giá | **Product Table** | `components/admin/ProductTable.jsx` — chấm màu, giá/giá cũ, size, trạng thái kho |
| Bảng theo dõi máy móc chạy ngầm | **System Panel** | `components/admin/SystemPanel.jsx` — Outbox Monitor live, Cron Jobs, Queue & Workers |
| Phòng kế toán & kho cung cấp số liệu | **Backend APIs** | `statsController.js`, `orderController.js`, `productController.js` |

Áp dụng các thuật ngữ của hệ thống TMF vào đúng luồng trên:

```
Browser (/admin) → AdminPage mount → adminStore gọi song song 4 API GET (qua Vite proxy /api)
                                                  ↓
                 Express Controllers + MongoDB Aggregate trả JSON { success: true, data }
                                                  ↓
                 Zustand adminStore lưu stats, orders, products, outbox vào RAM
                                                  ↓
                 4 Tabs UI render tức thì: Tổng quan | Đơn hàng | Sản phẩm | Hệ thống
```

---

## Đi qua code thật — từng dòng

### Bước 1: Mở `/admin` → `AdminPage` kích hoạt `adminStore` gọi 4 API cùng lúc

Trong `packages/client/src/App.jsx`, route `/admin` được gắn với `AdminPage`, và trên `packages/client/src/components/layout/Navbar.jsx` có nút `⚙ Admin` dẫn thẳng tới `/admin`.

File: `packages/client/src/pages/AdminPage.jsx`

```javascript
export default function AdminPage() {
  const {
    stats, orders, products, outbox, loading, activeTab, setActiveTab,
    fetchStats, fetchOrders, fetchProducts, fetchOutbox,
  } = useAdminStore();

  // Gom 4 hàm fetch lại để dùng chung lúc mới vào trang và lúc bấm nút "Làm mới dữ liệu"
  const refreshAll = () => {
    fetchStats();
    fetchOrders();
    fetchProducts();
    fetchOutbox();
  };

  // Tự động gọi ngay khi chủ shop vừa mở trang /admin
  useEffect(() => {
    refreshAll();
  }, []);
```

File: `packages/client/src/store/adminStore.js`

```javascript
const useAdminStore = create((set, get) => ({
  stats: null,
  orders: [],
  products: [],
  outbox: [],
  loading: false,
  activeTab: 'overview',

  setActiveTab: (tab) => set({ activeTab: tab }),

  fetchStats: async () => {
    set({ loading: true });
    try {
      const res = await fetch('/api/stats/dashboard');
      const json = await res.json();
      if (json.success) set({ stats: json.data });
    } catch (err) {
      console.error('Stats fetch error:', err);
    } finally {
      set({ loading: false });
    }
  },

  fetchOrders: async () => {
    try {
      const res = await fetch('/api/orders');
      const json = await res.json();
      if (json.success) set({ orders: json.data });
    } catch (err) {
      console.error('Orders fetch error:', err);
    }
  },

  fetchProducts: async () => { /* gọi GET /api/products */ },
  fetchOutbox: async () => { /* gọi GET /api/stats/outbox */ },
}));
```

**Chuyện gì xảy ra khi frontend gọi `/api/stats/dashboard` từ cổng `3000`?**

Trong `packages/client/vite.config.js`, Vite cấu hình sẵn `proxy: { '/api': 'http://localhost:5000' }`. Nhờ vậy trình duyệt gọi cùng origin `/api/...` (không dính lỗi CORS), còn Vite tự chuyển tiếp sang Express server ở cổng `5000`.

**Dòng thời gian:**

```
0ms     Chủ shop bấm "⚙ Admin" trên Navbar → React Router render AdminPage
1ms     useEffect() chạy refreshAll() → Bắn song song 4 request GET lên /api/...
~20ms   Express + MongoDB trả về JSON cho cả 4 endpoint
~25ms   adminStore cập nhật stats, orders, products, outbox → Giao diện hiển thị đủ số liệu!
```

---

### Bước 2: Backend gom số liệu song song với `Promise.all` & MongoDB Aggregate

File: `packages/server/src/controllers/statsController.js`

Để Tab **Tổng quan** tải nhanh mà không phải chờ từng câu truy vấn chạy nối đuôi nhau, `getDashboardStats` dùng `Promise.all` để chạy song song **5 truy vấn MongoDB** cùng một lúc:

```javascript
export async function getDashboardStats(_req, res, next) {
  try {
    const [totalProducts, totalOrders, revenueAgg, statusAgg, recentOrders] = await Promise.all([
      // 1. Đếm tổng số sản phẩm
      Product.countDocuments(),
      // 2. Đếm tổng số đơn hàng
      Order.countDocuments(),
      // 3. Tính tổng doanh thu (LOẠI TRỪ đơn đã hủy 'cancelled')
      Order.aggregate([
        { $match: { status: { $ne: 'cancelled' } } },
        { $group: { _id: null, total: { $sum: '$totalAmount' } } },
      ]),
      // 4. Đếm số lượng đơn theo từng trạng thái (pending, processing, shipping, completed, cancelled)
      Order.aggregate([
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      // 5. Lấy 10 đơn hàng mới nhất
      Order.find()
        .sort({ createdAt: -1 })
        .limit(10)
        .select('orderNumber customerName customerEmail customerPhone shippingAddress paymentMethod emailSent totalAmount status createdAt items'),
    ]);

    const revenue = revenueAgg[0]?.total || 0;
    const ordersByStatus = { pending: 0, processing: 0, shipping: 0, completed: 0, cancelled: 0 };

    for (const row of statusAgg) {
      if (row._id && row._id in ordersByStatus) {
        ordersByStatus[row._id] = row.count;
      }
    }

    res.json({
      success: true,
      data: { totalProducts, totalOrders, revenue, ordersByStatus, recentOrders },
    });
  } catch (err) {
    next(err);
  }
}
```

Còn endpoint `GET /api/stats/outbox` (`getOutboxStatus`) gom các bản ghi `Outbox` theo trạng thái `pending`, `sent`, `failed` và trả về đúng 2 phần `{ summary, byStatus }` để Tab **Hệ thống** hiển thị ngay bộ đếm và bảng log:

```javascript
// getOutboxStatus trong statsController.js
const grouped = await Outbox.aggregate([
  { $sort: { createdAt: -1 } },
  {
    $group: {
      _id: '$status',
      count: { $sum: 1 },
      records: {
        $push: {
          _id: '$_id',
          eventType: '$eventType',
          payload: '$payload',
          status: '$status',
          processedAt: '$processedAt',
          createdAt: '$createdAt',
          updatedAt: '$updatedAt',
        },
      },
    },
  },
]);
// Trả về: { success: true, data: { summary: { pending, sent, failed, total }, byStatus: { pending: [...], sent: [...], failed: [...] } } }
```

Trong khi đó, `GET /api/orders` trong `packages/server/src/controllers/orderController.js` dùng `Order.find().sort({ createdAt: -1 })` để trả về toàn bộ đơn hàng (mới nhất lên đầu) cho Tab **Đơn hàng**.

---

### Bước 3: Tab 1 — Tổng quan (`AdminPage.jsx` + `StatCard.jsx`)

Tab Tổng quan giống **bảng tóm tắt buổi sáng** trên bàn chủ shop: nhìn 1 lượt thấy ngay 4 con số quan trọng nhất, 5 đơn mới nhất và thanh tiến độ tỷ lệ trạng thái đơn.

File: `packages/client/src/pages/AdminPage.jsx`

```javascript
// Lấy số liệu từ stats, fallback sang độ dài mảng nếu stats chưa kịp về
const totalProducts = stats?.totalProducts ?? products.length;
const totalOrders = stats?.totalOrders ?? orders.length;
const revenue = stats?.revenue ?? 0;
const ordersByStatus = stats?.ordersByStatus || {
  pending: 0, processing: 0, shipping: 0, completed: 0, cancelled: 0,
};
const completedOrders = ordersByStatus.completed ?? 0;

// Cắt đúng 5 đơn mới nhất cho bảng rút gọn
const recentOrders = (
  stats?.recentOrders?.length ? stats.recentOrders : orders
).slice(0, 5);
```

Ở giao diện, 4 thẻ `StatCard` hiển thị:
1. `👕` **Tổng sản phẩm** (`totalProducts`)
2. `📦` **Tổng đơn hàng** (`totalOrders`)
3. `💰` **Doanh thu** (`formatPrice(Number(revenue) || 0)`)
4. `✅` **Đơn hoàn thành** (`completedOrders`, kèm badge % hoàn thành: `Math.round((completedOrders / totalOrders) * 100)%`)

Bên dưới chia làm 2 cột:
- **Trái (2/3 chiều rộng)**: Tái sử dụng `<OrderTable orders={recentOrders} compact />`. Truyền `compact` để bảng giữ đúng 5 đơn mới nhất mà không bật tính năng sort cột. Kèm nút `Xem tất cả →` gọi `setActiveTab('orders')` để nhảy thẳng sang Tab Đơn hàng.
- **Phải (1/3 chiều rộng)**: Khối **Đơn hàng theo trạng thái** lặp qua `STATUS_BREAKDOWN` (Chờ xử lý vàng, Đang xử lý xanh dương, Hoàn thành xanh lá, Đã hủy đỏ), tính phần trăm trên `statusTotal` và vẽ thanh progress bar.

---

### Bước 4: Tab 2 — Đơn hàng (`OrderTable.jsx`) & Tab 3 — Sản phẩm (`ProductTable.jsx`)

#### Tab 2: Sổ theo dõi đơn hàng (`OrderTable.jsx`)

Không giống bảng `compact` ở Tab Tổng quan, ở Tab **Đơn hàng**, `OrderTable` nhận toàn bộ `displayOrders` và bật 2 tính năng tương tác:

1. **Sắp xếp (Sort) theo cột bằng `useMemo`**: Click vào tiêu đề cột (`orderNumber`, `customerName`, `totalAmount`, `status`, `createdAt`) để đổi chiều tăng/giảm (`asc` / `desc`) ngay trên trình duyệt, không cần gọi lại API.
2. **Mở rộng từng dòng (Expandable Row)**: Click vào một dòng đơn hàng sẽ bật `expandedId === rowId`, mở ra phần chi tiết nằm gọn trong `<Fragment>` gồm **Thông tin khách hàng** (Tên, Email, SĐT) và **Danh sách sản phẩm trong đơn** (`name`, `size`, `qty`, thành tiền).

```javascript
// OrderTable.jsx — Badge màu theo trạng thái
const STATUS_META = {
  pending:    { label: 'Chờ xử lý',  badgeClass: 'bg-yellow-100 text-yellow-800 border border-yellow-300' },
  processing: { label: 'Đang xử lý', badgeClass: 'bg-blue-100 text-blue-800 border border-blue-300' },
  shipping:   { label: 'Đang giao',  badgeClass: 'bg-amber-100 text-amber-800 border border-amber-300' },
  completed:  { label: 'Hoàn thành', badgeClass: 'bg-green-100 text-green-800 border border-green-300' },
  cancelled:  { label: 'Đã hủy',     badgeClass: 'bg-red-100 text-red-800 border border-red-300' },
};
```

#### Tab 3: Sổ kiểm kê kho (`ProductTable.jsx`)

`ProductTable` hiển thị danh sách sản phẩm từ `/api/products` dưới dạng bảng:
- Cột **Tên**: chấm tròn màu theo `product.color`, tên sản phẩm và nhãn `product.tag` (nếu có).
- Cột **Loại**: `product.type` và `product.gender || 'Unisex'`.
- Cột **Giá / Giá cũ**: `formatPrice(product.price)` và `oldPrice` gạch ngang (`line-through`) nếu đang giảm giá.
- Cột **Kho**: nối mảng `product.sizes.join(', ')` (nếu rỗng thì hiện `'One size'`).
- Cột **Trạng thái**: chấm xanh (`bg-green-500`) + `"Còn hàng"` nếu `product.inStock !== false`, ngược lại là chấm đỏ + `"Hết hàng"`.

---

### Bước 5: Tab 4 — Hệ thống (`SystemPanel.jsx`) & Nút Quy tắc (`RuleButton`)

Đây là tab kết nối trực tiếp những gì bạn đã học ở **Giai đoạn 2 (Queue & Worker)** và **Giai đoạn 3 (Cron Job & Outbox)** lên giao diện web.

File: `packages/client/src/components/admin/SystemPanel.jsx`

**Phần A — Outbox Event Monitor (Dữ liệu LIVE từ MongoDB):**

Hàm `normalizeOutbox(outbox)` chuẩn hóa dữ liệu nhận về từ `GET /api/stats/outbox` (xử lý được cả trường hợp API trả về object `{ summary, byStatus }` lẫn trường hợp nhận mảng trực tiếp):

```javascript
function normalizeOutbox(outbox) {
  if (Array.isArray(outbox)) { /* ...tự đếm summary nếu là mảng... */ }

  if (outbox && typeof outbox === 'object') {
    const summary = outbox.summary || { pending: 0, sent: 0, failed: 0, total: 0 };
    const byStatus = outbox.byStatus || {};
    const records = [
      ...(byStatus.pending || []),
      ...(byStatus.failed || []),
      ...(byStatus.sent || []),
    ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

    return { summary, records };
  }

  return { summary: { pending: 0, sent: 0, failed: 0, total: 0 }, records: [] };
}
```

Nhờ vậy, bạn thấy ngay 4 thẻ tổng kết (`Tổng`, `Pending`, `Sent`, `Failed`) và bảng chi tiết từng bản ghi (`eventType` kèm `#orderNumber` nếu có, `status` tô màu, `createdAt`, `processedAt`).

**Phần B — Cron Jobs định kỳ & Queue & Workers (Bảng tham chiếu cấu hình + `RuleButton`):**

> [!WARNING]
> **Lưu ý quan trọng để đọc đúng code thật:**
> Trong `SystemPanel.jsx`, khối **Outbox Event Monitor** là **dữ liệu thật (live)** lấy từ `/api/stats/outbox`. Còn 2 khối **Cron Jobs định kỳ** (`CRON_JOBS`) và **Queue & Workers** (`QUEUES`) là **danh sách cấu hình tĩnh** khai báo ngay trong component để hiển thị kiến trúc (`Outbox Processor 30s`, `Abandoned Cart 60s`, `Daily Report 2 phút`, cùng 3 queue `order-processing`, `email-notification`, `daily-report`). Nếu muốn xem trạng thái runtime thực tế của từng cron (`running`, `lastRunAt`, `lastWarning`), bạn gọi `GET /api/health`.

Ngoài ra, theo quy tắc dự án, trên `AdminPage` và `SystemPanel` đều có gắn `<RuleButton />` (`section="admin"`, `section="cronJobs"`, `section="orderQueue"` — định nghĩa trong `packages/client/src/data/rules.js`), bấm vào sẽ mở modal giải thích mục đích và cách sử dụng từng khu vực ngay trên giao diện.

---

## "Đổi tab tức thì, không spam server" — Zustand `adminStore` giúp gì?

### Tình huống: Chủ shop chuyển qua lại liên tục giữa 4 tab

```
Có adminStore (Zustand tập trung ở AdminPage):
  1. Mở /admin → Gọi 4 API đúng 1 lần duy nhất ✅
  2. Dữ liệu stats, orders, products, outbox nằm sẵn trong store
  3. Click Tổng quan → Đơn hàng → Sản phẩm → Hệ thống → Tổng quan:
     ↳ Đổi tab trong 0ms, KHÔNG gọi lại API, KHÔNG nháy loading ✅
     ↳ Tránh spam server (không sợ đụng ngưỡng Rate Limiter 100 req/phút ở GD4) ✅
  4. Muốn lấy số liệu mới nhất → Chủ động bấm nút "↻ Làm mới dữ liệu" ✅
```

**So sánh nếu KHÔNG có Zustand Store (mỗi tab tự fetch riêng):**

```
1. Mở Tổng quan → gọi API stats
2. Bấm sang tab Đơn hàng → component mount lại → gọi API orders (chờ loading...)
3. Bấm về Tổng quan → component Tổng quan vừa bị unmount → mount lại → GỌI LẠI API stats ❌
4. Bấm sang Hệ thống → gọi API outbox → quay lại Đơn hàng → GỌI LẠI API orders ❌
5. Vừa chậm, vừa nháy màn hình, vừa tăng tải thừa cho MongoDB và Express
```

Quay lại ví dụ shop thời trang:
- **Không có Store**: Mỗi lần chủ shop hỏi *"Xem lại bảng đơn hàng giúp anh"*, thư ký lại phải chạy xuống quầy thu ngân xin lại xấp giấy từ đầu.
- **Có `adminStore` (Zustand)**: Thư ký gom đủ 4 tập hồ sơ lên bàn ngay lúc chủ shop bước vào phòng. Chủ shop lật qua lại giữa 4 tập hồ sơ lập tức; chỉ khi nào chủ shop bảo *"Cập nhật số mới nhất cho anh"* (`↻ Làm mới dữ liệu`), thư ký mới đi lấy lượt mới.

---

### Cách tự test ngay trên máy bạn

1. Khởi động MongoDB (ở Baseline V1 `ENABLE_ASYNC_INFRA=false` chưa cần Redis; nếu bật `ENABLE_ASYNC_INFRA=true` thì chạy `docker-compose up -d`), backend (`npm run dev:server`) và frontend (`npm run dev:client`).
2. Mở trình duyệt vào `http://localhost:3000/admin` (hoặc bấm nút `⚙ Admin` trên thanh điều hướng).
3. Mở thêm một tab trình duyệt khác ở `http://localhost:3000`, thêm sản phẩm vào giỏ rồi **Đặt hàng**.
4. Quay lại tab `/admin`, bấm nút **`↻ Làm mới dữ liệu`** ở góc phải trên:
   - Tab **Tổng quan**: Thấy `Tổng đơn hàng` và `Doanh thu` tăng lên, đơn mới xuất hiện ở bảng 5 đơn gần đây.
   - Tab **Đơn hàng**: Thử click tiêu đề cột `Tổng tiền` / `Ngày tạo` để sắp xếp, và click vào dòng đơn mới để mở rộng xem thông tin khách + sản phẩm.
   - Tab **Hệ thống**: Thấy dòng sự kiện `ORDER_CREATED` kèm mã đơn `#TMF-...` chuyển sang trạng thái `sent` (hoặc `pending` nếu bạn đang tắt Redis để test GD3).
5. Bấm các nút **`?` (`RuleButton`)** ở góc các khối để xem modal giải thích ngay trên web.

---

## Tóm tắt bằng 1 hình

```
╔══════════════════════════════════════════════════════════════════════════════╗
║                 TRƯỚC (chưa có Giai đoạn 5: Admin Dashboard)                 ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  Chủ shop muốn xem tình hình ──→ Gọi curl / Postman lấy JSON thô ❌          ║
║                              ──→ Mở Mongo Express soi từng bảng DB ❌        ║
║                              ──→ Đọc terminal log đoán trạng thái ❌         ║
║                              ──→ Không có giao diện quản trị tập trung ❌    ║
╚══════════════════════════════════════════════════════════════════════════════╝

╔══════════════════════════════════════════════════════════════════════════════╗
║                   SAU (có Giai đoạn 5: Admin Dashboard)                      ║
╠══════════════════════════════════════════════════════════════════════════════╣
║                                                                              ║
║  Navbar (⚙ Admin) ──→ /admin (AdminPage) ──→ adminStore (4 API GET song song)║
║                                                    ↓                         ║
║    ┌─────────────────┬─────────────────┬──────────────────┬────────────────┐ ║
║    │  📊 Tổng quan   │  📦 Đơn hàng    │  👕 Sản phẩm     │  ⚙️ Hệ thống   │ ║
║    │  4 StatCards +  │  OrderTable     │  ProductTable    │  Outbox Live + │ ║
║    │  5 đơn gần đây  │  Sort + Expand  │  Giá, Size, Kho  │  Cron & Queue  │ ║
║    └─────────────────┴─────────────────┴──────────────────┴────────────────┘ ║
╚══════════════════════════════════════════════════════════════════════════════╝
```

---

## 5 câu hỏi kiểm tra hiểu

1. **Tại sao `getDashboardStats` dùng `Promise.all` cho 5 câu truy vấn MongoDB thay vì `await` từng dòng?**
   → ✅ Để chạy 5 truy vấn độc lập (đếm sản phẩm, đếm đơn, tính doanh thu, đếm theo trạng thái, lấy 10 đơn mới nhất) **song song** cùng lúc, giảm tổng thời gian phản hồi thay vì cộng dồn thời gian chờ từng câu.

2. **Khi chuyển qua lại giữa 4 tab trong `/admin`, trình duyệt có gọi lại API mỗi lần đổi tab không? Làm sao để lấy dữ liệu mới nhất?**
   → ❌ Không. `AdminPage` chỉ gọi `refreshAll()` khi mount lần đầu và giữ dữ liệu trong `adminStore` (Zustand), nên chuyển tab diễn ra tức thì. Để cập nhật số liệu mới từ server, người dùng bấm nút **`↻ Làm mới dữ liệu`**.

3. **Cùng dùng `OrderTable` ở Tab Tổng quan và Tab Đơn hàng, prop `compact` làm thay đổi hành vi gì?**
   → ✅ Khi truyền `compact` (ở Tab Tổng quan), `OrderTable` tắt tính năng click tiêu đề cột để sắp xếp và giữ nguyên thứ tự 5 đơn gần đây nhất; ở Tab Đơn hàng (không có `compact`), bảng cho phép sắp xếp theo `orderNumber`, `customerName`, `totalAmount`, `status`, `createdAt`.

4. **Trong Tab Hệ thống (`SystemPanel.jsx`), phần nào là dữ liệu thật từ MongoDB và phần nào là thông tin cấu hình tĩnh?**
   → ✅ Khối **Outbox Event Monitor** là dữ liệu thật lấy trực tiếp từ `GET /api/stats/outbox`. Hai khối **Cron Jobs định kỳ** (`CRON_JOBS`) và **Queue & Workers** (`QUEUES`) là dữ liệu cấu hình tĩnh mô tả kiến trúc; muốn xem trạng thái runtime thực của các cron thì xem ở `GET /api/health`.

5. **Nếu bật chế độ `SANDBOX_MODE=true` (Giai đoạn 4), trang `/admin` có xem được bình thường không?**
   → ✅ Có. Cả 4 API mà `adminStore` gọi (`/api/stats/dashboard`, `/api/orders`, `/api/products`, `/api/stats/outbox`) đều dùng phương thức `GET`, trong khi `Sandbox Mode` chỉ chặn các thao tác ghi (`POST`, `PUT`, `DELETE`).

