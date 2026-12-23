import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  ChevronRight,
  CircleDollarSign,
  FileSearch,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../auth/context/useAuth';
import { getDirectorPriceRequestsApi } from '../api';

const DIRECTOR_NAV_ITEMS = [
  {
    to: '/director/dashboard',
    label: 'Trung tâm điều hành',
    icon: LayoutDashboard,
    end: false,
  },
  {
    to: '/director/reports',
    label: 'Báo cáo công ty',
    icon: BarChart3,
    end: false,
  },
  {
    to: '/director/homestays',
    label: 'Quản lý cơ sở',
    icon: Building2,
    end: false,
  },
  {
    to: '/director/price-requests',
    label: 'Phê duyệt giá',
    icon: CircleDollarSign,
    end: false,
    showPendingBadge: true,
  },
  {
    to: '/director/expenses',
    label: 'Kiểm toán chi phí',
    icon: FileSearch,
    end: false,
  },
  {
    to: '/director/policies',
    label: 'Chính sách công ty',
    icon: ScrollText,
    end: false,
  },
];

export function DirectorLayout() {
  const { user } = useAuth();
  const [pendingPriceCount, setPendingPriceCount] = useState(0);

  // Nạp số yêu cầu giá đang chờ duyệt để hiển thị badge trên sidebar và tự cập nhật khi duyệt/từ chối
  useEffect(() => {
    let active = true;
    const fetchPendingCount = () => {
      getDirectorPriceRequestsApi({ status: 'PENDING_APPROVAL', page: 0, size: 1 })
        .then((res) => {
          if (active) setPendingPriceCount(res?.meta?.totalElements ?? 0);
        })
        .catch(() => {});
    };

    fetchPendingCount();
    window.addEventListener('director:pending-price-changed', fetchPendingCount);
    return () => {
      active = false;
      window.removeEventListener('director:pending-price-changed', fetchPendingCount);
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Thanh điều hướng cho màn hình nhỏ (< lg) */}
      <div className="lg:hidden space-y-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
              <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Giám đốc công ty</span>
            </div>
            <h1 className="truncate text-lg font-bold text-[var(--color-ink)]">
              {user?.fullName || 'Khu vực Giám đốc'}
            </h1>
          </div>
        </div>

        <nav className="flex gap-1.5 overflow-x-auto pt-1 pb-1 scrollbar-none" aria-label="Menu giám đốc di động">
          {DIRECTOR_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isActive
                    ? 'bg-[var(--color-primary)] text-white shadow-xs'
                    : 'bg-[var(--color-surface-soft)] text-[var(--color-body)] hover:text-[var(--color-ink)]'
                }`
              }
            >
              <item.icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
              {item.showPendingBadge && pendingPriceCount > 0 && (
                <span className="ml-0.5 inline-flex min-w-4.5 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {pendingPriceCount > 99 ? '99+' : pendingPriceCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bố cục 2 cột chuẩn đồng bộ với ManagerLayout */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:gap-8">
        <aside className="hidden lg:flex lg:w-68 xl:w-72 shrink-0 flex-col gap-3.5 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 sidebar-scroll">
          {/* Thẻ thông tin vai trò Giám đốc */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)] space-y-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)] shadow-xs">
                <Building2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  Điều hành toàn công ty
                </span>
                <h2 className="truncate text-base font-bold text-[var(--color-ink)]" title={user?.fullName}>
                  {user?.fullName || 'Giám đốc'}
                </h2>
              </div>
            </div>

            {user?.email && (
              <div className="border-t border-[var(--color-border)] pt-2.5 text-xs text-[var(--color-muted)] truncate">
                {user.email}
              </div>
            )}
          </div>

          {/* Menu điều hướng dọc */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-1)] space-y-1.5">
            <div className="px-3 pt-1 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Danh mục quản trị
            </div>
            <nav className="flex flex-col space-y-1" aria-label="Menu giám đốc">
              {DIRECTOR_NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `group flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all ${
                      isActive
                        ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold border border-[var(--color-primary-disabled)] shadow-xs'
                        : 'text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] border border-transparent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-3">
                        <item.icon
                          className={`h-4 w-4 shrink-0 transition-colors ${
                            isActive
                              ? 'text-[var(--color-primary)]'
                              : 'text-[var(--color-muted)] group-hover:text-[var(--color-ink)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {item.showPendingBadge && pendingPriceCount > 0 && (
                          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {pendingPriceCount > 99 ? '99+' : pendingPriceCount}
                          </span>
                        )}
                        <ChevronRight
                          className={`h-4 w-4 transition-transform ${
                            isActive
                              ? 'text-[var(--color-primary)] opacity-100 translate-x-0.5'
                              : 'text-[var(--color-muted)] opacity-0 group-hover:opacity-60'
                          }`}
                          aria-hidden="true"
                        />
                      </div>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Ghi chú phạm vi vai trò */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3.5 text-xs text-[var(--color-muted)] space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
              <ShieldCheck className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Khu vực Giám đốc</span>
            </div>
            <p className="leading-relaxed">
              Theo dõi báo cáo vận hành toàn công ty, quản lý cơ sở homestay, phân công Quản lý, phê duyệt quy tắc giá phòng và quản lý chính sách chung.
            </p>
          </div>
        </aside>

        {/* Nội dung chính */}
        <main className="flex-1 min-w-0 w-full">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default DirectorLayout;
