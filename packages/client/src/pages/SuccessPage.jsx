import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { formatPrice } from '../utils/format';

const STATUS_LABELS = {
  pending: 'Chờ xử lý',
  processing: 'Đang xử lý',
  shipping: 'Đang giao',
  completed: 'Hoàn thành',
  cancelled: 'Đã hủy',
};

export default function SuccessPage() {
  const location = useLocation();
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!location.state?.order);

  useEffect(() => {
    if (order) return;
    let lastId = null;
    try {
      lastId = sessionStorage.getItem('tmf-last-order-id');
    } catch {}

    if (!lastId) {
      setLoading(false);
      return;
    }

    fetch(`/api/orders/${encodeURIComponent(lastId)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success) setOrder(json.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [order]);

  return (
    <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
      <div className="text-xs text-[#81736b] mb-6">
        <Link to="/" className="hover:underline">Trang chủ</Link> / Xác nhận đơn hàng
      </div>

      <div className="mb-8">
        <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">THANK YOU / FORM.</div>
        <h1 className="text-[clamp(32px,4.4vw,62px)] tracking-tight leading-tight font-bold mt-3">
          {order ? 'Cảm ơn bạn!' : 'Xác nhận đơn hàng'}
        </h1>
      </div>

      {loading ? (
        <div className="text-center bg-[#f1ebe4] p-14 text-sm text-[#756b65]">
          Đang tải thông tin đơn hàng...
        </div>
      ) : order ? (
        <div className="max-w-[760px] mx-auto bg-[#f1ebe4] border border-[#ded5cc] p-8 md:p-10">
          <div className="text-center">
            <div className="text-[48px] text-[#829174]">✓</div>
            <h2 className="text-2xl font-bold mt-2">Đặt hàng thành công</h2>
            <p className="text-[#756b65] mt-2">
              Mã đơn: <strong className="text-ink">#{order.orderNumber}</strong>
              {' · '}Trạng thái:{' '}
              <strong className="text-ink">{STATUS_LABELS[order.status] || order.status}</strong>
            </p>
            <p className="text-xs text-[#5b6950] mt-2">
              {order.emailSent
                ? `Đã gửi email xác nhận tới ${order.customerEmail}`
                : 'Đơn hàng đang chờ xử lý và gửi email xác nhận'}
            </p>
          </div>

          <div className="border-t border-[#d8cfc6] mt-6 pt-5 space-y-2 text-sm">
            {(order.items || []).map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-4">
                <span>
                  {item.name} · Size {item.size} × {item.qty}
                </span>
                <strong>{formatPrice((item.price || 0) * (item.qty || 1))}</strong>
              </div>
            ))}
          </div>

          <div className="border-t border-[#d8cfc6] mt-4 pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-[#756b65]">
              <span>Tạm tính</span>
              <span>{formatPrice(order.subtotal || order.totalAmount)}</span>
            </div>
            <div className="flex justify-between text-[#756b65]">
              <span>Phí vận chuyển</span>
              <span>{order.shippingFee ? formatPrice(order.shippingFee) : 'Miễn phí'}</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-[#5b6950]">
                <span>Giảm giá ({order.couponCode || 'FORM10'})</span>
                <span>−{formatPrice(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold pt-2 border-t border-[#d8cfc6]">
              <span>Tổng thanh toán</span>
              <span>{formatPrice(order.totalAmount)}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
            <Link to="/orders" className="bg-ink text-white px-5 py-3 font-bold text-[13px] hover:bg-accent transition-colors">
              Xem đơn hàng
            </Link>
            <Link to="/catalog" className="border border-[#bfb2a7] px-5 py-3 text-sm bg-paper">
              Tiếp tục mua sắm
            </Link>
          </div>
        </div>
      ) : (
        <div className="text-center bg-[#f1ebe4] p-14">
          <h2 className="text-xl font-bold">Chưa có đơn hàng gần đây</h2>
          <p className="text-[#756b65] mt-2">Hãy thử đặt một đơn hàng để xem xác nhận.</p>
          <Link to="/catalog" className="inline-block bg-ink text-white px-5 py-3 font-bold text-[13px] mt-4">
            Khám phá sản phẩm
          </Link>
        </div>
      )}
    </div>
  );
}
