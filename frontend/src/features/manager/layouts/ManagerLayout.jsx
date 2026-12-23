import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import {
  Building2,
  BedDouble,
  AlertCircle,
  ExternalLink,
  ShieldCheck,
  Tags,
  CircleDollarSign,
  CalendarCheck,
  CalendarRange,
  ChevronRight,
  Sparkles,
  Receipt,
  BarChart3,
  LayoutDashboard,
  RefreshCw,
  User as UserIcon,
  Home,
  Clock,
} from 'lucide-react';
import { getAssignedHomestayApi } from '../api';
import { useAuth } from '../../auth/context/useAuth';
import StatusBadge from '../../../components/ui/StatusBadge';

const NAV_ITEMS = [
  {
    to: '/manager/dashboard',
    label: 'Trung tâm điều hành',
    icon: LayoutDashboard,
    end: true,
  },
  {
    to: '/manager/calendar',
    label: 'Lịch phòng',
    icon: CalendarRange,
    end: true,
  },
  {
    to: '/manager/homestay',
    label: 'Thông tin cơ sở',
    icon: Building2,
    end: true,
  },
  {
    to: '/manager/bookings',
    label: 'Đơn đặt phòng',
    icon: CalendarCheck,
    end: false,
  },
  {
    to: '/manager/rooms',
    label: 'Quản lý phòng',
    icon: BedDouble,
    end: false,
  },
  {
    to: '/manager/services',
    label: 'Quản lý dịch vụ',
    icon: Sparkles,
    end: false,
  },
  {
    to: '/manager/room-types',
    label: 'Loại phòng',
    icon: Tags,
    end: true,
  },
  {
    to: '/manager/price-rules',
    label: 'Quy tắc giá',
    icon: CircleDollarSign,
    end: true,
  },
  {
    to: '/manager/expenses',
    label: 'Chi phí',
    icon: Receipt,
    end: true,
  },
  {
    to: '/manager/reports',
    label: 'Báo cáo',
    icon: BarChart3,
    end: false,
  },
];

