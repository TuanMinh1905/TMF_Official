import { create } from 'zustand';

const USER_KEY = 'tmf-user';
const TOKEN_KEY = 'tmf-token';

const loadUser = () => {
  try {
    return JSON.parse(localStorage.getItem(USER_KEY)) || null;
  } catch {
    return null;
  }
};

const loadToken = () => {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
};

const saveAuth = (user, token) => {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
};

const useAuthStore = create((set, get) => ({
  user: loadUser(),
  token: loadToken(),
  loading: false,

  register: async (name, email, password, phone = '') => {
    set({ loading: true });
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, phone }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Đăng ký thất bại' };
      }
      saveAuth(json.data.user, json.data.token);
      set({ user: json.data.user, token: json.data.token });
      return { success: true, user: json.data.user };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    } finally {
      set({ loading: false });
    }
  },

  login: async (email, password) => {
    set({ loading: true });
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Đăng nhập thất bại' };
      }
      saveAuth(json.data.user, json.data.token);
      set({ user: json.data.user, token: json.data.token });
      return { success: true, user: json.data.user };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    } finally {
      set({ loading: false });
    }
  },

  fetchMe: async () => {
    const token = get().token;
    if (!token) return null;
    try {
      const res = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        saveAuth(null, null);
        set({ user: null, token: null });
        return null;
      }
      const json = await res.json();
      if (res.ok && json.success) {
        saveAuth(json.data, token);
        set({ user: json.data });
        return json.data;
      }
      return null;
    } catch {
      return null;
    }
  },

  updateProfile: async ({ name, phone, address }) => {
    const token = get().token;
    if (!token) return { success: false, message: 'Vui lòng đăng nhập lại' };
    set({ loading: true });
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ name, phone, address }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Cập nhật thông tin thất bại' };
      }
      saveAuth(json.data, token);
      set({ user: json.data });
      return { success: true, user: json.data };
    } catch {
      return { success: false, message: 'Không thể kết nối máy chủ' };
    } finally {
      set({ loading: false });
    }
  },

  logout: () => {
    saveAuth(null, null);
    set({ user: null, token: null });
  },

  isLoggedIn: () => Boolean(get().user && get().token),
}));

export default useAuthStore;
