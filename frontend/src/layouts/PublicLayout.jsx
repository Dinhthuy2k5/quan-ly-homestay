import React, { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CalendarCheck, ChevronDown, Home, LogIn, LogOut, Menu, User as UserIcon } from 'lucide-react';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../lib/constants';
import { useAuth } from '../features/auth/context/useAuth';

const ROLE_BADGES = {
  CUSTOMER: { label: 'Khách hàng', className: 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border-[var(--color-border)]' },
  MANAGER: { label: 'Quản lý cơ sở', className: 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border-[var(--color-border)]' },
  DIRECTOR: { label: 'Giám đốc', className: 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border-[var(--color-border)]' },
  ADMIN: { label: 'Quản trị viên', className: 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border-[var(--color-border)]' },
};

export function PublicLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const isInternalRoute =
    location.pathname.startsWith('/manager') ||
    location.pathname.startsWith('/director') ||
    location.pathname.startsWith('/admin');
  const { user, isAuthenticated, logout } = useAuth();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [menuOpen]);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/', { replace: true });
  };

  const getInitials = (name) => {
    if (!name) return 'HS';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-surface)] text-[var(--color-ink)]">
      <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--color-border)] bg-white/95 backdrop-blur-md">
        <div className={`mx-auto flex h-16 ${isInternalRoute ? 'max-w-[1760px]' : 'max-w-[1440px]'} items-center justify-between gap-3 px-4 sm:h-20 sm:px-6`}>
          <Link to="/" aria-label="Homestay — Trang chủ" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-[var(--color-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)] sm:text-xl">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Home aria-hidden="true" className="h-5 w-5" />
            </span>
            <span className="hidden sm:inline">Homestay</span>
          </Link>

          <div ref={menuRef} className="relative flex shrink-0 items-center gap-2">
            {/* Khung hiển thị tài khoản cá nhân */}
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-label="Mở menu tài khoản cá nhân"
                className="flex h-11 sm:h-12 items-center gap-2.5 rounded-full border border-[var(--color-border)] bg-white py-1.5 pl-3 pr-2.5 shadow-[var(--shadow-1)] transition-all hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-1)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
              >
                <Menu aria-hidden="true" className="h-4 w-4 text-[var(--color-body)]" />

                <span
                  className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-[var(--color-surface-soft)] text-xs sm:text-sm font-semibold text-[var(--color-ink)]"
                  aria-hidden="true"
                >
                  {getInitials(user?.fullName)}
                </span>

                {/* Thông tin tên và vai trò rõ nét */}
                <div className="hidden sm:flex flex-col text-left">
                  <span className="max-w-[130px] md:max-w-[160px] truncate text-xs sm:text-sm font-bold text-[var(--color-ink)] leading-tight">
                    {user?.fullName || 'Tài khoản'}
                  </span>
                  <span className="text-[11px] text-[var(--color-muted)] font-medium leading-tight">
                    {ROLE_BADGES[user?.role]?.label || 'Đã đăng nhập'}
                  </span>
                </div>

                <ChevronDown
                  className={`hidden sm:block h-4 w-4 text-[var(--color-muted)] transition-transform ${menuOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMenuOpen((open) => !open)}
                aria-expanded={menuOpen}
                aria-label="Mở menu đăng nhập"
                className="flex h-11 items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-3 py-1.5 shadow-[var(--shadow-1)] transition-all hover:border-[var(--color-border-strong)] hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
              >
                <Menu aria-hidden="true" className="h-4 w-4 text-[var(--color-body)]" />
                <div className="flex items-center gap-1.5">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--color-surface-soft)] text-[var(--color-muted)]" aria-hidden="true">
                    <UserIcon className="h-4 w-4" />
                  </span>
                  <span className="hidden sm:inline text-xs font-semibold text-[var(--color-ink)]">Đăng nhập</span>
                </div>
              </button>
            )}

            {menuOpen && (
              <nav
                aria-label="Menu chính"
                className="absolute right-0 top-14 sm:top-15 z-[var(--z-dropdown)] w-72 sm:w-80 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-2.5 shadow-[var(--shadow-2)]"
              >
                {isAuthenticated ? (
                  <>
                    {/* Thẻ thông tin tài khoản cá nhân lớn và đồng bộ tông màu thiết kế */}
                    <div className="mb-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3.5 shadow-xs">
                      <div className="flex items-center gap-3">
                        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--color-primary)] text-sm font-bold text-white shadow-sm">
                          {getInitials(user?.fullName)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-[var(--color-ink)]">
                            {user?.fullName || 'Người dùng'}
                          </p>
                          <p className="truncate text-xs text-[var(--color-muted)]">{user?.email}</p>
                          <span
                            className={`mt-1.5 inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              ROLE_BADGES[user?.role]?.className || 'bg-white text-[var(--color-body)] border-[var(--color-border)]'
                            }`}
                          >
                            {ROLE_BADGES[user?.role]?.label || 'Khách hàng'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <Link
                      to="/account"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium hover:bg-[var(--color-surface-soft)] transition-colors"
                    >
                      <UserIcon className="h-4 w-4 text-[var(--color-primary)]" />
                      <span className="font-semibold text-[var(--color-ink)]">Tài khoản cá nhân</span>
                    </Link>

                    {user?.role === 'CUSTOMER' && (
                      <Link
                        to="/customer/bookings"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-medium hover:bg-[var(--color-surface-soft)] transition-colors"
                      >
                        <CalendarCheck className="h-4 w-4 text-[var(--color-primary)]" />
                        <span className="font-semibold text-[var(--color-ink)]">Chuyến đi của tôi</span>
                      </Link>
                    )}

                    {user?.role === 'MANAGER' && (
                      <Link
                        to="/manager"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-soft)] transition-colors"
                      >
                        Khu vực Quản lý homestay
                      </Link>
                    )}
                    {user?.role === 'DIRECTOR' && (
                      <Link
                        to="/director"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-soft)] transition-colors"
                      >
                        Khu vực Giám đốc
                      </Link>
                    )}
                    {user?.role === 'ADMIN' && (
                      <Link
                        to="/admin/users"
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-[var(--radius-sm)] px-3 py-2.5 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-surface-soft)] transition-colors"
                      >
                        Khu vực Quản trị viên
                      </Link>
                    )}

                    <div className="my-1.5 border-t border-[var(--color-border)]" />

                    <Link
                      to="/"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium hover:bg-[var(--color-surface-soft)] text-gray-700"
                    >
                      Khám phá homestay
                    </Link>
                    <Link
                      to="/search"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium hover:bg-[var(--color-surface-soft)] text-gray-700"
                    >
                      Danh sách homestay
                    </Link>

                    <div className="my-1.5 border-t border-[var(--color-border)]" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-3 py-2 text-left text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Đăng xuất</span>
                    </button>
                  </>
                ) : (
                  <>
                    {/* Khung tài khoản khi chưa đăng nhập */}
                    <div className="mb-2 rounded-xl border border-gray-200 bg-gray-50/80 p-3.5 text-center">
                      <p className="text-sm font-semibold text-[var(--color-ink)]">Tài khoản</p>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">Đăng nhập để đặt phòng và lưu homestay yêu thích</p>
                      <div className="mt-3 flex gap-2">
                        <Link
                          to="/login"
                          onClick={() => setMenuOpen(false)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-primary)] py-2 text-center text-xs font-semibold text-white shadow-xs hover:opacity-95"
                        >
                          <LogIn className="h-3.5 w-3.5" />
                          <span>Đăng nhập</span>
                        </Link>
                        <Link
                          to="/register"
                          onClick={() => setMenuOpen(false)}
                          className="flex-1 rounded-lg border border-[var(--color-border)] bg-white py-2 text-center text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)]"
                        >
                          Đăng ký
                        </Link>
                      </div>
                    </div>

                    <div className="my-1 border-t border-[var(--color-border)]" />

                    <Link
                      to="/"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium hover:bg-[var(--color-surface-soft)] text-gray-700"
                    >
                      Khám phá homestay
                    </Link>
                    <Link
                      to="/search"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-[var(--radius-sm)] px-3 py-2 text-sm font-medium hover:bg-[var(--color-surface-soft)] text-gray-700"
                    >
                      Tìm kiếm
                    </Link>
                  </>
                )}
              </nav>
            )}
          </div>
        </div>
      </header>

      <main className={`mx-auto w-full ${isInternalRoute ? 'max-w-[1760px]' : 'customer-area max-w-[1440px]'} flex-1 px-4 py-6 sm:px-6 sm:py-8`}>
        <Outlet />
      </main>

      <footer className="mt-auto border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]">
        <div className={`mx-auto grid ${isInternalRoute ? 'max-w-[1760px]' : 'max-w-[1440px]'} gap-8 px-4 py-8 text-sm sm:grid-cols-3 sm:px-6`}>
          <div>
            <h2 className="font-semibold text-[var(--color-ink)]">Khám phá</h2>
            <Link to="/search" className="mt-3 inline-block text-[var(--color-body)] hover:underline">Xem tất cả homestay</Link>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--color-ink)]">Hỗ trợ đặt phòng</h2>
            <p className="mt-3 leading-relaxed text-[var(--color-body)]">Liên hệ trực tiếp homestay qua số hotline trên trang thông tin cơ sở.</p>
          </div>
          <div>
            <h2 className="font-semibold text-[var(--color-ink)]">Thời gian lưu trú</h2>
            <p className="mt-3 text-[var(--color-body)]">Nhận phòng từ {CHECK_IN_TIME}</p>
            <p className="mt-1 text-[var(--color-body)]">Trả phòng đến hết {CHECK_OUT_DEADLINE}</p>
          </div>
          <p className="border-t border-[var(--color-border)] pt-5 text-xs text-[var(--color-muted)] sm:col-span-3">© 2026 Hệ thống quản lý vận hành homestay</p>
        </div>
      </footer>

    </div>
  );
}

export default PublicLayout;
