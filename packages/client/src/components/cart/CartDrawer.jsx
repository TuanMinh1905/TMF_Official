import { useNavigate } from 'react-router-dom';
import useCartStore from '../../store/cartStore';
import useUiStore from '../../store/uiStore';
import GarmentSVG from '../svg/GarmentSVG';
import Modal from '../ui/Modal';
import { formatPrice } from '../../utils/format';

export default function CartDrawer() {
  const { items, isOpen, toggleDrawer, updateQty, removeItem } = useCartStore();
  const showToast = useUiStore((s) => s.showToast);
  const navigate = useNavigate();

  const totalAmount = items.reduce((s, i) => s + i.price * i.qty, 0);

  const handleQty = async (index, delta) => {
    const result = await updateQty(index, delta);
    if (result && !result.success) {
      showToast(result.message);
    }
  };

  const handleRemove = async (index) => {
    const result = await removeItem(index);
    if (result && !result.success) {
      showToast(result.message);
    }
  };

  const handleCheckout = () => {
    toggleDrawer(false);
    navigate('/checkout');
  };

  return (
    <Modal isOpen={isOpen} onClose={() => toggleDrawer(false)}>
      <h2 className="text-2xl font-bold mb-4">
        Giỏ hàng ({items.reduce((s, i) => s + i.qty, 0)})
      </h2>

      {items.length === 0 ? (
        <p className="text-[#777] py-8">Giỏ hàng đang trống.</p>
      ) : (
        <>
          {items.map((item, index) => (
            <div
              key={item._id || `${item.productId}-${item.size}-${index}`}
              className="grid grid-cols-[76px_1fr_auto] gap-4 items-center py-3 border-b border-[#ddd]"
            >
              <div className="aspect-square bg-muted flex items-center justify-center">
                <GarmentSVG shape={item.shape} color={item.color} className="w-full h-full" />
              </div>
              <div>
                <strong className="text-sm">{item.name}</strong>
                <p className="text-xs text-[#666] mt-1">
                  Size: {item.size} · {formatPrice(item.price)}
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <button
                    type="button"
                    onClick={() => handleQty(index, -1)}
                    className="border border-[#ddd] px-2 py-0.5 text-sm"
                  >
                    −
                  </button>
                  <span className="text-sm">{item.qty}</span>
                  <button
                    type="button"
                    onClick={() => handleQty(index, 1)}
                    className="border border-[#ddd] px-2 py-0.5 text-sm"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(index)}
                    className="text-xs text-[#756b65] underline ml-2"
                  >
                    Xóa
                  </button>
                </div>
              </div>
              <strong className="text-sm">{formatPrice(item.price * item.qty)}</strong>
            </div>
          ))}

          <h3 className="text-lg font-bold mt-4 mb-4">Tạm tính: {formatPrice(totalAmount)}</h3>
          <button
            type="button"
            onClick={handleCheckout}
            className="w-full bg-ink text-white py-4 font-bold text-[13px] hover:bg-accent transition-colors"
          >
            Tiến hành thanh toán →
          </button>
        </>
      )}
    </Modal>
  );
}