export function ManagerLayout() {
  const { user } = useAuth();
  const [homestay, setHomestay] = useState(null);
  const [loading, setLoading] = useState(true);
  const [checkingAgain, setCheckingAgain] = useState(false);
  const [notAssigned, setNotAssigned] = useState(false);
  const [error, setError] = useState(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    let active = true;

    async function fetchAssignedHomestay() {
      try {
        const data = await getAssignedHomestayApi();
        if (!active) return;
        setHomestay(data);
        setNotAssigned(false);
        setError(null);
      } catch (err) {
        if (!active) return;
        const code = err.response?.data?.error?.code;
        setHomestay(null);
        if (code === 'HOMESTAY_NOT_ASSIGNED') {
          setNotAssigned(true);
          setError(null);
        } else {
          setNotAssigned(false);
          setError(
            err.response?.data?.error?.message ||
              'Không thể tải thông tin cơ sở homestay được phân công.'
          );
        }
      } finally {
        if (active) {
          setLoading(false);
          setCheckingAgain(false);
        }
      }
    }

    fetchAssignedHomestay();
    return () => {
      active = false;
    };
  }, [reloadTick]);

  const handleRecheck = () => {
    setCheckingAgain(true);
    setReloadTick((v) => v + 1);
  };

  // 1. Trạng thái đang kiểm tra phân công cơ sở (chưa mount Outlet để tránh gọi hàng loạt API bị 403)
  if (loading) {
    return (
      <div className="flex flex-col lg:flex-row lg:items-start lg:gap-8">
        <aside className="hidden lg:flex lg:w-68 xl:w-72 shrink-0 flex-col gap-4">
          <div className="h-44 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
          <div className="h-80 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
        </aside>
        <main className="flex-1 min-w-0 w-full space-y-4">
          <div className="h-24 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
        </main>
      </div>
    );
  }

  // 2. Tài khoản Manager chưa được phân công cơ sở -> chặn toàn bộ màn hình vận hành (/manager/*)
  if (notAssigned) {
    return (
      <div className="mx-auto max-w-2xl py-6 sm:py-12">
        <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]">
          {/* Header trạng thái chờ phân công */}
          <div className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-6 py-7 text-center sm:px-8">
            <div className="relative mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80">
              <Building2 className="h-8 w-8" aria-hidden="true" />
              <span className="absolute -bottom-1 -right-1 grid h-6 w-6 place-items-center rounded-full bg-white text-amber-600 shadow-xs ring-1 ring-amber-200">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>

            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
              Chờ phân công cơ sở
            </span>

            <h1 className="mt-3 text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Tài khoản chưa được phân công homestay
            </h1>
            <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-[var(--color-muted)]">
              Xin chào <strong className="text-[var(--color-ink)]">{user?.fullName || 'Quản lý'}</strong>
              {user?.email ? ` (${user.email})` : ''}. Tài khoản Quản lý cơ sở của bạn đã được kích hoạt nhưng hiện chưa gắn với cơ sở homestay nào.
            </p>
          </div>

          {/* Nội dung hướng dẫn & thao tác hợp lệ */}
          <div className="space-y-5 px-6 py-6 sm:px-8">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-4 text-xs sm:text-sm text-[var(--color-body)] space-y-2.5">
              <p className="font-semibold text-[var(--color-ink)]">
                Các bước tiếp theo để bắt đầu vận hành:
              </p>
              <ol className="list-decimal space-y-1.5 pl-4 text-xs sm:text-sm leading-relaxed text-[var(--color-muted)]">
                <li>
                  Liên hệ <strong className="text-[var(--color-ink)]">Giám đốc (Director)</strong> để được phân công phụ trách cơ sở homestay tương ứng.
                </li>
                <li>
                  Toàn bộ tính năng vận hành (đặt phòng hộ, quản lý phòng, duyệt cọc, dịch vụ, chi phí và báo cáo) sẽ tự động mở ngay khi tài khoản được gán cơ sở.
                </li>
                <li>
                  Trong thời gian chờ, bạn vẫn có thể cập nhật hồ sơ hoặc đổi mật khẩu tại trang{' '}
                  <strong className="text-[var(--color-ink)]">Tài khoản cá nhân</strong>.
                </li>
              </ol>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-center">
              <button
                type="button"
                onClick={handleRecheck}
                disabled={checkingAgain}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`h-4 w-4 ${checkingAgain ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>{checkingAgain ? 'Đang kiểm tra...' : 'Kiểm tra lại phân công'}</span>
              </button>

              <Link
                to="/account"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)]"
              >
                <UserIcon className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
                <span>Tài khoản cá nhân</span>
              </Link>

              <Link
                to="/"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-transparent px-4 text-sm font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                <span>Về trang chủ</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. Lỗi kết nối / máy chủ khi tải cơ sở -> không render các trang con bị thiếu dữ liệu
  if (error || !homestay) {
    return (
      <div className="mx-auto max-w-xl py-8 sm:py-12">
        <div className="rounded-2xl border border-[var(--color-danger)]/25 bg-white p-6 text-center shadow-[var(--shadow-1)] space-y-4">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--color-danger-soft)] text-[var(--color-danger)]">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[var(--color-ink)]">
              Không thể tải thông tin cơ sở phụ trách
            </h1>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {error || 'Đã xảy ra lỗi khi kiểm tra cơ sở homestay của bạn.'}
            </p>
          </div>
          <div className="flex justify-center gap-2.5">
            <button
              type="button"
              onClick={handleRecheck}
              disabled={checkingAgain}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--color-ink)] px-5 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${checkingAgain ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>{checkingAgain ? 'Đang thử lại...' : 'Thử lại'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Manager đã được phân công cơ sở -> hiển thị đầy đủ khu vực điều hành
  return (
    <div className="space-y-6">
      {/* Top Mobile Bar (hiển thị trên màn hình nhỏ < lg) */}
      <div className="lg:hidden space-y-3.5 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" />
              <span>Quản lý cơ sở</span>
            </div>
            <h1 className="truncate text-lg font-bold text-[var(--color-ink)]">
              {homestay.name}
            </h1>
          </div>
          <StatusBadge type="homestay" status={homestay.status} />
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-xs text-[var(--color-muted)]">
          <span className="truncate">{homestay.address}, {homestay.province}</span>
          <Link
            to={`/homestays/${homestay.id}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1 text-[var(--color-primary)] font-semibold hover:underline"
          >
            <span>Xem trang</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        </div>

        {/* Mobile Horizontal Tabs */}
        <nav className="flex gap-1.5 overflow-x-auto pt-1 pb-1 scrollbar-none" aria-label="Menu quản lý di động">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${isActive
                  ? 'bg-[var(--color-primary)] text-white shadow-xs'
                  : 'bg-[var(--color-surface-soft)] text-[var(--color-body)] hover:text-[var(--color-ink)]'
                }`
              }
            >
              <item.icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bố cục 2 cột tiêu chuẩn: Cột dọc điều hành bên trái, Nội dung bên phải */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:gap-8">
        {/* Cột dọc bên trái (Desktop Sidebar) - cuộn độc lập trong viewport để không bị kẹt theo nội dung chính */}
        <aside className="hidden lg:flex lg:w-68 xl:w-72 shrink-0 flex-col gap-3.5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 sidebar-scroll">
          {/* Thẻ thông tin tóm tắt Homestay */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)] space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold shadow-xs">
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Cơ sở quản lý
                  </span>
                  <h2 className="truncate text-base font-bold text-[var(--color-ink)]" title={homestay.name}>
                    {homestay.name}
                  </h2>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-body)]">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)] font-medium">Trạng thái:</span>
                <StatusBadge type="homestay" status={homestay.status} />
              </div>
              <div className="flex items-start justify-between gap-2">
                <span className="text-[var(--color-muted)] font-medium shrink-0">Khu vực:</span>
                <span className="font-semibold text-right text-[var(--color-ink)] truncate">{homestay.province}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--color-muted)] font-medium shrink-0">Hotline:</span>
                <span className="font-semibold text-[var(--color-ink)]">{homestay.hotlinePhone || 'Chưa có'}</span>
              </div>
            </div>

            <Link
              to={`/homestays/${homestay.id}`}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] py-2 text-xs font-semibold text-[var(--color-body)] hover:bg-[var(--color-border)] hover:text-[var(--color-ink)] transition-colors"
            >
              <span>Xem trang công khai</span>
              <ExternalLink className="h-3.5 w-3.5 text-[var(--color-muted)]" />
            </Link>
          </div>

          {/* Cột dọc Danh mục điều hành (Vertical Navigation) */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-1)] space-y-1.5">
            <div className="px-3 pt-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Danh mục điều hành
            </div>
            <nav className="flex flex-col space-y-0.5" aria-label="Menu quản lý">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-xl px-3.5 py-2 text-sm font-semibold transition-all ${isActive
                      ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold border border-[var(--color-primary-disabled)] shadow-xs'
                      : 'text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] border border-transparent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-3">
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${isActive
                            ? 'text-[var(--color-primary)]'
                            : 'text-[var(--color-muted)] group-hover:text-[var(--color-ink)]'
                          }`}
                        />
                        <span>{item.label}</span>
                      </div>
                      <ChevronRight
                        className={`h-4 w-4 transition-transform ${isActive
                          ? 'text-[var(--color-primary)] opacity-100 translate-x-0.5'
                          : 'text-[var(--color-muted)] opacity-0 group-hover:opacity-60'
                        }`}
                      />
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Thẻ vai trò và hướng dẫn */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3.5 text-xs text-[var(--color-muted)] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" />
              <span>Khu vực Quản lý</span>
            </div>
            <p className="leading-relaxed">
              Hệ thống điều hành cơ sở: cập nhật hồ sơ, quản lý phòng &amp; giá, duyệt cọc và hủy đơn đặt phòng.
            </p>
          </div>
        </aside>

        {/* Khu vực nội dung chính bên phải */}
        <main className="flex-1 min-w-0 w-full">
          <Outlet
            context={{
              homestay,
              reloadHomestay: () => {
                setReloadTick((v) => v + 1);
              },
            }}
          />
        </main>
      </div>
    </div>
  );
}

export default ManagerLayout;
