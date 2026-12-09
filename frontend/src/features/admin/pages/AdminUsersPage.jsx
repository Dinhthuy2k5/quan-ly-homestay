import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Lock,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Unlock,
  UserCheck,
  Users,
} from 'lucide-react';
import { getAdminUsersApi } from '../api';
import AdminCreateUserModal from '../components/AdminCreateUserModal';
import AdminEditUserModal from '../components/AdminEditUserModal';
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
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
  },
  DIRECTOR: {
    label: 'Giám đốc',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  MANAGER: {
    label: 'Quản lý cơ sở',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  CUSTOMER: {
    label: 'Khách hàng',
    badgeClass: 'border-[var(--color-border)] bg-[var(--color-surface-soft)] text-[var(--color-body)]',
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

function formatDateTime(value) {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function RoleBadge({ role }) {
  const meta = ROLE_META[role] || {
    label: role || 'Không xác định',
    badgeClass: 'border-[var(--color-border)] bg-[var(--color-surface-soft)] text-[var(--color-body)]',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

function UserStatusBadge({ status }) {
  const isLocked = status === 'LOCKED';
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-5 ${
        isLocked
          ? 'border-rose-200 bg-rose-50 text-rose-800'
          : 'border-emerald-200 bg-emerald-50 text-emerald-800'
      }`}
    >
      {isLocked ? (
        <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
      ) : (
        <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
      )}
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
      <span className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-muted)]">
        Chưa phân công
      </span>
    );
  }
  const isInactive = user.homestayStatus === 'INACTIVE';
  return (
    <div className="inline-flex max-w-[240px] items-center gap-1.5 rounded-lg border border-sky-200/80 bg-sky-50/70 px-2.5 py-1 text-xs text-sky-950">
      <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
      <span className="truncate font-semibold" title={user.homestayName || `Cơ sở #${user.homestayId}`}>
        {user.homestayName || `Cơ sở #${user.homestayId}`}
      </span>
      {isInactive && (
        <span className="shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
          Tạm ngừng
        </span>
      )}
    </div>
  );
}

/**
 * Trang quản lý danh sách toàn bộ tài khoản toàn hệ thống dành cho Admin (/admin/users).
 * Kết nối API-ADM-01: GET /api/v1/admin/users.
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

  // Thông báo & hộp thoại
  const [successMessage, setSuccessMessage] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [statusTargetUser, setStatusTargetUser] = useState(null);

  // Tự ẩn thông báo thành công sau 4.5 giây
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

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Header ── */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Quản lý tài khoản
            </h1>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              Tra cứu toàn bộ tài khoản người dùng (Khách hàng, Quản lý cơ sở, Giám đốc, Quản trị viên) và trạng thái phân công cơ sở.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo tài khoản nội bộ</span>
          </button>
        </div>
      </header>

      {successMessage && (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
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

      {/* ── Thẻ tổng quan nhanh ── */}
      <section aria-label="Tổng quan tài khoản toàn hệ thống" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className={`${CARD_CLASS} p-5`}>
          <p className="text-xs font-semibold text-[var(--color-muted)]">Tổng số tài khoản</p>
          {summary.loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
              {NUM_FORMAT.format(totalAccounts)}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">Toàn bộ tài khoản trên hệ thống</p>
        </article>

        <article className={`${CARD_CLASS} p-5`}>
          <p className="text-xs font-semibold text-[var(--color-muted)]">Đang hoạt động</p>
          {summary.loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-emerald-700">
              {NUM_FORMAT.format(summary.active)}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">Tài khoản được phép đăng nhập</p>
        </article>

        <article className={`${CARD_CLASS} p-5`}>
          <p className="text-xs font-semibold text-[var(--color-muted)]">Đang bị khóa</p>
          {summary.loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-rose-700">
              {NUM_FORMAT.format(summary.locked)}
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">Bị tạm đình chỉ truy cập</p>
        </article>

        <article className={`${CARD_CLASS} p-5`}>
          <p className="text-xs font-semibold text-[var(--color-muted)]">Nội bộ / Khách hàng</p>
          {summary.loading ? (
            <div className="mt-2 h-8 w-24 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
          ) : (
            <p className="mt-1.5 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
              {NUM_FORMAT.format(totalInternal)}
              <span className="mx-1.5 text-lg font-semibold text-[var(--color-muted)]">/</span>
              <span className="text-2xl font-bold text-[var(--color-body)]">
                {NUM_FORMAT.format(summary.customers)}
              </span>
            </p>
          )}
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Trong đó có {NUM_FORMAT.format(summary.managers)} tài khoản Quản lý cơ sở
          </p>
        </article>
      </section>

      {/* ── Thanh bộ lọc & tìm kiếm ── */}
      <section className={`${CARD_CLASS} p-4 sm:p-5`} aria-label="Bộ lọc danh sách tài khoản">
        <div className="flex flex-col gap-3.5 xl:flex-row xl:items-center xl:justify-between">
          {/* Tab lọc theo vai trò */}
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Lọc theo vai trò">
            {ROLE_TABS.map((tab) => {
              const active = roleFilter === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  onClick={() => handleSelectRoleTab(tab.value)}
                  disabled={loading}
                  aria-pressed={active}
                  className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                    active
                      ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                      : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Lọc trạng thái & tìm kiếm */}
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="admin-users-status-filter">
              Lọc theo trạng thái tài khoản
            </label>
            <select
              id="admin-users-status-filter"
              value={statusFilter}
              onChange={handleChangeStatus}
              disabled={loading}
              className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] cursor-pointer"
            >
              <option value="">Tất cả trạng thái</option>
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
                placeholder="Họ tên, email, SĐT..."
                className="min-h-9 w-full sm:w-60 rounded-xl border border-[var(--color-border)] bg-white pl-8 pr-3 text-xs font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)]"
              />
            </label>

            <button
              type="submit"
              disabled={loading}
              className="min-h-9 rounded-xl bg-[var(--color-ink)] px-4 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50 cursor-pointer"
            >
              Tìm kiếm
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xóa lọc</span>
              </button>
            )}
          </form>
        </div>
      </section>

      {/* ── Bảng danh sách tài khoản ── */}
      <section className={`${CARD_CLASS} overflow-hidden`} aria-labelledby="admin-users-list-heading">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-5 py-4">
          <div>
            <h2 id="admin-users-list-heading" className="text-base font-bold text-[var(--color-ink)]">
              Danh sách tài khoản
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              {loading
                ? 'Đang tải danh sách tài khoản...'
                : `Hiển thị ${users.length} trên tổng ${NUM_FORMAT.format(meta.totalElements)} tài khoản phù hợp.`}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface-soft)] px-3 py-1 text-[11px] font-medium text-[var(--color-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
            <span>Cơ sở của Quản lý hiển thị ở chế độ chỉ đọc</span>
          </div>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Users className="mx-auto h-10 w-10 text-[var(--color-muted)] opacity-50" aria-hidden="true" />
            <h3 className="mt-3 text-base font-bold text-[var(--color-ink)]">
              {hasActiveFilters ? 'Không tìm thấy tài khoản phù hợp' : 'Chưa có tài khoản nào'}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              {hasActiveFilters
                ? 'Hãy thử thay đổi vai trò, trạng thái hoặc từ khóa tìm kiếm.'
                : 'Danh sách tài khoản hệ thống hiện đang trống.'}
            </p>
            {hasActiveFilters && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xóa bộ lọc</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Bảng desktop */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    <th scope="col" className="px-5 py-3">Tài khoản</th>
                    <th scope="col" className="px-4 py-3">Liên hệ</th>
                    <th scope="col" className="px-4 py-3">Vai trò</th>
                    <th scope="col" className="px-4 py-3">Cơ sở phụ trách</th>
                    <th scope="col" className="px-4 py-3">Trạng thái</th>
                    <th scope="col" className="px-4 py-3">Ngày tạo</th>
                    <th scope="col" className="px-5 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-sm">
                  {users.map((u) => {
                    const isSelf = currentUser?.id === u.id;
                    const isActive = u.status === 'ACTIVE';
                    return (
                    <tr
                      key={u.id}
                      className="transition-colors hover:bg-[var(--color-surface-soft)]/50"
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-surface-soft)] text-xs font-bold text-[var(--color-ink)]"
                            aria-hidden="true"
                          >
                            {getInitials(u.fullName)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate font-semibold text-[var(--color-ink)]">
                                {u.fullName}
                              </span>
                              {isSelf && (
                                <span className="rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                                  Bạn
                                </span>
                              )}
                              <span className="rounded bg-[var(--color-surface-soft)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--color-muted)]">
                                #{u.id}
                              </span>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="space-y-0.5 text-xs">
                          <div className="flex items-center gap-1.5 text-[var(--color-ink)]">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                            <span className="truncate max-w-[230px]" title={u.email}>
                              {u.email}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 text-[var(--color-muted)]">
                            <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="font-mono">{u.phone || 'Chưa cập nhật'}</span>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <RoleBadge role={u.role} />
                      </td>

                      <td className="px-4 py-3.5">
                        <ManagerHomestayCell user={u} />
                      </td>

                      <td className="px-4 py-3.5">
                        <UserStatusBadge status={u.status} />
                      </td>

                      <td className="px-4 py-3.5 text-xs text-[var(--color-muted)] tabular-nums whitespace-nowrap">
                        {formatDateTime(u.createdAt)}
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingUser(u)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sửa</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setStatusTargetUser(u)}
                            disabled={isSelf && isActive}
                            title={
                              isSelf && isActive
                                ? 'Không thể tự khóa tài khoản đang đăng nhập'
                                : isActive
                                  ? 'Khóa tài khoản'
                                  : 'Mở khóa tài khoản'
                            }
                            className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                              isActive
                                ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {isActive ? (
                              <>
                                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Khóa</span>
                              </>
                            ) : (
                              <>
                                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Mở khóa</span>
                              </>
                            )}
                          </button>
                        </div>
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
                const isActive = u.status === 'ACTIVE';
                return (
                <li key={u.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--color-surface-soft)] text-xs font-bold text-[var(--color-ink)]"
                        aria-hidden="true"
                      >
                        {getInitials(u.fullName)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[var(--color-ink)]">
                            {u.fullName}
                          </span>
                          {isSelf && (
                            <span className="rounded bg-[var(--color-primary-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-primary)]">
                              Bạn
                            </span>
                          )}
                          <span className="font-mono text-[10px] font-bold text-[var(--color-muted)]">
                            #{u.id}
                          </span>
                        </div>
                        <p className="truncate text-xs text-[var(--color-muted)]">{u.email}</p>
                      </div>
                    </div>
                    <UserStatusBadge status={u.status} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <RoleBadge role={u.role} />
                    {u.phone && (
                      <span className="inline-flex items-center gap-1 font-mono text-[var(--color-body)]">
                        <Phone className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
                        {u.phone}
                      </span>
                    )}
                  </div>

                  {u.role === 'MANAGER' && (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-[var(--color-muted)]">Cơ sở:</span>
                      <ManagerHomestayCell user={u} />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                      Tạo lúc: {formatDateTime(u.createdAt)}
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingUser(u)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStatusTargetUser(u)}
                        disabled={isSelf && isActive}
                        className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${
                          isActive
                            ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Khóa</span>
                          </>
                        ) : (
                          <>
                            <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Mở khóa</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </li>
                );
              })}
            </ul>
          </>
        )}

        {/* Phân trang */}
        {!loading && meta.totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] px-5 py-3.5 text-xs text-[var(--color-muted)]">
            <span>
              Trang <strong className="text-[var(--color-ink)]">{meta.page + 1}</strong> / {meta.totalPages} · Tổng{' '}
              {NUM_FORMAT.format(meta.totalElements)} tài khoản
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={meta.first || page <= 0}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-3 font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Trước</span>
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={meta.last || page + 1 >= meta.totalPages}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-3 font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-40 cursor-pointer"
              >
                <span>Sau</span>
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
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
    </div>
  );
}

export default AdminUsersPage;
