import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpDown,
  CalendarCheck,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Edit3,
  Eye,
  LogIn,
  LogOut,
  MoreHorizontal,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getManagerBookingsApi } from '../api';
import StatusBadge from '../../../components/ui/StatusBadge';
import { formatDate, formatDateTime, formatVnd, nightsBetween } from '../../../lib/format';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../../../lib/constants';

const PAGE_SIZE = 15;
const DEFAULT_SORT = 'createdAt,desc';

const PRIMARY_STATUS_TABS = [
  { key: '', label: 'Tất cả' },
  { key: 'PENDING_APPROVAL', label: 'Chờ duyệt' },
  { key: 'PENDING_DEPOSIT', label: 'Chờ cọc' },
  { key: 'CONFIRMED', label: 'Đã xác nhận' },
  { key: 'CHECKED_IN', label: 'Đang lưu trú' },
];

const CLOSED_STATUS_OPTIONS = [
  { key: 'CHECKED_OUT', label: 'Đã trả phòng' },
  { key: 'CANCELLED', label: 'Đã hủy' },
  { key: 'EXPIRED', label: 'Hết hạn' },
];

const CLOSED_STATUS_KEYS = new Set(CLOSED_STATUS_OPTIONS.map((item) => item.key));

const SORT_OPTIONS = [
  { value: 'createdAt,desc', label: 'Mới tạo nhất' },
  { value: 'checkInDate,asc', label: 'Check-in gần nhất' },
  { value: 'checkOutDate,asc', label: 'Check-out gần nhất' },
  { value: 'roomTotalPrice,desc', label: 'Giá trị cao nhất' },
];

const VALID_SORT_VALUES = new Set(SORT_OPTIONS.map((opt) => opt.value));

function getSortLabel(sortValue) {
  return SORT_OPTIONS.find((opt) => opt.value === sortValue)?.label || 'Mới tạo nhất';
}

function getLocalDateTimeParts(timestampMs) {
  const dt = new Date(timestampMs);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;
  return { todayStr, currentDateTimeStr: `${todayStr}T${hh}:${mm}` };
}

function deriveBookingFlags(booking, nowMs) {
  const { todayStr, currentDateTimeStr } = getLocalDateTimeParts(nowMs);
  const checkInStartStr = booking.checkInDate ? `${booking.checkInDate}T${CHECK_IN_TIME}` : null;
  const stayEndStr = booking.checkOutDate ? `${booking.checkOutDate}T${CHECK_OUT_DEADLINE}` : null;

  const canCheckIn = Boolean(
    booking.status === 'CONFIRMED' &&
      checkInStartStr &&
      booking.checkOutDate &&
      currentDateTimeStr >= checkInStartStr &&
      todayStr < booking.checkOutDate
  );

  const isLateCheckOut = Boolean(
    booking.status === 'CHECKED_IN' &&
      stayEndStr &&
      currentDateTimeStr > stayEndStr
  );

  const canCheckOut = Boolean(
    booking.status === 'CHECKED_IN' &&
      (!checkInStartStr || currentDateTimeStr >= checkInStartStr)
  );

  let daysUntilCheckIn = -Infinity;
  if (booking.checkInDate) {
    const [sy, sm, sd] = todayStr.split('-').map(Number);
    const [ey, em, ed] = booking.checkInDate.split('-').map(Number);
    daysUntilCheckIn = Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
  }

  const canAdjust = Boolean(
    booking.source === 'MANAGER' &&
      (booking.status === 'PENDING_APPROVAL' ||
        (booking.status === 'PENDING_DEPOSIT' &&
          (!booking.holdExpiresAt || new Date(booking.holdExpiresAt).getTime() > nowMs)) ||
        (booking.status === 'CONFIRMED' && daysUntilCheckIn >= 3))
  );

  const canExtend = booking.status === 'CHECKED_IN';

  return { canCheckIn, isLateCheckOut, canCheckOut, canAdjust, canExtend };
}

function TableSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]">
      <div className="hidden lg:block divide-y divide-[var(--color-border)]">
        <div className="h-11 bg-[var(--color-surface-soft)]/70" />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="grid grid-cols-12 gap-4 px-5 py-4 animate-pulse">
            <div className="col-span-2 space-y-2">
              <div className="h-4 w-28 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-3 w-20 rounded bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-2 space-y-2">
              <div className="h-4 w-32 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-3 w-24 rounded bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-2 space-y-2">
              <div className="h-4 w-36 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-3 w-16 rounded bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-2">
              <div className="h-6 w-24 rounded-lg bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-1 space-y-2">
              <div className="h-4 w-20 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-3 w-16 rounded bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-1">
              <div className="h-6 w-20 rounded-full bg-[var(--color-surface-soft)]" />
            </div>
            <div className="col-span-2 flex justify-end gap-2">
              <div className="h-8 w-24 rounded-xl bg-[var(--color-surface-soft)]" />
              <div className="h-8 w-8 rounded-xl bg-[var(--color-surface-soft)]" />
            </div>
          </div>
        ))}
      </div>
      <div className="divide-y divide-[var(--color-border)] lg:hidden">
        {[0, 1, 2].map((i) => (
          <div key={i} className="p-4 space-y-3 animate-pulse">
            <div className="flex justify-between">
              <div className="h-4 w-32 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-5 w-20 rounded-full bg-[var(--color-surface-soft)]" />
            </div>
            <div className="h-4 w-48 rounded bg-[var(--color-surface-soft)]" />
            <div className="flex justify-between pt-1">
              <div className="h-4 w-24 rounded bg-[var(--color-surface-soft)]" />
              <div className="h-8 w-24 rounded-xl bg-[var(--color-surface-soft)]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Nút thao tác chính duy nhất trên mỗi hàng theo trạng thái nghiệp vụ của đơn.
 */
function PrimaryRowAction({ booking, homestay, flags }) {
  const { canCheckIn, canCheckOut, isLateCheckOut } = flags;
  const bookingStatePayload = {
    booking: {
      ...booking,
      homestayId: booking.homestayId || homestay?.id,
      homestayName: booking.homestayName || homestay?.name,
    },
  };

  if (booking.status === 'PENDING_APPROVAL') {
    return (
      <Link
        to={`/manager/bookings/${booking.id}`}
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[var(--color-primary-hover)] whitespace-nowrap"
        title="Kiểm tra chứng từ và duyệt/từ chối đặt cọc"
      >
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
        <span>Đối chiếu cọc</span>
      </Link>
    );
  }

  if (canCheckIn) {
    return (
      <Link
        to={`/manager/bookings/${booking.id}`}
        state={{ openCheckIn: true }}
        onClick={(e) => e.stopPropagation()}
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-emerald-700 whitespace-nowrap"
        title="Tiến hành nhận phòng cho khách"
      >
        <LogIn className="h-3.5 w-3.5 shrink-0" />
        <span>Nhận phòng</span>
      </Link>
    );
  }

  if (canCheckOut) {
    return (
      <Link
        to={`/manager/bookings/${booking.id}/check-out`}
        state={bookingStatePayload}
        onClick={(e) => e.stopPropagation()}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition-colors whitespace-nowrap ${
          isLateCheckOut ? 'bg-amber-600 hover:bg-amber-700' : 'bg-indigo-600 hover:bg-indigo-700'
        }`}
        title={
          isLateCheckOut
            ? 'Khách trả phòng muộn — tiến hành trả phòng và quyết toán'
            : 'Tiến hành trả phòng và quyết toán'
        }
      >
        <LogOut className="h-3.5 w-3.5 shrink-0" />
        <span>{isLateCheckOut ? 'Trả phòng (muộn)' : 'Trả phòng'}</span>
      </Link>
    );
  }

  return (
    <Link
      to={`/manager/bookings/${booking.id}`}
      onClick={(e) => e.stopPropagation()}
      className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-body)] transition-colors hover:border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] whitespace-nowrap"
    >
      <span>Chi tiết</span>
      <ChevronRight className="h-3.5 w-3.5 shrink-0" />
    </Link>
  );
}

/**
 * Menu dấu ba chấm cho các thao tác phụ (chi tiết, điều chỉnh, gia hạn lưu trú, sao chép mã).
 */
function RowOverflowMenu({ booking, homestay, flags, isOpen, openUpwards = false, onToggle, onClose, copiedCode, onCopyCode }) {
  const menuRef = useRef(null);
  const { canAdjust, canExtend } = flags;
  const isCopied = copiedCode === booking.code;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        onClose();
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const bookingStatePayload = {
    booking: {
      ...booking,
      homestayId: booking.homestayId || homestay?.id,
      homestayName: booking.homestayName || homestay?.name,
    },
  };

  return (
    <div ref={menuRef} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label={`Thao tác khác cho đơn ${booking.code}`}
        className={`grid h-8 w-8 place-items-center rounded-xl border transition-colors cursor-pointer ${
          isOpen
            ? 'border-[var(--color-border-strong)] bg-[var(--color-surface-soft)] text-[var(--color-ink)]'
            : 'border-transparent text-[var(--color-muted)] hover:border-[var(--color-border)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
        }`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>

      {isOpen && (
        <div
          role="menu"
          className={`absolute right-0 z-30 w-48 overflow-hidden rounded-xl border border-[var(--color-border)] bg-white py-1 shadow-lg ${
            openUpwards ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          <Link
            role="menuitem"
            to={`/manager/bookings/${booking.id}`}
            onClick={onClose}
            className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)]"
          >
            <Eye className="h-3.5 w-3.5 text-[var(--color-muted)]" />
            <span>Xem chi tiết đơn</span>
          </Link>

          {canExtend && (
            <Link
              role="menuitem"
              to={`/manager/bookings/${booking.id}`}
              state={{ openExtendStay: true }}
              onClick={onClose}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
            >
              <CalendarPlus className="h-3.5 w-3.5 text-indigo-600" />
              <span>Gia hạn lưu trú</span>
            </Link>
          )}

          {canAdjust && (
            <Link
              role="menuitem"
              to={`/manager/bookings/${booking.id}/adjust`}
              state={bookingStatePayload}
              onClick={onClose}
              className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)]"
            >
              <Edit3 className="h-3.5 w-3.5 text-[var(--color-muted)]" />
              <span>Điều chỉnh đơn</span>
            </Link>
          )}

          <button
            role="menuitem"
            type="button"
            onClick={() => {
              onCopyCode(booking.code);
              onClose();
            }}
            className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
          >
            {isCopied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                <span className="text-emerald-700">Đã sao chép mã</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                <span>Sao chép mã đơn</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

export default function ManagerBookingsPage() {
  const { homestay } = useOutletContext() || {};
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const currentStatus = searchParams.get('status') || '';
  const currentPage = Math.max(0, Number(searchParams.get('page') || 0));
  const currentKeyword = searchParams.get('keyword') || '';
  const currentFromDate = searchParams.get('fromDate') || '';
  const currentToDate = searchParams.get('toDate') || '';
  const rawSort = searchParams.get('sort') || DEFAULT_SORT;
  const currentSort = VALID_SORT_VALUES.has(rawSort) ? rawSort : DEFAULT_SORT;

  const [nowMs, setNowMs] = useState(() => Date.now());

  // Local filter inputs — đồng bộ khi người dùng nhập, submit vào URL params
  const [keywordInput, setKeywordInput] = useState(currentKeyword);
  const [fromDateInput, setFromDateInput] = useState(currentFromDate);
  const [toDateInput, setToDateInput] = useState(currentToDate);
  const [showDateFilter, setShowDateFilter] = useState(() => Boolean(currentFromDate || currentToDate));
  const [openMenuBookingId, setOpenMenuBookingId] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState(null);
  const [createdBookingToast, setCreatedBookingToast] = useState(
    () => location.state?.createdBooking || null
  );

  // Dữ liệu gắn với queryKey để suy ra trạng thái loading mà không cần gọi setState đồng bộ trong useEffect
  const queryKey = `${currentStatus}|${currentPage}|${currentKeyword}|${currentFromDate}|${currentToDate}|${currentSort}|${reloadKey}`;
  const [fetchState, setFetchState] = useState({
    key: null,
    items: [],
    meta: { page: 0, size: PAGE_SIZE, totalElements: 0, totalPages: 0 },
    error: '',
  });

  const loading = fetchState.key !== queryKey;
  const items = fetchState.items;
  const meta = fetchState.meta;
  const error = loading ? '' : fetchState.error;

  // Xóa location.state sau khi đã đọc toast tạo booking thành công
  useEffect(() => {
    if (location.state?.createdBooking) {
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  // Đồng bộ input nếu URL thay đổi từ bên ngoài (Back/Forward hoặc click link từ Dashboard)
  const prevUrlFilterRef = useRef({ currentKeyword, currentFromDate, currentToDate });
  useEffect(() => {
    const prev = prevUrlFilterRef.current;
    if (
      prev.currentKeyword !== currentKeyword ||
      prev.currentFromDate !== currentFromDate ||
      prev.currentToDate !== currentToDate
    ) {
      prevUrlFilterRef.current = { currentKeyword, currentFromDate, currentToDate };
      Promise.resolve().then(() => {
        setKeywordInput(currentKeyword);
        setFromDateInput(currentFromDate);
        setToDateInput(currentToDate);
        if (currentFromDate || currentToDate) {
          setShowDateFilter(true);
        }
      });
    }
  }, [currentKeyword, currentFromDate, currentToDate]);

  // Tải danh sách booking
  useEffect(() => {
    const controller = new AbortController();

    getManagerBookingsApi({
      status: currentStatus || undefined,
      fromDate: currentFromDate || undefined,
      toDate: currentToDate || undefined,
      keyword: currentKeyword || undefined,
      page: currentPage,
      size: PAGE_SIZE,
      sort: currentSort,
      signal: controller.signal,
    })
      .then((res) => {
        if (controller.signal.aborted) return;
        setNowMs(Date.now());
        setFetchState({
          key: queryKey,
          items: res.items || [],
          meta: res.meta || { page: currentPage, size: PAGE_SIZE, totalElements: 0, totalPages: 0 },
          error: '',
        });
      })
      .catch((err) => {
        if (controller.signal.aborted || err.code === 'ERR_CANCELED' || err.name === 'CanceledError') return;
        const code = err.response?.data?.error?.code;
        let msg = err.response?.data?.error?.message || 'Không thể tải danh sách đơn đặt phòng.';
        if (code === 'HOMESTAY_NOT_ASSIGNED') {
          msg = 'Tài khoản chưa được phân công cơ sở homestay nào.';
        } else if (code === 'INVALID_DATE_RANGE') {
          msg = 'Khoảng ngày không hợp lệ: Ngày nhận phòng bắt đầu phải trước hoặc bằng ngày kết thúc.';
        }
        setFetchState({
          key: queryKey,
          items: [],
          meta: { page: 0, size: PAGE_SIZE, totalElements: 0, totalPages: 0 },
          error: msg,
        });
      });

    return () => controller.abort();
  }, [queryKey, currentStatus, currentPage, currentKeyword, currentFromDate, currentToDate, currentSort]);

  const updateParams = (updates, { resetPage = true } = {}) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value !== undefined && value !== null && String(value) !== '') {
        next.set(key, String(value));
      } else {
        next.delete(key);
      }
    });
    if (resetPage) {
      next.delete('page');
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next);
    } else {
      setReloadKey((k) => k + 1);
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateParams({
      keyword: keywordInput.trim(),
      fromDate: fromDateInput,
      toDate: toDateInput,
    });
  };

  const handleResetFilters = ({ keepStatus = true } = {}) => {
    setKeywordInput('');
    setFromDateInput('');
    setToDateInput('');
    const next = new URLSearchParams();
    if (keepStatus && currentStatus) {
      next.set('status', currentStatus);
    }
    if (next.toString() !== searchParams.toString()) {
      setSearchParams(next);
    }
  };

  const handleCopyCode = (code) => {
    if (!navigator?.clipboard) return;
    navigator.clipboard.writeText(code).then(() => {
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2000);
    });
  };

  const isClosedStatusSelected = CLOSED_STATUS_KEYS.has(currentStatus);
  const hasDateFilters = Boolean(currentFromDate || currentToDate);
  const hasActiveFilters = Boolean(
    currentKeyword || currentFromDate || currentToDate || currentSort !== DEFAULT_SORT
  );

  return (
    <div className="space-y-5">
      {/* Header bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold text-[var(--color-ink)] sm:text-2xl">
            <CalendarCheck className="h-6 w-6 text-[var(--color-primary)]" />
            <span>Đơn đặt phòng {homestay?.name ? `— ${homestay.name}` : ''}</span>
          </h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Theo dõi, tra cứu và thao tác nhanh theo từng trạng thái đơn đặt phòng tại cơ sở.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <Link
            to="/manager/bookings/create"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-primary-hover)]"
          >
            <UserPlus className="h-4 w-4" />
            <span>Đặt phòng hộ khách</span>
          </Link>

          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-sm font-medium text-[var(--color-body)] shadow-xs transition-colors hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50 cursor-pointer"
            title="Tải lại dữ liệu"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[var(--color-primary)]' : ''}`} />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Success notification banner (after creating booking for guest) */}
      {createdBookingToast && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 shadow-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-semibold">
              <Check className="h-4 w-4 text-emerald-600" />
              <span>Tạo đơn đặt phòng thành công!</span>
            </div>
            <p className="text-xs text-emerald-800">
              Mã đơn: <strong className="font-mono font-bold text-emerald-950">{createdBookingToast.code}</strong> · Tiền phòng:{' '}
              <strong>{formatVnd(createdBookingToast.roomTotalPrice)}</strong> · Tiền cọc yêu cầu:{' '}
              <strong>{formatVnd(createdBookingToast.depositAmount)}</strong>
            </p>
            {createdBookingToast.holdExpiresAt && (
              <p className="text-xs text-emerald-700">
                Hạn thanh toán cọc giữ phòng: <span className="font-medium">{formatDateTime(createdBookingToast.holdExpiresAt)}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCreatedBookingToast(null)}
            className="rounded-lg p-1 text-emerald-700 transition-colors hover:bg-emerald-100 cursor-pointer"
            title="Đóng thông báo"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Status tabs (5 primary 1-click tabs + compact Closed statuses select) */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--color-border)] pb-1 no-scrollbar">
        {PRIMARY_STATUS_TABS.map((tab) => {
          const isActive = currentStatus === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => updateParams({ status: tab.key })}
              className={`shrink-0 border-b-2 px-3.5 py-2.5 text-sm transition-colors cursor-pointer ${
                isActive
                  ? 'border-[var(--color-primary)] font-semibold text-[var(--color-primary)]'
                  : 'border-transparent font-medium text-[var(--color-muted)] hover:border-[var(--color-border)] hover:text-[var(--color-ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}

        {/* Compact dropdown for ended statuses: CHECKED_OUT / CANCELLED / EXPIRED */}
        <div className="ml-1 shrink-0 pb-1">
          <select
            aria-label="Lọc trạng thái đơn đã kết thúc"
            value={isClosedStatusSelected ? currentStatus : ''}
            onChange={(e) => updateParams({ status: e.target.value })}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold outline-none transition-colors cursor-pointer ${
              isClosedStatusSelected
                ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-ink)]'
            }`}
          >
            <option value="">Đã kết thúc…</option>
            {CLOSED_STATUS_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Compact search + sort + expandable check-in date filter */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-1)] space-y-3"
      >
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          {/* Keyword input */}
          <div className="relative flex min-w-0 flex-1 items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 px-3 transition-colors focus-within:border-[var(--color-ink)] focus-within:bg-white">
            <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
            <input
              id="search-keyword"
              type="text"
              placeholder="Tìm mã đơn (#HS-...), số điện thoại hoặc tên khách..."
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              className="h-10 min-w-0 w-full bg-transparent px-2.5 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none"
            />
            {keywordInput && (
              <button
                type="button"
                onClick={() => {
                  setKeywordInput('');
                  if (currentKeyword) {
                    updateParams({ keyword: '' });
                  }
                }}
                className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle date range filter */}
            <button
              type="button"
              onClick={() => setShowDateFilter((prev) => !prev)}
              aria-expanded={showDateFilter}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors cursor-pointer ${
                showDateFilter || hasDateFilters
                  ? 'border-[var(--color-ink)] bg-[var(--color-surface-soft)] text-[var(--color-ink)]'
                  : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Ngày nhận phòng</span>
              {hasDateFilters && (
                <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--color-primary)] px-1 text-[10px] font-bold text-white">
                  {(currentFromDate ? 1 : 0) + (currentToDate ? 1 : 0)}
                </span>
              )}
            </button>

            {/* Sort dropdown */}
            <div className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs text-[var(--color-body)]">
              <ArrowUpDown aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" />
              <select
                aria-label="Sắp xếp danh sách đơn đặt phòng"
                value={currentSort}
                onChange={(e) =>
                  updateParams({ sort: e.target.value === DEFAULT_SORT ? '' : e.target.value })
                }
                className="bg-transparent pr-1 text-xs font-semibold text-[var(--color-ink)] outline-none cursor-pointer"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Submit search button */}
            <button
              type="submit"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Tìm kiếm</span>
            </button>
          </div>
        </div>

        {/* Expandable check-in date range filter with explicit semantic wording */}
        {showDateFilter && (
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="filter-from-date"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink)]"
                >
                  Ngày nhận phòng (check-in) từ
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 focus-within:border-[var(--color-ink)]">
                  <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                  <input
                    id="filter-from-date"
                    type="date"
                    value={fromDateInput}
                    onChange={(e) => setFromDateInput(e.target.value)}
                    className="w-full bg-transparent text-sm text-[var(--color-ink)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex-1">
                <label
                  htmlFor="filter-to-date"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink)]"
                >
                  Đến hết ngày nhận phòng
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 focus-within:border-[var(--color-ink)]">
                  <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                  <input
                    id="filter-to-date"
                    type="date"
                    value={toDateInput}
                    onChange={(e) => setToDateInput(e.target.value)}
                    className="w-full bg-transparent text-sm text-[var(--color-ink)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="h-10 rounded-xl bg-[var(--color-ink)] px-4 text-xs font-semibold text-white transition-colors hover:bg-black cursor-pointer"
                >
                  Áp dụng ngày
                </button>
                {(fromDateInput || toDateInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDateInput('');
                      setToDateInput('');
                      updateParams({ fromDate: '', toDate: '' });
                    }}
                    className="h-10 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                  >
                    Xóa ngày
                  </button>
                )}
              </div>
            </div>
            <p className="mt-2 text-[11px] text-[var(--color-muted)]">
              Bộ lọc ngày áp dụng theo <strong>ngày nhận phòng (check-in)</strong> của đơn đặt phòng.
            </p>
          </div>
        )}

        {/* Active filter chips (each removable individually) */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[var(--color-muted)]">Đang lọc:</span>

              {currentKeyword && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 font-medium text-[var(--color-ink)]">
                  <span>Từ khóa: &quot;{currentKeyword}&quot;</span>
                  <button
                    type="button"
                    onClick={() => {
                      setKeywordInput('');
                      updateParams({ keyword: '' });
                    }}
                    aria-label="Xóa lọc từ khóa"
                    className="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {currentFromDate && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 font-medium text-[var(--color-ink)]">
                  <span>Check-in từ: {formatDate(currentFromDate)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFromDateInput('');
                      updateParams({ fromDate: '' });
                    }}
                    aria-label="Xóa lọc ngày bắt đầu"
                    className="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {currentToDate && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 font-medium text-[var(--color-ink)]">
                  <span>Check-in đến: {formatDate(currentToDate)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setToDateInput('');
                      updateParams({ toDate: '' });
                    }}
                    aria-label="Xóa lọc ngày kết thúc"
                    className="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}

              {currentSort !== DEFAULT_SORT && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-0.5 font-medium text-[var(--color-ink)]">
                  <span>Sắp xếp: {getSortLabel(currentSort)}</span>
                  <button
                    type="button"
                    onClick={() => updateParams({ sort: '' })}
                    aria-label="Đặt lại thứ tự sắp xếp"
                    className="rounded-full p-0.5 text-[var(--color-muted)] hover:bg-white hover:text-[var(--color-ink)] cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleResetFilters({ keepStatus: true })}
              className="inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              <span>Xóa bộ lọc</span>
            </button>
          </div>
        )}
      </form>

      {/* Error state */}
      {error && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div className="flex-1">
            <p className="font-semibold">Lỗi tải dữ liệu</p>
            <p className="mt-0.5 text-rose-800">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="rounded-lg bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-200 cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Summary bar */}
      <div className="flex items-center justify-between px-1 text-xs text-[var(--color-muted)]">
        <div>
          Hiển thị <span className="font-semibold text-[var(--color-ink)]">{items.length}</span> /{' '}
          <span className="font-semibold text-[var(--color-ink)]">{meta.totalElements}</span> đơn đặt phòng
        </div>
        {meta.totalPages > 1 && (
          <div>
            Trang <span className="font-semibold text-[var(--color-ink)]">{meta.page + 1}</span> / {meta.totalPages}
          </div>
        )}
      </div>

      {/* Main content: Desktop compact table + Mobile compact cards */}
      {loading ? (
        <TableSkeleton />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-white p-12 text-center">
          <CalendarCheck className="mx-auto h-12 w-12 text-[var(--color-muted)] opacity-60" />
          <h3 className="mt-4 text-base font-semibold text-[var(--color-ink)]">
            {hasActiveFilters || currentStatus ? 'Không có đơn đặt phòng nào phù hợp' : 'Chưa có đơn đặt phòng nào'}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--color-muted)]">
            {hasActiveFilters || currentStatus
              ? 'Thử thay đổi hoặc xóa các tiêu chí tìm kiếm, khoảng ngày nhận phòng hoặc trạng thái để xem các đơn khác.'
              : 'Hiện chưa có lượt đặt phòng nào được ghi nhận tại homestay này.'}
          </p>
          {(hasActiveFilters || currentStatus) && (
            <div className="mt-5">
              <button
                type="button"
                onClick={() => handleResetFilters({ keepStatus: false })}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-semibold text-[var(--color-ink)] shadow-xs transition-colors hover:bg-[var(--color-surface-soft)] cursor-pointer"
              >
                <X className="h-4 w-4" />
                <span>Xem tất cả đơn đặt phòng</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]">
          {/* Desktop 7-column compact table */}
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-left text-sm text-[var(--color-body)]">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3.5">Đơn</th>
                  <th className="px-4 py-3.5">Khách</th>
                  <th className="px-4 py-3.5">Lưu trú</th>
                  <th className="px-4 py-3.5">Phòng</th>
                  <th className="px-4 py-3.5 text-right">Thanh toán</th>
                  <th className="px-4 py-3.5">Trạng thái</th>
                  <th className="px-4 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {items.map((booking, rowIndex) => {
                  const nights = nightsBetween(booking.checkInDate, booking.checkOutDate);
                  const flags = deriveBookingFlags(booking, nowMs);
                  const rooms = booking.rooms || [];
                  const visibleRooms = rooms.slice(0, 2);
                  const hiddenRoomCount = Math.max(0, rooms.length - visibleRooms.length);
                  const isCopied = copiedCode === booking.code;

                  return (
                    <tr
                      key={booking.id}
                      onClick={() => navigate(`/manager/bookings/${booking.id}`)}
                      className="cursor-pointer transition-colors hover:bg-[var(--color-surface-soft)]/55"
                    >
                      {/* 1. Đơn */}
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/manager/bookings/${booking.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="font-mono text-sm font-bold text-[var(--color-ink)] hover:text-[var(--color-primary)] hover:underline"
                          >
                            #{booking.code}
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyCode(booking.code);
                            }}
                            className="rounded p-1 text-[var(--color-muted)] transition-colors hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
                            title={isCopied ? 'Đã sao chép mã đơn' : 'Sao chép mã đơn'}
                            aria-label={`Sao chép mã đơn ${booking.code}`}
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          {formatDateTime(booking.createdAt)}
                        </p>
                      </td>

                      {/* 2. Khách */}
                      <td className="px-4 py-3.5 align-top">
                        <p className="font-semibold text-[var(--color-ink)] leading-snug">
                          {booking.contactName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--color-muted)]">
                          <a
                            href={`tel:${booking.contactPhone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-mono hover:text-[var(--color-primary)] hover:underline"
                          >
                            <Phone className="h-3 w-3 shrink-0" />
                            <span>{booking.contactPhone}</span>
                          </a>
                          <span className="inline-flex items-center gap-0.5">
                            <Users className="h-3 w-3 shrink-0" />
                            <span>{booking.guestCount}</span>
                          </span>
                        </div>
                      </td>

                      {/* 3. Lưu trú */}
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <p className="font-medium tabular-nums text-[var(--color-ink)]">
                          {formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                          {nights} đêm
                        </p>
                        {booking.status === 'PENDING_DEPOSIT' && booking.holdExpiresAt && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-800">
                            <Clock className="h-3 w-3 shrink-0 text-amber-600" />
                            <span>Hạn cọc: {formatDateTime(booking.holdExpiresAt)}</span>
                          </p>
                        )}
                      </td>

                      {/* 4. Phòng */}
                      <td className="px-4 py-3.5 align-top">
                        {rooms.length > 0 ? (
                          <div
                            className="flex flex-wrap gap-1"
                            title={rooms.map((r) => r.roomName).join(', ')}
                          >
                            {visibleRooms.map((room) => (
                              <span
                                key={room.roomId}
                                className="inline-flex items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-ink)]"
                              >
                                {room.roomName}
                              </span>
                            ))}
                            {hiddenRoomCount > 0 && (
                              <span className="inline-flex items-center rounded-lg bg-[var(--color-surface-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-muted)]">
                                +{hiddenRoomCount}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--color-muted)]">—</span>
                        )}
                      </td>

                      {/* 5. Thanh toán */}
                      <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                        <p className="font-bold tabular-nums text-[var(--color-ink)]">
                          {formatVnd(booking.roomTotalPrice)}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium tabular-nums text-[var(--color-muted)]">
                          Cọc: <span className="text-[var(--color-primary)]">{formatVnd(booking.depositAmount)}</span>
                        </p>
                      </td>

                      {/* 6. Trạng thái */}
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <StatusBadge type="booking" status={booking.status} />
                          {flags.isLateCheckOut && (
                            <span
                              className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800"
                              title={`Đã quá hạn trả phòng (${CHECK_OUT_DEADLINE} ngày ${formatDate(booking.checkOutDate)})`}
                            >
                              Quá hạn trả phòng
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 7. Thao tác */}
                      <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <PrimaryRowAction booking={booking} homestay={homestay} flags={flags} />
                          <RowOverflowMenu
                            booking={booking}
                            homestay={homestay}
                            flags={flags}
                            isOpen={openMenuBookingId === booking.id}
                            openUpwards={items.length >= 3 && rowIndex >= items.length - 2}
                            onToggle={() =>
                              setOpenMenuBookingId((prev) => (prev === booking.id ? null : booking.id))
                            }
                            onClose={() => setOpenMenuBookingId(null)}
                            copiedCode={copiedCode}
                            onCopyCode={handleCopyCode}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & Tablet compact list (no horizontal table scroll) */}
          <div className="divide-y divide-[var(--color-border)] lg:hidden">
            {items.map((booking, rowIndex) => {
              const nights = nightsBetween(booking.checkInDate, booking.checkOutDate);
              const flags = deriveBookingFlags(booking, nowMs);
              const rooms = booking.rooms || [];

              return (
                <div
                  key={booking.id}
                  onClick={() => navigate(`/manager/bookings/${booking.id}`)}
                  className="cursor-pointer space-y-2.5 p-4 transition-colors hover:bg-[var(--color-surface-soft)]/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        to={`/manager/bookings/${booking.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-sm font-bold text-[var(--color-ink)] hover:text-[var(--color-primary)]"
                      >
                        #{booking.code}
                      </Link>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        {formatDateTime(booking.createdAt)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge type="booking" status={booking.status} />
                      {flags.isLateCheckOut && (
                        <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                          Quá hạn trả phòng
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--color-ink)]">{booking.contactName}</p>
                      <p className="font-mono text-[var(--color-muted)]">
                        {booking.contactPhone} · {booking.guestCount} khách
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums text-[var(--color-ink)]">
                        {formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}
                      </p>
                      <p className="text-[var(--color-muted)]">
                        {nights} đêm · {rooms.length > 0 ? rooms.map((r) => r.roomName).join(', ') : '—'}
                      </p>
                    </div>
                  </div>

                  {booking.status === 'PENDING_DEPOSIT' && booking.holdExpiresAt && (
                    <p className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                      <Clock className="h-3 w-3 shrink-0 text-amber-600" />
                      <span>Hạn cọc: {formatDateTime(booking.holdExpiresAt)}</span>
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5">
                    <div>
                      <p className="text-sm font-bold tabular-nums text-[var(--color-ink)]">
                        {formatVnd(booking.roomTotalPrice)}
                      </p>
                      <p className="text-[11px] text-[var(--color-muted)]">
                        Cọc: <span className="font-semibold text-[var(--color-primary)]">{formatVnd(booking.depositAmount)}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <PrimaryRowAction booking={booking} homestay={homestay} flags={flags} />
                      <RowOverflowMenu
                        booking={booking}
                        homestay={homestay}
                        flags={flags}
                        isOpen={openMenuBookingId === booking.id}
                        openUpwards={items.length >= 3 && rowIndex >= items.length - 2}
                        onToggle={() =>
                          setOpenMenuBookingId((prev) => (prev === booking.id ? null : booking.id))
                        }
                        onClose={() => setOpenMenuBookingId(null)}
                        copiedCode={copiedCode}
                        onCopyCode={handleCopyCode}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Pagination Bar */}
      {meta.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-4">
          <button
            type="button"
            onClick={() => updateParams({ page: currentPage - 1 }, { resetPage: false })}
            disabled={currentPage <= 0 || loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-medium text-[var(--color-body)] shadow-xs transition-colors hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Trang trước</span>
          </button>

          <div className="text-sm text-[var(--color-muted)]">
            Trang <span className="font-semibold text-[var(--color-ink)]">{currentPage + 1}</span> / {meta.totalPages}
          </div>

          <button
            type="button"
            onClick={() => updateParams({ page: currentPage + 1 }, { resetPage: false })}
            disabled={currentPage >= meta.totalPages - 1 || loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-4 py-2 text-sm font-medium text-[var(--color-body)] shadow-xs transition-colors hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
          >
            <span>Trang sau</span>
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
