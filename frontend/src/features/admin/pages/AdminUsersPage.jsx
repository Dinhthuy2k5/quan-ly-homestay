import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  KeyRound,
  Lock,
  MoreHorizontal,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Unlock,
  Users,
} from 'lucide-react';
import { getAdminUsersApi } from '../api';
import AdminCreateUserModal from '../components/AdminCreateUserModal';
import AdminEditUserModal from '../components/AdminEditUserModal';
import AdminResetPasswordModal from '../components/AdminResetPasswordModal';
import AdminUserStatusModal from '../components/AdminUserStatusModal';
import { useAuth } from '../../auth/context/useAuth';
import { getErrorMessage } from '../../../lib/errors';

const CARD_CLASS =
  'rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]';
const NUM_FORMAT = new Intl.NumberFormat('vi-VN');
const PAGE_SIZE = 15;

const ROLE_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'MANAGER', label: 'Quản lý' },
  { value: 'DIRECTOR', label: 'Giám đốc' },
  { value: 'ADMIN', label: 'Quản trị viên' },
  { value: 'CUSTOMER', label: 'Khách hàng' },
];

const ROLE_META = {
  ADMIN: {
    label: 'Quản trị viên',
    badgeClass: 'border-violet-200/80 bg-violet-50 text-violet-800',
    avatarClass: 'bg-violet-100 text-violet-800',
  },
  DIRECTOR: {
    label: 'Giám đốc',
    badgeClass: 'border-amber-200/80 bg-amber-50 text-amber-800',
    avatarClass: 'bg-amber-100 text-amber-800',
  },
  MANAGER: {
    label: 'Quản lý',
    badgeClass: 'border-sky-200/80 bg-sky-50 text-sky-800',
    avatarClass: 'bg-sky-100 text-sky-800',
  },
  CUSTOMER: {
    label: 'Khách hàng',
    badgeClass: 'border-[var(--color-border)] bg-[var(--color-surface-soft)] text-[var(--color-body)]',
    avatarClass: 'bg-[var(--color-surface-soft)] text-[var(--color-ink)]',
  },
};

