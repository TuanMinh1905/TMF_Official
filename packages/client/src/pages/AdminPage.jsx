import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useAdminStore from '../store/adminStore';
import useProductStore from '../store/productStore';
import useUiStore from '../store/uiStore';
import StatCard from '../components/admin/StatCard';
import AdminNav from '../components/admin/AdminNav';
import OrderTable from '../components/admin/OrderTable';
import ProductTable from '../components/admin/ProductTable';
import SystemPanel from '../components/admin/SystemPanel';
import RuleButton from '../components/ui/RuleButton';
import { formatPrice } from '../utils/format';

const STATUS_BREAKDOWN = [
  { key: 'pending', label: 'Chờ xử lý', barClass: 'bg-yellow-500', dotClass: 'bg-yellow-500' },
  { key: 'processing', label: 'Đang xử lý', barClass: 'bg-blue-500', dotClass: 'bg-blue-500' },
  { key: 'shipping', label: 'Đang giao', barClass: 'bg-amber-500', dotClass: 'bg-amber-500' },
  { key: 'completed', label: 'Hoàn thành', barClass: 'bg-green-600', dotClass: 'bg-green-600' },
  { key: 'cancelled', label: 'Đã hủy', barClass: 'bg-red-500', dotClass: 'bg-red-500' },
];

const PRODUCT_TYPES = ['Áo thun', 'Áo sơ mi', 'Quần', 'Áo khoác', 'Phụ kiện'];
const PRODUCT_SHAPES = ['tee', 'polo', 'shirt', 'jeans', 'hoodie', 'cardigan', 'bag'];

const EMPTY_FORM = {
  name: '',
  type: 'Áo thun',
  shape: 'tee',
  color: '#AAB59B',
  price: 299000,
  oldPrice: '',
  tag: 'NEW',
  description: '',
  sizes: ['S', 'M', 'L', 'XL'],
  stock: { S: 10, M: 10, L: 10, XL: 10 },
};

