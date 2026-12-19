import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import useAuthStore from '../store/authStore';
import useUiStore from '../store/uiStore';
import AccountMenu from '../components/account/AccountMenu';

export default function AccountPage() {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const logout = useAuthStore((s) => s.logout);
  const loading = useAuthStore((s) => s.loading);
  const showToast = useUiStore((s) => s.showToast);

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.address?.city || '');
  const [ward, setWard] = useState(user?.address?.ward || '');
  const [address, setAddress] = useState(user?.address?.address || '');
  const [orderCount, setOrderCount] = useState(0);

  const isLoggedIn = Boolean(user);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setCity(user.address?.city || '');
    setWard(user.address?.ward || '');
    setAddress(user.address?.address || '');

    fetch(`/api/orders?email=${encodeURIComponent(user.email)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.data)) {
          setOrderCount(json.data.length);
        }
      })
      .catch(() => {});
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    const result = await updateProfile({
      name,
      phone,
      address: { city, ward, address },
    });
    if (!result.success) {
      showToast(result.message);
      return;
    }
    showToast('Đã lưu thông tin tài khoản');
  };

  return (
    <div className="px-[5.2%] pt-9 pb-20 min-h-[65vh]">
      <div className="text-xs text-[#81736b] mb-6">
        <Link to="/" className="hover:underline">Trang chủ</Link> / Tài khoản
      </div>

      <div className="mb-8">
        <div className="text-[10px] tracking-[2px] uppercase text-accent font-bold">MY FORM.</div>
        <h1 className="text-[clamp(32px,4.4vw,62px)] tracking-tight leading-tight font-bold mt-3">
          Tài khoản của tôi
        </h1>
        <p className="text-[#756b65]">
          {isLoggedIn ? `Xin chào, ${user.name}.` : 'Quản lý trải nghiệm mua sắm của bạn.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-7">
        <AccountMenu isLoggedIn={isLoggedIn} onLogout={logout} />

        <div>
          {isLoggedIn ? (
            <>
              <form onSubmit={handleSave} className="border border-[#ded5cc] p-6 mb-5">
                <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-4">Thông tin cá nhân</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                    Họ và tên
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                    Email
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="border border-[#d8cfc6] bg-[#f4efe9] p-3 text-[#756b65] w-full font-normal cursor-not-allowed"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                  Số điện thoại
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                  />
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                    Tỉnh / Thành phố
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                    Phường / Xã
                    <input
                      type="text"
                      value={ward}
                      onChange={(e) => setWard(e.target.value)}
                      className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1.5 mb-4 text-[13px] font-semibold">
                  Địa chỉ chi tiết
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="border border-[#d8cfc6] bg-white p-3 text-ink w-full font-normal"
                  />
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="bg-ink text-white px-5 py-3 font-bold text-[13px] hover:bg-accent transition-colors disabled:opacity-60"
                >
                  {loading ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </form>

              <div className="border border-[#ded5cc] p-6">
                <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-2">Đơn hàng gần đây</h2>
                <p className="text-[#756b65] text-sm">
                  {orderCount ? `${orderCount} đơn hàng đã đặt` : 'Bạn chưa có đơn hàng nào.'}
                </p>
                <Link to="/orders" className="text-xs underline text-[#756b65] mt-2 inline-block">
                  Xem đơn hàng ↗
                </Link>
              </div>
            </>
          ) : (
            <div className="border border-[#ded5cc] p-6">
              <h2 className="text-[25px] tracking-tight font-bold mt-0 mb-2">Chào bạn!</h2>
              <p className="text-[#756b65] leading-relaxed mb-4">
                Đăng nhập để quản lý thông tin giao hàng và đơn hàng của bạn.
              </p>
              <Link to="/login" className="inline-block bg-ink text-white px-5 py-3 font-bold text-[13px] mr-3">
                Đăng nhập
              </Link>
              <Link to="/register" className="inline-block border border-[#bfb2a7] px-5 py-3 text-sm">
                Đăng ký
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
