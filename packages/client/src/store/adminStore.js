import { create } from 'zustand';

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

  fetchProducts: async () => {
    try {
      const res = await fetch('/api/products');
      const json = await res.json();
      if (json.success) set({ products: json.data });
    } catch (err) {
      console.error('Products fetch error:', err);
    }
  },

  fetchOutbox: async () => {
    try {
      const res = await fetch('/api/stats/outbox');
      const json = await res.json();
      if (json.success) set({ outbox: json.data });
    } catch (err) {
      console.error('Outbox fetch error:', err);
    }
  },

  updateOrderStatus: async (orderId, status) => {
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Cập nhật trạng thái thất bại' };
      }
      await Promise.all([get().fetchOrders(), get().fetchStats(), get().fetchProducts()]);
      return { success: true, data: json.data };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  createProduct: async (payload) => {
    try {
      const res = await fetch('/api/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Tạo sản phẩm thất bại' };
      }
      await Promise.all([get().fetchProducts(), get().fetchStats()]);
      return { success: true, data: json.data };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  updateProduct: async (productId, payload) => {
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Cập nhật sản phẩm thất bại' };
      }
      await Promise.all([get().fetchProducts(), get().fetchStats()]);
      return { success: true, data: json.data };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },

  deleteProduct: async (productId) => {
    try {
      const res = await fetch(`/api/products/${encodeURIComponent(productId)}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Xóa sản phẩm thất bại' };
      }
      await Promise.all([get().fetchProducts(), get().fetchStats()]);
      return { success: true };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    }
  },
}));

export default useAdminStore;