export default function AdminPage() {
  const {
    stats,
    orders,
    products,
    outbox,
    loading,
    activeTab,
    setActiveTab,
    fetchStats,
    fetchOrders,
    fetchProducts,
    fetchOutbox,
    updateOrderStatus,
    createProduct,
    updateProduct,
    deleteProduct,
  } = useAdminStore();

  const refreshStoreProducts = useProductStore((s) => s.fetchProducts);
  const showToast = useUiStore((s) => s.showToast);

  const [editingProduct, setEditingProduct] = useState(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const refreshAll = () => {
    fetchStats();
    fetchOrders();
    fetchProducts();
    fetchOutbox();
  };

  useEffect(() => {
    refreshAll();
  }, []);

  const openCreateForm = () => {
    setEditingProduct(null);
    setForm(EMPTY_FORM);
    setShowProductForm(true);
  };

  const openEditForm = (product) => {
    const sizes = Array.isArray(product.sizes) && product.sizes.length > 0
      ? product.sizes
      : product.shape === 'bag'
        ? ['One size']
        : ['S', 'M', 'L', 'XL'];
    const stock = {};
    for (const s of sizes) {
      stock[s] = Number(product.stock?.[s] ?? 0);
    }
    setEditingProduct(product);
    setForm({
      name: product.name || '',
      type: product.type || 'Áo thun',
      shape: product.shape || 'tee',
      color: product.color || '#E6D6C3',
      price: product.price ?? 0,
      oldPrice: product.oldPrice ?? '',
      tag: product.tag || '',
      description: product.description || '',
      sizes,
      stock,
    });
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name,
      type: form.type,
      shape: form.shape,
      color: form.color,
      colors: editingProduct?.colors?.length ? editingProduct.colors : [form.color],
      price: Number(form.price),
      oldPrice: form.oldPrice === '' ? null : Number(form.oldPrice),
      tag: form.tag,
      description: form.description,
      sizes: form.sizes,
      stock: form.stock,
    };

    const result = editingProduct
      ? await updateProduct(editingProduct._id, payload)
      : await createProduct(payload);

    setSaving(false);
    if (!result.success) {
      showToast(result.message);
      return;
    }

    showToast(editingProduct ? 'Đã cập nhật sản phẩm và tồn kho' : 'Đã thêm sản phẩm mới');
    setShowProductForm(false);
    refreshStoreProducts();
  };

  const handleDeleteProduct = async (product) => {
    if (!window.confirm(`Xóa sản phẩm "${product.name}"?`)) return;
    const result = await deleteProduct(product._id);
    if (!result.success) {
      showToast(result.message);
      return;
    }
    showToast('Đã xóa sản phẩm');
    refreshStoreProducts();
  };

  const handleOrderStatusChange = async (orderId, nextStatus) => {
    const result = await updateOrderStatus(orderId, nextStatus);
    if (!result.success) {
      showToast(result.message);
      return;
    }
    showToast('Đã cập nhật trạng thái đơn hàng');
    refreshStoreProducts();
  };

  const totalProducts = stats?.totalProducts ?? products.length;
  const totalOrders = stats?.totalOrders ?? orders.length;
  const revenue = stats?.revenue ?? 0;
  const ordersByStatus = stats?.ordersByStatus || {
    pending: 0,
    processing: 0,
    shipping: 0,
    completed: 0,
    cancelled: 0,
  };
  const completedOrders = ordersByStatus.completed ?? 0;

  const recentOrders = (
    stats?.recentOrders?.length ? stats.recentOrders : orders
  ).slice(0, 5);

  const displayOrders = orders.length > 0 ? orders : (stats?.recentOrders || []);
  const statusTotal = Object.values(ordersByStatus).reduce((sum, n) => sum + (Number(n) || 0), 0);

  return (
    <section className="relative px-[5.2%] pt-8 pb-20 min-h-[75vh] bg-paper text-ink">
      <RuleButton section="admin" />

      <div className="text-xs text-[#81736b] mb-5">
        <Link to="/" className="hover:underline">Trang chủ</Link>
        {' / '}
        <span>Admin</span>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 mb-7 pr-8">
        <div>
          <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">
            TMF CONTROL CENTER
          </div>
          <h1 className="text-[clamp(28px,3.6vw,46px)] tracking-tight leading-tight font-bold mt-2">
            Admin Dashboard
          </h1>
          <p className="text-sm text-[#756b65] mt-1">
            Quản lý tổng quan, đơn hàng, sản phẩm, tồn kho và hạ tầng xử lý nền.
          </p>
        </div>

        <button
          type="button"
          onClick={refreshAll}
          disabled={loading}
          className="inline-flex items-center gap-2 bg-ink text-white px-4 py-2.5 text-xs font-bold tracking-wide hover:bg-accent transition-colors disabled:opacity-60"
        >
          <span>{loading ? 'Đang tải...' : '↻ Làm mới dữ liệu'}</span>
        </button>
      </div>

      <AdminNav activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard icon="👕" value={totalProducts} label="Tổng sản phẩm" trend="Catalog" />
            <StatCard icon="📦" value={totalOrders} label="Tổng đơn hàng" trend="Orders" />
            <StatCard icon="💰" value={formatPrice(Number(revenue) || 0)} label="Doanh thu" trend="VND" />
            <StatCard
              icon="✅"
              value={completedOrders}
              label="Đơn hoàn thành"
              trend={totalOrders > 0 ? `${Math.round((completedOrders / totalOrders) * 100)}%` : '0%'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-ink">Đơn hàng gần đây (5 mới nhất)</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('orders')}
                  className="text-xs font-bold text-accent hover:underline"
                >
                  Xem tất cả →
                </button>
              </div>
              <OrderTable orders={recentOrders} compact />
            </div>

            <div className="bg-paper border border-[#d8cfc6] p-5 h-fit">
              <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">
                ORDER BREAKDOWN
              </div>
              <h2 className="text-base font-bold text-ink mt-1 mb-4">
                Đơn hàng theo trạng thái
              </h2>

              <div className="space-y-4">
                {STATUS_BREAKDOWN.map((item) => {
                  const count = Number(ordersByStatus[item.key]) || 0;
                  const pct = statusTotal > 0 ? Math.round((count / statusTotal) * 100) : 0;

                  return (
                    <div key={item.key}>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="inline-flex items-center gap-2 font-semibold text-ink">
                          <span className={`w-2 h-2 rounded-full ${item.dotClass}`} />
                          {item.label}
                        </span>
                        <span className="font-bold text-ink">
                          {count} <span className="text-ink/55 font-normal">({pct}%)</span>
                        </span>
                      </div>
                      <div className="w-full h-2 bg-muted overflow-hidden">
                        <div
                          className={`h-full ${item.barClass} transition-all duration-300`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-bold text-ink">
              Danh sách đơn hàng ({displayOrders.length})
            </h2>
            <span className="text-xs text-ink/60">
              Đổi trạng thái trực tiếp trên dropdown (chuyển sang Đã hủy sẽ tự hoàn tồn kho).
            </span>
          </div>
          <OrderTable orders={displayOrders} onUpdateStatus={handleOrderStatusChange} />
        </div>
      )}

      {activeTab === 'products' && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-ink">
                Danh sách sản phẩm ({products.length})
              </h2>
              <span className="text-xs text-ink/60">
                Thêm, sửa thông tin và cập nhật tồn kho theo từng size.
              </span>
            </div>
            <button
              type="button"
              onClick={openCreateForm}
              className="bg-ink text-white px-4 py-2 text-xs font-bold hover:bg-accent transition-colors"
            >
              + Thêm sản phẩm
            </button>
          </div>

          {showProductForm && (
            <form onSubmit={handleSaveProduct} className="border border-[#d8cfc6] bg-muted/40 p-5 mb-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm uppercase tracking-wider text-accent">
                  {editingProduct ? `Sửa sản phẩm: ${editingProduct.name}` : 'Thêm sản phẩm mới'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="text-xs underline text-ink/70"
                >
                  Đóng
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <label className="flex flex-col gap-1 font-semibold">
                  Tên sản phẩm
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 font-semibold">
                  Danh mục
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  >
                    {PRODUCT_TYPES.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <label className="flex flex-col gap-1 font-semibold">
                  Kiểu minh họa SVG
                  <select
                    value={form.shape}
                    onChange={(e) => {
                      const shape = e.target.value;
                      const sizes = shape === 'bag' ? ['One size'] : ['S', 'M', 'L', 'XL'];
                      const stock = {};
                      for (const s of sizes) stock[s] = Number(form.stock[s] ?? 10);
                      setForm({ ...form, shape, sizes, stock });
                    }}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  >
                    {PRODUCT_SHAPES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <label className="flex flex-col gap-1 font-semibold">
                  Giá bán (VND)
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 font-semibold">
                  Giá cũ (tùy chọn)
                  <input
                    type="number"
                    min="0"
                    value={form.oldPrice}
                    onChange={(e) => setForm({ ...form, oldPrice: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 font-semibold">
                  Màu chủ đạo (Hex)
                  <input
                    type="text"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  />
                </label>
                <label className="flex flex-col gap-1 font-semibold">
                  Nhãn (NEW / SALE / ...)
                  <input
                    type="text"
                    value={form.tag}
                    onChange={(e) => setForm({ ...form, tag: e.target.value })}
                    className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                  />
                </label>
              </div>

              <div className="text-xs">
                <div className="font-semibold mb-1.5">Tồn kho theo size</div>
                <div className="flex flex-wrap gap-3">
                  {form.sizes.map((size) => (
                    <label key={size} className="flex items-center gap-2 bg-white border border-[#d8cfc6] px-3 py-1.5">
                      <span className="font-bold">{size}</span>
                      <input
                        type="number"
                        min="0"
                        value={form.stock[size] ?? 0}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            stock: { ...form.stock, [size]: Number(e.target.value) },
                          })
                        }
                        className="w-16 border border-[#e6ddd4] px-2 py-1 text-ink"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1 text-xs font-semibold">
                Mô tả
                <textarea
                  rows="2"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="border border-[#d8cfc6] bg-white p-2.5 text-ink font-normal"
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-ink text-white px-5 py-2.5 text-xs font-bold hover:bg-accent transition-colors disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : editingProduct ? 'Lưu thay đổi' : 'Tạo sản phẩm'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  className="border border-[#c9beb3] bg-white px-4 py-2.5 text-xs font-semibold"
                >
                  Hủy
                </button>
              </div>
            </form>
          )}

          <ProductTable
            products={products}
            onEdit={openEditForm}
            onDelete={handleDeleteProduct}
          />
        </div>
      )}

      {activeTab === 'system' && <SystemPanel outbox={outbox} />}
    </section>
  );
}
