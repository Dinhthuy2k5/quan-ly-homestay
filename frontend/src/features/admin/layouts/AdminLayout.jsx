import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { ChevronRight, Shield, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../../auth/context/useAuth';

const ADMIN_NAV_ITEMS = [
  {
    to: '/admin/users',
    label: 'Quản lý tài khoản',
    icon: Users,
    end: false,
  },
];

export function AdminLayout() {
  const { user } = useAuth();

  return (
    <div className="space-y-5">
      {/* Thanh điều hướng gọn cho màn hình nhỏ (< lg) */}
      <div className="lg:hidden space-y-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)]">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-muted)]">
              <Shield className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Quản trị hệ thống</span>
            </div>
            <h1 className="truncate text-base font-bold text-[var(--color-ink)]">
              {user?.fullName || 'Quản trị viên'}
            </h1>
          </div>
        </div>

        <nav className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none" aria-label="Menu quản trị viên di động">
          {ADMIN_NAV_ITEMS.map((item) => (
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
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Bố cục 2 cột gọn gàng: sidebar 232px nhường tối đa chiều ngang cho bảng dữ liệu */}
      <div className="flex flex-col lg:flex-row lg:items-start lg:gap-6">
        <aside className="hidden lg:flex lg:w-58 xl:w-60 shrink-0 flex-col gap-3 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 sidebar-scroll">
          <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]">
            {/* Đầu thẻ định danh Admin */}
            <div className="border-b border-[var(--color-border)] p-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Quản trị hệ thống
                  </span>
                  <h2 className="truncate text-sm font-bold text-[var(--color-ink)]" title={user?.fullName}>
                    {user?.fullName || 'Quản trị viên'}
                  </h2>
                </div>
              </div>
              {user?.email && (
                <p className="mt-2 truncate text-xs text-[var(--color-muted)]" title={user.email}>
                  {user.email}
                </p>
              )}
            </div>

            {/* Danh mục điều hướng */}
            <div className="p-2.5">
              <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                Danh mục
              </div>
              <nav className="flex flex-col space-y-1" aria-label="Menu quản trị viên">
                {ADMIN_NAV_ITEMS.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
                        isActive
                          ? 'bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-bold'
                          : 'text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <item.icon
                            className={`h-4 w-4 shrink-0 transition-colors ${
                              isActive
                                ? 'text-[var(--color-primary)]'
                                : 'text-[var(--color-muted)] group-hover:text-[var(--color-ink)]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{item.label}</span>
                        </div>
                        <ChevronRight
                          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                            isActive
                              ? 'text-[var(--color-primary)] opacity-100'
                              : 'text-[var(--color-muted)] opacity-0 group-hover:opacity-60'
                          }`}
                          aria-hidden="true"
                        />
                      </>
                    )}
                  </NavLink>
                ))}
              </nav>
            </div>

            {/* Ghi chú phạm vi tích hợp gọn đáy sidebar */}
            <div className="border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-4 py-3 text-[11px] leading-relaxed text-[var(--color-muted)]">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Phạm vi quyền hạn</span>
              </div>
              <p>
                Quản trị tài khoản &amp; định danh. Phân công cơ sở và chính sách kinh doanh thuộc Giám đốc.
              </p>
            </div>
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

export default AdminLayout;
