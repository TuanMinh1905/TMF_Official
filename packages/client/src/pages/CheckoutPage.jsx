import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useCartStore from '../store/cartStore';
import useAuthStore from '../store/authStore';
import useProductStore from '../store/productStore';
import useUiStore from '../store/uiStore';
import OrderSummary from '../components/cart/OrderSummary';

export default function CheckoutPage() {
  const items = useCartStore((s) => s.items);
  const sessionId = useCartStore((s) => s.sessionId);
  const couponCode = useCartStore((s) => s.couponCode);
  const getSubtotal = useCartStore((s) => s.getSubtotal);
  const clearCart = useCartStore((s) => s.clearCart);
  const fetchProducts = useProductStore((s) => s.fetchProducts);
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const showToast = useUiStore((s) => s.showToast);
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.address?.city || '');
  const [ward, setWard] = useState(user?.address?.ward || '');
  const [address, setAddress] = useState(user?.address?.address || '');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (user) {
      setName((prev) => prev || user.name || '');
      setEmail((prev) => prev || user.email || '');
      setPhone((prev) => prev || user.phone || '');
      setCity((prev) => prev || user.address?.city || '');
      setWard((prev) => prev || user.address?.ward || '');
      setAddress((prev) => prev || user.address?.address || '');
    }
  }, [user]);

  const subtotal = getSubtotal();
  const shipping = subtotal >= 699000 || !items.length ? 0 : 30000;
  const discount = couponCode === 'FORM10' ? Math.round(subtotal * 0.1) : 0;
  const total = Math.max(0, subtotal + shipping - discount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!items.length || submitting) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId,
          customerName: name,
          customerEmail: email,
          customerPhone: phone,
          shippingAddress: { city, ward, address, note },
          paymentMethod,
          couponCode,
          items,
        }),
      });
      const json = await res.json();

      if (!res.ok || !json.success) {
        const msg = json.message || 'Đặt hàng thất bại, vui lòng thử lại';
        setErrorMsg(msg);
        showToast(msg);
        return;
      }

      try {
        sessionStorage.setItem('tmf-last-order-id', json.data._id);
        localStorage.setItem('tmf-last-email', email.trim().toLowerCase());
      } catch {}

      await clearCart();
      fetchProducts();
      navigate('/success', { state: { order: json.data } });
    } catch {
      const msg = 'Không thể kết nối máy chủ để tạo đơn hàng';
      setErrorMsg(msg);
      showToast(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!items.length) {
    return (
      <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
        <div className="text-center bg-[#f1ebe4] p-14 mt-10">
          <h2 className="text-xl font-bold">Chưa có sản phẩm</h2>
          <p className="text-[#756b65] mt-2">Vui lòng thêm sản phẩm trước khi thanh toán.</p>
          <Link to="/catalog" className="inline-block bg-ink text-white px-5 py-3 font-bold text-[13px] mt-4">
            Khám phá sản phẩm
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
      <div className="text-xs text-[#81736b] mb-6">
        <Link to="/" className="hover:underline">Trang chủ</Link>
        {' / '}<Link to="/cart" className="hover:underline">Giỏ hàng</Link> / Thanh toán
      </div>

      <div className="mb-8">
        <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">CHECKOUT / 01</div>
        <h1 className="text-[clamp(32px,4.4vw,62px)] tracking-tight leading-tight font-bold mt-3">Thanh toán</h1>
        <p className="text-[#756b65] leading-relaxed max-w-[620px]">
          Thông tin giao hàng và phương thức thanh toán.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 mb-6 text-sm">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-[1.4fr_0.8fr] gap-10 items-start">
        <form onSubmit={handleSubmit}>
          {/* Panel 1 */}
          <div className="border border-[#ded5cc] p-6 mb-5">
            <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-4">01 / Thông tin liên hệ</h2>
            <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
              Họ và tên
              <input
                name="name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
              />
            </label>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                Email
                <input
                  name="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                />
              </label>
              <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                Số điện thoại
                <input
                  name="phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                />
              </label>
            </div>
          </div>

          {/* Panel 2 */}
          <div className="border border-[#ded5cc] p-6 mb-5">
            <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-4">02 / Địa chỉ giao hàng</h2>
            <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
              Tỉnh / Thành phố
              <input
                name="city"
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
              />
            </label>
            <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
              Phường / Xã
              <input
                name="ward"
                type="text"
                required
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
              />
            </label>
            <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
              Số nhà, tên đường
              <input
                name="address"
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
              />
            </label>
            <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
              Ghi chú (không bắt buộc)
              <textarea
                name="note"
                rows="3"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
              />
            </label>
            <div className="bg-[#e1e5da] p-3.5 text-[13px] leading-relaxed">
              Giao hàng tiêu chuẩn · dự kiến 2–5 ngày · Miễn phí cho đơn từ 699.000₫
            </div>
          </div>

          {/* Panel 3 */}
          <div className="border border-[#ded5cc] p-6 mb-5">
            <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-4">03 / Thanh toán</h2>
            <label className="block border border-[#d8cec4] p-3.5 my-2.5 text-sm cursor-pointer">
              <input
                type="radio"
                name="payment"
                value="COD"
                checked={paymentMethod === 'COD'}
                onChange={() => setPaymentMethod('COD')}
                className="accent-accent mr-2"
              />
              Thanh toán khi nhận hàng (COD)
            </label>
            <label className="block border border-[#d8cec4] p-3.5 my-2.5 text-sm cursor-pointer">
              <input
                type="radio"
                name="payment"
                value="transfer"
                checked={paymentMethod === 'transfer'}
                onChange={() => setPaymentMethod('transfer')}
                className="accent-accent mr-2"
              />
              Chuyển khoản ngân hàng
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full bg-ink text-white py-4 font-bold text-[13px] hover:bg-accent transition-colors disabled:opacity-60"
          >
            {submitting ? 'Đang xử lý đơn hàng...' : 'Xác nhận đặt hàng ↗'}
          </button>
          <p className="text-xs text-[#756b65] leading-relaxed mt-3">
            Đơn hàng và tồn kho được lưu trực tiếp vào MongoDB qua API thật.
          </p>
        </form>

        <OrderSummary
          subtotal={subtotal}
          shipping={shipping}
          discount={discount}
          total={total}
          showItems
          items={items}
        >
          {couponCode === 'FORM10' && (
            <p className="text-xs text-[#5b6950] font-semibold mt-3">
              Đã áp dụng mã ưu đãi: FORM10 (-10%)
            </p>
          )}
        </OrderSummary>
      </div>
    </div>
  );
}
