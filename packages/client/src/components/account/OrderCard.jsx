import { formatPrice } from '../../utils/format';

const STEPS = ['Đặt hàng', 'Đang xử lý', 'Đang giao', 'Hoàn thành'];

const STATUS_META = {
  pending: { label: 'Chờ xử lý', badge: 'bg-yellow-100 text-yellow-800 border border-yellow-300', step: 0 },
  processing: { label: 'Đang xử lý', badge: 'bg-blue-100 text-blue-800 border border-blue-300', step: 1 },
  shipping: { label: 'Đang giao', badge: 'bg-amber-100 text-amber-800 border border-amber-300', step: 2 },
  completed: { label: 'Hoàn thành', badge: 'bg-[#dce3d3] text-ink border border-[#b7c4a9]', step: 3 },
  cancelled: { label: 'Đã hủy', badge: 'bg-red-100 text-red-800 border border-red-300', step: -1 },
};

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function OrderCard({ order, onCancel }) {
  const meta = STATUS_META[order.status] || STATUS_META.pending;
  const canCancel = onCancel && order.status !== 'cancelled' && order.status !== 'shipping';
  const addrParts = [
    order.shippingAddress?.address,
    order.shippingAddress?.ward,
    order.shippingAddress?.city,
  ].filter(Boolean);

  return (
    <article className="border border-[#d8cfc6] p-5 mb-4 bg-paper">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">
            ORDER / {formatDate(order.createdAt)}
          </div>
          <h2 className="text-[25px] tracking-tight font-bold">#{order.orderNumber}</h2>
        </div>
        <div className="flex items-center gap-3">
          <span className={`inline-block px-3 py-1 text-xs font-semibold ${meta.badge}`}>
            {meta.label}
          </span>
          {canCancel && (
            <button
              type="button"
              onClick={() => onCancel(order._id)}
              className="border border-red-300 text-red-700 px-3 py-1 text-xs font-semibold hover:bg-red-50 transition-colors"
            >
              Hủy đơn
            </button>
          )}
        </div>
      </div>

      {order.status !== 'cancelled' && (
        <div className="grid grid-cols-4 gap-1 my-5 max-md:grid-cols-2">
          {STEPS.map((step, i) => (
            <div
              key={step}
              className={`border-t-[3px] pt-3 px-1 text-xs ${
                i <= meta.step ? 'border-[#829174] font-bold text-ink' : 'border-[#d4c8bb] text-[#8a7f76]'
              }`}
            >
              {i <= meta.step ? `✓ ${step}` : step}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-1 my-3">
        {(order.items || []).map((item, i) => (
          <p key={i} className="text-sm flex justify-between gap-3">
            <span>{item.name} · Size {item.size} × {item.qty}</span>
            <span className="font-semibold">{formatPrice((item.price || 0) * (item.qty || 1))}</span>
          </p>
        ))}
      </div>

      {(addrParts.length > 0 || order.emailSent) && (
        <div className="text-xs text-[#756b65] mt-3 space-y-1">
          {addrParts.length > 0 && <p>Giao tới: {addrParts.join(', ')}</p>}
          <p>
            Thanh toán: {order.paymentMethod === 'transfer' ? 'Chuyển khoản' : 'COD'}
            {' · '}
            {order.emailSent ? 'Đã gửi email xác nhận' : 'Chưa gửi email xác nhận'}
          </p>
        </div>
      )}

      <div className="flex justify-between border-t border-[#ddd3c9] pt-4 mt-4 text-[19px] font-bold">
        <span>Tổng tiền</span>
        <span>{formatPrice(order.totalAmount)}</span>
      </div>
    </article>
  );
}