function getInitials(name) {
  if (!name) return 'TK';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function formatDateParts(value) {
  if (!value) return { date: '—', time: '' };
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return { date: '—', time: '' };
  return {
    date: parsed.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }),
    time: parsed.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

function RoleBadge({ role }) {
  const meta = ROLE_META[role] || {
    label: role || 'Khác',
    badgeClass: 'border-[var(--color-border)] bg-[var(--color-surface-soft)] text-[var(--color-body)]',
  };
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold leading-5 ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

function UserStatusBadge({ status }) {
  const isLocked = status === 'LOCKED';
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5 ${
        isLocked
          ? 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-600/15'
          : 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 shrink-0 rounded-full ${isLocked ? 'bg-rose-500' : 'bg-emerald-500'}`}
        aria-hidden="true"
      />
      <span>{isLocked ? 'Đã khóa' : 'Hoạt động'}</span>
    </span>
  );
}

function ManagerHomestayCell({ user }) {
  if (user.role !== 'MANAGER') {
    return <span className="text-xs text-[var(--color-muted)]">—</span>;
  }
  if (!user.homestayId) {
    return (
      <span className="inline-flex items-center whitespace-nowrap text-xs font-medium text-[var(--color-muted)]">
        Chưa phân công
      </span>
    );
  }
  const isInactive = user.homestayStatus === 'INACTIVE';
  const label = user.homestayName || `Cơ sở #${user.homestayId}`;
  return (
    <div className="inline-flex max-w-[190px] items-center gap-1.5 text-xs text-[var(--color-ink)]">
      <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
      <span className="truncate font-medium" title={label}>
        {label}
      </span>
      {isInactive && (
        <span
          className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
          title="Cơ sở đang tạm ngừng hoạt động"
          aria-label="Cơ sở đang tạm ngừng"
        />
      )}
    </div>
  );
}

/**
 * Menu thao tác gọn dạng Kebab (⋯) chuẩn Stripe/Clerk/Auth0.
 * Định vị fixed theo tọa độ nút bấm để không bao giờ bị cắt bởi overflow-x-auto của bảng.
 */
function RowActionMenu({
  user,
  isSelf,
  isOpen,
  onToggle,
  onClose,
  onEdit,
  onResetPassword,
  onToggleStatus,
}) {
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const [coords, setCoords] = useState(null);

  const isActive = user.status === 'ACTIVE';

  useEffect(() => {
    if (!isOpen) return undefined;

    const updatePosition = () => {
      const btn = triggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const menuWidth = 208;
      const estimatedHeight = 156;
      const openUpward = window.innerHeight - rect.bottom < estimatedHeight + 16;
      const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
      const top = openUpward ? Math.max(12, rect.top - estimatedHeight - 6) : rect.bottom + 6;
      setCoords({ top, left, width: menuWidth });
    };

    updatePosition();

    const handleMouseDown = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(event.target)
      ) {
        onClose();
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [isOpen, onClose]);

  return (
    <div className="inline-flex justify-end">
      <button
        ref={triggerRef}
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Thao tác cho tài khoản ${user.fullName}`}
        className={`grid h-8 w-8 place-items-center rounded-lg border transition cursor-pointer ${
          isOpen
            ? 'border-[var(--color-ink)] bg-[var(--color-surface-soft)] text-[var(--color-ink)]'
            : 'border-transparent text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
        }`}
      >
        <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
      </button>

      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="fixed z-50 rounded-xl border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-2)]"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onEdit(user);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
              <span>Chỉnh sửa thông tin</span>
            </button>

            <button
              type="button"
              role="menuitem"
              disabled={isSelf}
              title={isSelf ? 'Vui lòng đổi mật khẩu của bạn tại trang Tài khoản cá nhân' : undefined}
              onClick={() => {
                onClose();
                onResetPassword(user);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden="true" />
              <span>Đặt lại mật khẩu</span>
            </button>

            <div className="my-1 border-t border-[var(--color-border)]" role="separator" />

            <button
              type="button"
              role="menuitem"
              disabled={isSelf && isActive}
              title={isSelf && isActive ? 'Không thể tự khóa tài khoản đang đăng nhập' : undefined}
              onClick={() => {
                onClose();
                onToggleStatus(user);
              }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                isActive
                  ? 'text-rose-700 hover:bg-rose-50'
                  : 'text-emerald-700 hover:bg-emerald-50'
              }`}
            >
              {isActive ? (
                <>
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Khóa tài khoản</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Mở khóa tài khoản</span>
                </>
              )}
            </button>
          </div>,
          document.body
        )}
    </div>
  );
}

/**
 * Trang quản lý danh sách toàn bộ tài khoản toàn hệ thống dành cho Admin (/admin/users).
 * Kết nối trọn bộ API-ADM-01..05.
 */
export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Thống kê tổng quan độc lập với bộ lọc hiện tại
  const [summary, setSummary] = useState({
    active: 0,
    locked: 0,
    customers: 0,
    managers: 0,
    loading: true,
  });

  // Bộ lọc
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  // Thông báo, menu dòng (tách key desktop/mobile để 2 instance không đóng chéo nhau) & hộp thoại
  const [successMessage, setSuccessMessage] = useState('');
  const [openMenuKey, setOpenMenuKey] = useState(null);
  const closeActionMenu = useCallback(() => setOpenMenuKey(null), []);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [statusTargetUser, setStatusTargetUser] = useState(null);
  const [resetPasswordUser, setResetPasswordUser] = useState(null);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = window.setTimeout(() => setSuccessMessage(''), 4500);
    return () => window.clearTimeout(timer);
  }, [successMessage]);

  // 1. Tải thống kê nhanh toàn hệ thống
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchSummary() {
      setSummary((prev) => ({ ...prev, loading: true }));
      try {
        const [activeRes, lockedRes, customerRes, managerRes] = await Promise.all([
          getAdminUsersApi({ status: 'ACTIVE', page: 0, size: 1, signal }),
          getAdminUsersApi({ status: 'LOCKED', page: 0, size: 1, signal }),
          getAdminUsersApi({ role: 'CUSTOMER', page: 0, size: 1, signal }),
          getAdminUsersApi({ role: 'MANAGER', page: 0, size: 1, signal }),
        ]);
        if (!signal.aborted) {
          setSummary({
            active: activeRes.meta?.totalElements ?? 0,
            locked: lockedRes.meta?.totalElements ?? 0,
            customers: customerRes.meta?.totalElements ?? 0,
            managers: managerRes.meta?.totalElements ?? 0,
            loading: false,
          });
        }
      } catch {
        if (!signal.aborted) {
          setSummary((prev) => ({ ...prev, loading: false }));
        }
      }
    }

    fetchSummary();
    return () => controller.abort();
  }, [reloadKey]);

  // 2. Tải danh sách tài khoản theo bộ lọc & trang hiện tại
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchUsers() {
      setLoading(true);
      setError('');
      setOpenMenuKey(null);
      try {
        const data = await getAdminUsersApi({
          role: roleFilter || undefined,
          status: statusFilter || undefined,
          keyword: appliedKeyword || undefined,
          page,
          size: PAGE_SIZE,
          signal,
        });
        if (!signal.aborted) {
          setUsers(data.items);
          setMeta(data.meta);
        }
      } catch (err) {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải danh sách tài khoản.');
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchUsers();
    return () => controller.abort();
  }, [roleFilter, statusFilter, appliedKeyword, page, reloadKey]);

  const totalAccounts = summary.active + summary.locked;
  const totalInternal = Math.max(0, totalAccounts - summary.customers);
  const hasActiveFilters = Boolean(roleFilter || statusFilter || appliedKeyword);

  const handleSelectRoleTab = (nextRole) => {
    setRoleFilter(nextRole);
    setPage(0);
  };

  const handleChangeStatus = (event) => {
    setStatusFilter(event.target.value);
    setPage(0);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    setPage(0);
    setAppliedKeyword(keywordInput.trim());
  };

  const handleResetFilters = () => {
    setRoleFilter('');
    setStatusFilter('');
    setKeywordInput('');
    setAppliedKeyword('');
    setPage(0);
  };

  const handleUserCreated = (created) => {
    setCreateModalOpen(false);
    setPage(0);
    const roleLabel = ROLE_META[created?.role]?.label || created?.role || 'nội bộ';
    setSuccessMessage(
      `Đã tạo tài khoản ${roleLabel} "${created?.fullName || created?.email || ''}" thành công.`
    );
    setReloadKey((v) => v + 1);
  };

  const handleUserUpdated = (updated) => {
    setEditingUser(null);
    setSuccessMessage(
      `Đã cập nhật thông tin tài khoản "${updated?.fullName || updated?.email || ''}" thành công.`
    );
    setReloadKey((v) => v + 1);
  };

  const handleUserStatusUpdated = (updated, nextStatus) => {
    setStatusTargetUser(null);
    const actionLabel = nextStatus === 'LOCKED' ? 'khóa' : 'mở khóa';
    setSuccessMessage(
      `Đã ${actionLabel} tài khoản "${updated?.fullName || updated?.email || ''}" thành công.`
    );
    setReloadKey((v) => v + 1);
  };

  const handleUserPasswordReset = (_result, targetUser) => {
    setResetPasswordUser(null);
    setSuccessMessage(
      `Đã đặt lại mật khẩu và thu hồi phiên đăng nhập cũ của tài khoản "${targetUser?.fullName || targetUser?.email || ''}".`
    );
    setReloadKey((v) => v + 1);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 pb-10">
      {/* ── Header gọn sắc nét kiểu SaaS ── */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-ink)]">
            Quản lý tài khoản
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">
            Quản trị tài khoản nội bộ, khách hàng và kiểm soát trạng thái truy cập toàn hệ thống.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            disabled={loading}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo tài khoản nội bộ</span>
          </button>
        </div>
      </header>

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            className="font-semibold underline cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── Dải thống kê gọn 1 khối liền mạch (kiểu Stripe / Vercel) ── */}
      <section
        aria-label="Tổng quan tài khoản toàn hệ thống"
        className={`${CARD_CLASS} grid grid-cols-2 divide-y sm:divide-y-0 sm:grid-cols-4 sm:divide-x divide-[var(--color-border)] overflow-hidden`}
      >
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-[var(--color-muted)]">Tổng tài khoản</p>
          {summary.loading ? (
            <div className="mt-1.5 h-7 w-14 animate-pulse rounded bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-[var(--color-ink)]">
              {NUM_FORMAT.format(totalAccounts)}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-l border-[var(--color-border)] sm:border-l-0">
          <p className="text-xs font-medium text-[var(--color-muted)]">Đang hoạt động</p>
          {summary.loading ? (
            <div className="mt-1.5 h-7 w-14 animate-pulse rounded bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-emerald-700">
              {NUM_FORMAT.format(summary.active)}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-[var(--color-muted)]">Đang bị khóa</p>
          {summary.loading ? (
            <div className="mt-1.5 h-7 w-14 animate-pulse rounded bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-rose-700">
              {NUM_FORMAT.format(summary.locked)}
            </p>
          )}
        </div>

        <div className="px-5 py-3.5 border-l border-[var(--color-border)] sm:border-l-0">
          <p className="text-xs font-medium text-[var(--color-muted)]">Nội bộ / Khách hàng</p>
          {summary.loading ? (
            <div className="mt-1.5 h-7 w-20 animate-pulse rounded bg-[var(--color-surface-soft)]" />
          ) : (
            <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
              <span className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                {NUM_FORMAT.format(totalInternal)}
              </span>
              <span className="text-sm font-medium text-[var(--color-muted)]">/</span>
              <span className="text-lg font-semibold text-[var(--color-body)]">
                {NUM_FORMAT.format(summary.customers)}
              </span>
              <span className="ml-1 hidden xl:inline text-[11px] text-[var(--color-muted)]">
                ({NUM_FORMAT.format(summary.managers)} quản lý)
              </span>
            </div>
          )}
        </div>
      </section>

      {/* ── Khối bảng dữ liệu tích hợp thanh bộ lọc (kiểu Clerk / Linear / Stripe) ── */}
      <section className={`${CARD_CLASS} overflow-hidden`} aria-label="Danh sách tài khoản">
        {/* Toolbar lọc & tìm kiếm tích hợp ngay trên đầu bảng */}
        <div className="border-b border-[var(--color-border)] px-4 py-3.5 sm:px-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* Segmented tabs lọc vai trò */}
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[var(--color-surface-soft)] p-1 self-start"
              role="group"
              aria-label="Lọc theo vai trò"
            >
              {ROLE_TABS.map((tab) => {
                const active = roleFilter === tab.value;
                return (
                  <button
                    key={tab.value || 'ALL'}
                    type="button"
                    onClick={() => handleSelectRoleTab(tab.value)}
                    disabled={loading}
                    aria-pressed={active}
                    className={`h-8 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                      active
                        ? 'bg-white text-[var(--color-ink)] shadow-xs'
                        : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Lọc trạng thái + Tìm kiếm */}
            <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="admin-users-status-filter">
                Lọc theo trạng thái tài khoản
              </label>
              <select
                id="admin-users-status-filter"
                value={statusFilter}
                onChange={handleChangeStatus}
                disabled={loading}
                className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] cursor-pointer"
              >
                <option value="">Mọi trạng thái</option>
                <option value="ACTIVE">Đang hoạt động</option>
                <option value="LOCKED">Đã khóa</option>
              </select>

              <label className="relative flex-1 sm:flex-none">
                <span className="sr-only">Tìm theo họ tên, email hoặc số điện thoại</span>
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted)]"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  placeholder="Tìm tên, email, SĐT..."
                  className="h-9 w-full sm:w-56 rounded-xl border border-[var(--color-border)] bg-white pl-8 pr-3 text-xs font-medium text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)]"
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className="h-9 whitespace-nowrap rounded-xl bg-[var(--color-ink)] px-3.5 text-xs font-semibold text-white transition hover:bg-black disabled:opacity-50 cursor-pointer"
              >
                Tìm kiếm
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-xl px-2.5 text-xs font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa lọc</span>
                </button>
              )}
            </form>
          </div>
        </div>

        {/* Nội dung bảng */}
        {loading ? (
          <div className="divide-y divide-[var(--color-border)]">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="h-9 w-9 animate-pulse rounded-full bg-[var(--color-surface-soft)]" />
                  <div className="space-y-1.5">
                    <div className="h-3.5 w-36 animate-pulse rounded bg-[var(--color-surface-soft)]" />
                    <div className="h-3 w-48 animate-pulse rounded bg-[var(--color-surface-soft)]" />
                  </div>
                </div>
                <div className="hidden md:block h-5 w-20 animate-pulse rounded bg-[var(--color-surface-soft)]" />
                <div className="hidden md:block h-5 w-24 animate-pulse rounded bg-[var(--color-surface-soft)]" />
                <div className="h-6 w-20 animate-pulse rounded-full bg-[var(--color-surface-soft)]" />
              </div>
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[var(--color-surface-soft)] text-[var(--color-muted)]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-[var(--color-ink)]">
              {hasActiveFilters ? 'Không tìm thấy tài khoản phù hợp' : 'Chưa có tài khoản nào'}
            </h3>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {hasActiveFilters
                ? 'Thử thay đổi vai trò, trạng thái hoặc từ khóa tìm kiếm khác.'
                : 'Danh sách tài khoản hệ thống hiện đang trống.'}
            </p>
            {hasActiveFilters && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa bộ lọc</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Bảng desktop: 7 cột tinh gọn, 100% không vỡ dòng badge/nút */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    <th scope="col" className="py-3 pl-5 pr-4">Người dùng</th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Điện thoại</th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Vai trò</th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Cơ sở phụ trách</th>
                    <th scope="col" className="px-4 py-3 whitespace-nowrap">Trạng thái</th>
                    <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">Ngày tạo</th>
                    <th scope="col" className="w-16 py-3 pl-2 pr-5 text-right">
                      <span className="sr-only">Thao tác</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const roleMeta = ROLE_META[u.role] || ROLE_META.CUSTOMER;
                    const created = formatDateParts(u.createdAt);

                    return (
                      <tr
                        key={u.id}
                        className="group transition-colors hover:bg-[var(--color-surface-soft)]/50"
                      >
                        {/* 1. Người dùng: Avatar + Họ tên + Email (mẫu chuẩn Clerk / Stripe) */}
                        <td className="py-3 pl-5 pr-4">
                          <div className="flex items-center gap-3 min-w-[220px] max-w-[320px]">
                            <span
                              className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${roleMeta.avatarClass}`}
                              aria-hidden="true"
                            >
                              {getInitials(u.fullName)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="truncate text-sm font-semibold text-[var(--color-ink)]"
                                  title={u.fullName}
                                >
                                  {u.fullName}
                                </span>
                                {isSelf && (
                                  <span className="shrink-0 rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--color-primary)]">
                                    Bạn
                                  </span>
                                )}
                                <span className="shrink-0 font-mono text-[11px] text-[var(--color-muted)]">
                                  #{u.id}
                                </span>
                              </div>
                              <p
                                className="truncate text-xs text-[var(--color-muted)]"
                                title={u.email}
                              >
                                {u.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* 2. Số điện thoại */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          {u.phone ? (
                            <span className="font-mono text-xs font-medium tabular-nums text-[var(--color-body)]">
                              {u.phone}
                            </span>
                          ) : (
                            <span className="text-xs text-[var(--color-muted)]">—</span>
                          )}
                        </td>

                        {/* 3. Vai trò */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <RoleBadge role={u.role} />
                        </td>

                        {/* 4. Cơ sở phụ trách (chỉ đọc cho MANAGER) */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <ManagerHomestayCell user={u} />
                        </td>

                        {/* 5. Trạng thái */}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <UserStatusBadge status={u.status} />
                        </td>

                        {/* 6. Ngày tạo */}
                        <td className="px-4 py-3 text-right whitespace-nowrap tabular-nums">
                          <div className="text-xs font-medium text-[var(--color-ink)]">{created.date}</div>
                          {created.time && (
                            <div className="text-[11px] text-[var(--color-muted)]">{created.time}</div>
                          )}
                        </td>

                        {/* 7. Thao tác: Kebab menu (⋯) cố định góc phải */}
                        <td className="py-3 pl-2 pr-5 text-right whitespace-nowrap">
                          <RowActionMenu
                            user={u}
                            isSelf={isSelf}
                            isOpen={openMenuKey === `desktop-${u.id}`}
                            onToggle={() =>
                              setOpenMenuKey((prev) =>
                                prev === `desktop-${u.id}` ? null : `desktop-${u.id}`
                              )
                            }
                            onClose={closeActionMenu}
                            onEdit={setEditingUser}
                            onResetPassword={setResetPasswordUser}
                            onToggleStatus={setStatusTargetUser}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Danh sách thẻ gọn trên mobile */}
            <ul className="divide-y divide-[var(--color-border)] md:hidden">
              {users.map((u) => {
                const isSelf = currentUser?.id === u.id;
                const roleMeta = ROLE_META[u.role] || ROLE_META.CUSTOMER;
                const created = formatDateParts(u.createdAt);

                return (
                  <li key={u.id} className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xs font-bold ${roleMeta.avatarClass}`}
                          aria-hidden="true"
                        >
                          {getInitials(u.fullName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-[var(--color-ink)]">
                              {u.fullName}
                            </span>
                            {isSelf && (
                              <span className="rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                                Bạn
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-[var(--color-muted)]">
                              #{u.id}
                            </span>
                          </div>
                          <p className="truncate text-xs text-[var(--color-muted)]">{u.email}</p>
                        </div>
                      </div>

                      <RowActionMenu
                        user={u}
                        isSelf={isSelf}
                        isOpen={openMenuKey === `mobile-${u.id}`}
                        onToggle={() =>
                          setOpenMenuKey((prev) =>
                            prev === `mobile-${u.id}` ? null : `mobile-${u.id}`
                          )
                        }
                        onClose={closeActionMenu}
                        onEdit={setEditingUser}
                        onResetPassword={setResetPasswordUser}
                        onToggleStatus={setStatusTargetUser}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <RoleBadge role={u.role} />
                      <UserStatusBadge status={u.status} />
                      {u.phone && (
                        <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--color-body)]">
                          <Phone className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                          {u.phone}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
                      {u.role === 'MANAGER' ? (
                        <div className="flex items-center gap-1.5">
                          <span>Cơ sở:</span>
                          <ManagerHomestayCell user={u} />
                        </div>
                      ) : (
                        <span />
                      )}
                      <span className="tabular-nums text-[11px]">
                        {created.date} {created.time}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Footer bảng: tóm tắt số lượng & phân trang */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/30 px-5 py-3 text-xs text-[var(--color-muted)]">
              <span>
                Hiển thị <strong className="text-[var(--color-ink)]">{users.length}</strong> trên tổng{' '}
                <strong className="text-[var(--color-ink)]">{NUM_FORMAT.format(meta.totalElements)}</strong> tài khoản
              </span>

              {meta.totalPages > 1 && (
                <div className="flex items-center gap-2">
                  <span className="mr-1 tabular-nums">
                    Trang <strong className="text-[var(--color-ink)]">{meta.page + 1}</strong> / {meta.totalPages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    disabled={meta.first || page <= 0}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Trước</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => p + 1)}
                    disabled={meta.last || page + 1 >= meta.totalPages}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-40 cursor-pointer"
                  >
                    <span>Sau</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {createModalOpen && (
        <AdminCreateUserModal
          onClose={() => setCreateModalOpen(false)}
          onCreated={handleUserCreated}
        />
      )}

      {editingUser && (
        <AdminEditUserModal
          key={editingUser.id}
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onUpdated={handleUserUpdated}
        />
      )}

      {statusTargetUser && (
        <AdminUserStatusModal
          key={`${statusTargetUser.id}-${statusTargetUser.status}`}
          user={statusTargetUser}
          onClose={() => setStatusTargetUser(null)}
          onUpdated={handleUserStatusUpdated}
        />
      )}

      {resetPasswordUser && (
        <AdminResetPasswordModal
          key={resetPasswordUser.id}
          user={resetPasswordUser}
          onClose={() => setResetPasswordUser(null)}
          onReset={handleUserPasswordReset}
        />
      )}
    </div>
  );
}

export default AdminUsersPage;
