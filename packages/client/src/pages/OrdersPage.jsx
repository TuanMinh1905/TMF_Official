import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import OrderCard from '../components/account/OrderCard';
import useAuthStore from '../store/authStore';
import useProductStore from '../store/productStore';
import useUiStore from '../store/uiStore';

export default function OrdersPage() {
  const user = useAuthStore((s) => s.user);
  const fetchProducts = useProductStore((s) => s.fetchProducts);
  const showToast = useUiStore((s) => s.showToast);

  const initialEmail = (() => {
    if (user?.email) return user.email;
    try {
      return localStorage.getItem('tmf-last-email') || '';
    } catch {
      return '';
    }
  })();

  const [lookupEmail, setLookupEmail] = useState(initialEmail);
  const [activeEmail, setActiveEmail] = useState(initialEmail);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadOrders = useCallback(async (emailFilter) => {
    setLoading(true);
    try {
      const qs = emailFilter ? `?email=${encodeURIComponent(emailFilter.trim().toLowerCase())}` : '';
      if (!qs) {
        setOrders([]);
        setLoading(false);
        return;
      }
      const res = await fetch(`/api/orders${qs}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setOrders(json.data);
      }
    } catch {
      showToast('Không thể tải danh sách đơn hàng');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (user?.email) {
      setLookupEmail(user.email);
      setActiveEmail(user.email);
      loadOrders(user.email);
    } else if (activeEmail) {
      loadOrders(activeEmail);
    }
  }, [user?.email, loadOrders]);

  const handleLookup = (e) => {
    e.preventDefault();
    const clean = lookupEmail.trim().toLowerCase();
    setActiveEmail(clean);
    try {
      if (clean) localStorage.setItem('tmf-last-email', clean);
    } catch {}
    loadOrders(clean);
  };

  const handleCancelOrder = async (orderId) => {
    if (!window.confirm('Bạn có chắc muốn hủy đơn hàng này? Tồn kho sẽ được hoàn lại.')) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
        method: 'PATCH',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        showToast(json.message || 'Không thể hủy đơn hàng');
        return;
      }
      showToast('Đã hủy đơn hàng và hoàn tồn kho');
      await loadOrders(activeEmail);
      fetchProducts();
    } catch {
      showToast('Không thể kết nối máy chủ');
    }
  };

  return (
    <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
      <div className="text-xs text-[#81736b] mb-6">
        <Link to="/" className="hover:underline">Trang chủ</Link>
        {' / '}<Link to="/account" className="hover:underline">Tài khoản</Link> / Đơn hàng
      </div>

      <div className="mb-8">
        <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">MY ORDERS</div>
        <h1 className="text-[clamp(32px,4.4vw,62px)] tracking-tight leading-tight font-bold mt-3">
          Đơn hàng của tôi
        </h1>
        <p className="text-[#756b65]">Theo dõi trạng thái xử lý và quản lý đơn hàng từ MongoDB.</p>
      </div>

      {!user && (
        <form onSubmit={handleLookup} className="flex flex-wrap gap-3 mb-6 max-w-[560px]">
          <input
            type="email"
            required
            placeholder="Nhập email đặt hàng để tra cứu..."
            value={lookupEmail}
            onChange={(e) => setLookupEmail(e.target.value)}
            className="flex-1 min-w-[240px] border border-[#d8cfc6] bg-white px-3.5 py-2.5 text-sm text-ink"
          />
          <button
            type="submit"
            className="bg-ink text-white px-5 py-2.5 text-xs font-bold hover:bg-accent transition-colors"
          >
            Tra cứu đơn
          </button>
        </form>
      )}

      {loading ? (
        <div className="bg-[#f1ebe4] p-10 text-center text-sm text-[#756b65]">
          Đang tải đơn hàng...
        </div>
      ) : orders.length > 0 ? (
        orders.map((order) => (
          <OrderCard key={order._id} order={order} onCancel={handleCancelOrder} />
        ))
      ) : (
        <div className="text-center bg-[#f1ebe4] p-14">
          <h2 className="text-xl font-bold">Chưa có đơn hàng</h2>
          <p className="text-[#756b65] mt-2">
            {activeEmail
              ? `Không tìm thấy đơn hàng nào cho ${activeEmail}.`
              : 'Đăng nhập hoặc nhập email đặt hàng để xem đơn của bạn.'}
          </p>
          <Link to="/catalog" className="inline-block bg-ink text-white px-5 py-3 font-bold text-[13px] mt-4">
            Khám phá sản phẩm
          </Link>
        </div>
      )}
    </div>
  );
}
