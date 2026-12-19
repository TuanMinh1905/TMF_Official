import { create } from 'zustand';

const SESSION_KEY = 'tmf-session-id';

function getOrCreateSessionId() {
  try {
    let id = localStorage.getItem(SESSION_KEY);
    if (!id) {
      id = 'tmf_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
      localStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return 'tmf_default_session';
  }
}

function mapCartItems(serverCart) {
  if (!serverCart || !Array.isArray(serverCart.items)) return [];
  return serverCart.items.map((item) => ({
    _id: item._id,
    productId: item.productId,
    name: item.name,
    shape: item.shape || 'tee',
    color: item.color || '#E6D6C3',
    size: item.size,
    qty: item.qty,
    price: item.price,
  }));
}

const useCartStore = create((set, get) => ({
  sessionId: getOrCreateSessionId(),
  items: [],
  couponCode: '',
  isOpen: false,
  loading: false,

  toggleDrawer: (value) => {
    set((state) => ({ isOpen: typeof value === 'boolean' ? value : !state.isOpen }));
  },

  setCouponCode: (couponCode) => set({ couponCode }),

  fetchCart: async () => {
    const sessionId = get().sessionId;
    set({ loading: true });
    try {
      const res = await fetch(`/api/cart/${encodeURIComponent(sessionId)}`);
      const json = await res.json();
      if (res.ok && json.success) {
        set({ items: mapCartItems(json.data) });
      }
    } catch (err) {
      console.error('Cart fetch error:', err);
    } finally {
      set({ loading: false });
    }
  },

  addItem: async (product, size, qty = 1, selectedColor) => {
    const sessionId = get().sessionId;
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          productId: product._id,
          size,
          color: selectedColor || product.color,
          qty,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Không thể thêm vào giỏ hàng' };
      }
      set({ items: mapCartItems(json.data) });
      return { success: true };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  updateQty: async (index, delta) => {
    const { items, sessionId } = get();
    const target = items[index];
    if (!target) return { success: false, message: 'Không tìm thấy sản phẩm trong giỏ' };
    const nextQty = target.qty + delta;
    if (nextQty <= 0) {
      return get().removeItem(index);
    }

    try {
      const res = await fetch(
        `/api/cart/${encodeURIComponent(sessionId)}/items/${encodeURIComponent(target._id)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qty: nextQty }),
        },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Không thể cập nhật số lượng' };
      }
      set({ items: mapCartItems(json.data) });
      return { success: true };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  removeItem: async (index) => {
    const { items, sessionId } = get();
    const target = items[index];
    if (!target) return { success: false, message: 'Không tìm thấy sản phẩm trong giỏ' };

    try {
      const res = await fetch(
        `/api/cart/${encodeURIComponent(sessionId)}/items/${encodeURIComponent(target._id)}`,
        { method: 'DELETE' },
      );
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Không thể xóa sản phẩm' };
      }
      set({ items: mapCartItems(json.data) });
      return { success: true };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  clearCart: async () => {
    const sessionId = get().sessionId;
    set({ items: [], couponCode: '' });
    try {
      await fetch(`/api/cart/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Clear cart error:', err);
    }
  },

  getCount: () => get().items.reduce((sum, item) => sum + item.qty, 0),
  getSubtotal: () => get().items.reduce((sum, item) => sum + item.price * item.qty, 0),
}));

export default useCartStore;
