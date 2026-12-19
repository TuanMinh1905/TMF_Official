export const SECTION_RULES = {
  hero: {
    title: 'Banner chính — Hero Section',
    purpose: 'Hiển thị thông điệp thương hiệu TMF và hình minh họa phong cách Seoul Earth.',
    steps: [
      'Xem thông điệp "Dress easy. Feel like you." — triết lý thương hiệu.',
      'Click "Mua sắm ngay" để cuộn xuống khu vực sản phẩm.',
      'Click "Xem lookbook" để xem các bộ phối đồ gợi ý.',
    ],
  },
  categories: {
    title: 'Danh mục sản phẩm — Everyday Staples',
    purpose: '4 danh mục chính: Áo thun, Áo sơ mi, Quần, Áo khoác. Click để lọc sản phẩm.',
    steps: [
      'Chọn 1 trong 4 danh mục.',
      'Hệ thống tự động cuộn xuống và lọc sản phẩm theo danh mục đó.',
      'Click "Tất cả danh mục" để xem toàn bộ.',
    ],
  },
  lookbook: {
    title: 'Lookbook — Ways to Wear',
    purpose: '3 bộ outfit gợi ý phối đồ: Soft Layers (olive), City in Denim, Slow Sunday (rosewood).',
    steps: [
      'Xem 3 set đồ gợi ý phong cách.',
      'Click "Mua theo set" để xem các sản phẩm trong set đó.',
      'Mỗi set là 1 cách phối đồ hoàn chỉnh từ TMF.',
    ],
  },
  shop: {
    title: 'Sản phẩm — Mới lên kệ',
    purpose: 'Lưới sản phẩm lấy trực tiếp từ MongoDB với bộ lọc, sắp xếp và tồn kho thật theo từng size.',
    steps: [
      'Dùng các nút filter (Tất cả, Áo thun, Sale...) để lọc (hỗ trợ cả tiếng Việt có/không dấu).',
      'Dùng dropdown sắp xếp theo giá hoặc mới nhất.',
      'Click vào sản phẩm để xem chi tiết và số lượng tồn kho từng size.',
      'Chọn size còn hàng → Click "Thêm vào giỏ hàng" (đồng bộ DB, chặn vượt tồn kho).',
      'Click icon ♡ để thêm vào yêu thích.',
    ],
  },
  cart: {
    title: 'Giỏ hàng & Thanh toán (Baseline V1)',
    purpose: 'Quản lý giỏ hàng đồng bộ thật với MongoDB qua sessionId và xử lý đặt hàng/trừ kho/gửi email xác nhận ngay trong API.',
    steps: [
      'Mỗi thao tác thêm/sửa/xóa sản phẩm gọi API /api/cart và kiểm tra tồn kho theo size.',
      'Áp dụng mã ưu đãi FORM10 để giảm 10% tạm tính.',
      'Trang Checkout gọi POST /api/orders tạo đơn, trừ kho, gửi email xác nhận đồng bộ và chuyển sang /success.',
      'Trang Đơn hàng (/orders) tra cứu từ MongoDB và hỗ trợ hủy đơn (tự động hoàn lại tồn kho).',
    ],
  },
  orderQueue: {
    title: 'Hệ thống Queue & Worker',
    purpose: 'Chế độ nâng cao (ENABLE_ASYNC_INFRA=true) xử lý đơn hàng bất đồng bộ qua BullMQ + Redis. Ở Baseline V1 (mặc định), đơn được xử lý đồng bộ trọn vẹn trong API để làm mốc đo hiệu năng.',
    steps: [
      'Ở Baseline V1: API tạo đơn → trừ kho → gửi email xác nhận đồng bộ → trả HTTP 201 (status: completed).',
      'Khi bật ENABLE_ASYNC_INFRA=true: API tạo order (pending) và đẩy job vào Redis queue.',
      'Order Worker nhận job → chuyển trạng thái pending → processing → completed → đẩy email job.',
      'Email Worker nhận job → gửi email xác nhận ở background.',
    ],
  },
  sandbox: {
    title: 'Sandbox & Hạ tầng (Infra)',
    purpose: 'Bảo vệ API và hỗ trợ phát triển: chế độ Sandbox chỉ đọc, giới hạn tốc độ truy cập (Rate Limiter), ghi log request dev, đóng kết nối an toàn (Graceful Shutdown) và Docker dev UI.',
    steps: [
      'Bật SANDBOX_MODE=true trong .env để chặn các thao tác ghi (POST/PUT/PATCH/DELETE), chỉ cho phép GET.',
      'Rate Limiter giới hạn tối đa 100 request/phút theo IP, trả về 429 khi vượt ngưỡng.',
      'Request Logger tự động ghi log [API] METHOD /path STATUS TIMEms trong môi trường development.',
      'Chạy npm run docker:dev để khởi động kèm Mongo Express (8081) và Redis Commander (8082).',
      'Khi nhận SIGINT/SIGTERM, Graceful Shutdown dừng cron (nếu bật), đóng HTTP server, Redis (nếu bật) và MongoDB an toàn.',
    ],
  },
  cronOutbox: {
    title: 'Hệ thống Cron Job & Outbox Pattern',
    purpose: 'Chạy khi ENABLE_ASYNC_INFRA=true để đảm bảo không mất sự kiện khi Redis lỗi (Outbox Recovery), nhắc giỏ hàng bỏ quên và tổng hợp báo cáo ngày tự động.',
    steps: [
      'Outbox Processor quét các bản ghi pending mỗi 30 giây để đẩy lại vào queue hoặc xử lý sự kiện.',
      'Abandoned Cart Cron quét giỏ hàng không hoạt động quá 30 phút (demo 60s/lần) và ghi sự kiện CART_ABANDONED vào Outbox.',
      'Daily Report Cron tổng hợp số đơn, doanh thu, top sản phẩm (demo 2 phút/lần) qua Report Queue & Report Worker.',
      'API /api/stats/dashboard và /api/stats/outbox cung cấp dữ liệu thống kê tổng quan và trạng thái Outbox.',
    ],
  },
  admin: {
    title: 'Trang quản trị — Admin Dashboard',
    purpose: 'Bảng điều khiển quản lý thật trên MongoDB: tổng quan doanh thu, cập nhật trạng thái đơn (tự hoàn kho khi hủy), CRUD sản phẩm & tồn kho theo size, và theo dõi hệ thống nền.',
    steps: [
      'Tab Tổng quan: Xem thống kê tổng sản phẩm, đơn hàng, doanh thu và biểu đồ trạng thái.',
      'Tab Đơn hàng: Sắp xếp, mở rộng xem chi tiết địa chỉ/thanh toán/email, và đổi trạng thái trực tiếp.',
      'Tab Sản phẩm: Thêm sản phẩm mới, sửa giá/thông tin/tồn kho từng size, hoặc xóa sản phẩm.',
      'Tab Hệ thống: Theo dõi Outbox, Queue, Cron Job (hoạt động khi bật ENABLE_ASYNC_INFRA=true).',
    ],
  },
  cronJobs: {
    title: 'Hệ thống Cron Job',
    purpose: 'Các tác vụ chạy định kỳ khi ENABLE_ASYNC_INFRA=true: Outbox Processor (30s), Nhắc giỏ hàng bỏ quên (60s), Báo cáo ngày (2 phút).',
    steps: [
      'Outbox Processor: Quét bảng Outbox mỗi 30 giây, đẩy lại job thất bại vào queue.',
      'Abandoned Cart: Tìm giỏ hàng bỏ quên (>30 phút không cập nhật), gửi nhắc nhở.',
      'Daily Report: Tổng hợp doanh thu, đơn hàng, sản phẩm bán chạy.',
    ],
  },
};
