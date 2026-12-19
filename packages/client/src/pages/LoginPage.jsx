import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import useUiStore from '../store/uiStore';
import EditorialSVG from '../components/svg/EditorialSVG';

export default function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const loading = useAuthStore((s) => s.loading);
  const showToast = useUiStore((s) => s.showToast);
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    const result = await login(email, password);
    if (!result.success) {
      setErrorMsg(result.message);
      return;
    }
    showToast(`Xin chào, ${result.user.name}`);
    navigate('/account');
  };

  return (
    <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
      <div className="text-xs text-[#81736b] mb-6">
        <Link to="/" className="hover:underline">Trang chủ</Link> / Đăng nhập
      </div>

      <div className="mb-8">
        <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">FORM. MEMBERS</div>
        <h1 className="text-[clamp(32px,4.4vw,62px)] tracking-tight leading-tight font-bold mt-3">Đăng nhập</h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 max-w-[960px] mx-auto border border-[#d8cfc6]">
        <div className="bg-[#d9dfd2] min-h-[470px] overflow-hidden hidden md:block">
          <EditorialSVG scene="olive" className="w-full h-full" />
        </div>

        <form onSubmit={handleSubmit} className="p-9">
          <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">WELCOME TO FORM.</div>
          <h2 className="text-[25px] tracking-tight font-bold mt-3 mb-2">Chào mừng trở lại.</h2>
          <p className="text-[#756b65] leading-relaxed mb-6">
            Đăng nhập để lưu thông tin giao hàng và theo dõi đơn hàng của bạn.
          </p>

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs p-3 mb-4">
              {errorMsg}
            </div>
          )}

          <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
            />
          </label>
          <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
            Mật khẩu
            <input
              type="password"
              required
              minLength={6}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-ink text-white py-4 font-bold text-[13px] mt-2 hover:bg-accent transition-colors disabled:opacity-60"
          >
            {loading ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </button>

          <p className="mt-4">
            <Link to="/register" className="text-xs underline text-[#756b65]">
              Chưa có tài khoản? Đăng ký
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
