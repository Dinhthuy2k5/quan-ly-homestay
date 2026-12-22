import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  BadgeDollarSign,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { getManagerBookingsApi, getManagerRoomsApi, getManagerRoomTypesApi } from '../api';
import BookingQuickDrawer from '../components/BookingQuickDrawer';
import { getToday, shiftDate } from '../utils/dateRange';
import { formatDate, formatVnd, nightsBetween } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

const WINDOW_DAYS = 14;
const ACTIVE_CALENDAR_STATUSES = ['PENDING_DEPOSIT', 'PENDING_APPROVAL', 'CONFIRMED', 'CHECKED_IN'];
const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

const STATUS_BAR_STYLES = {
  PENDING_DEPOSIT: {
    label: 'Chờ cọc',
    dot: 'bg-amber-400',
    bar: 'border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200/90',
  },
  PENDING_APPROVAL: {
    label: 'Chờ duyệt cọc',
    dot: 'bg-sky-500',
    bar: 'border-sky-400 bg-sky-100 text-sky-950 hover:bg-sky-200/90',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    dot: 'bg-indigo-500',
    bar: 'border-indigo-400 bg-indigo-100 text-indigo-950 hover:bg-indigo-200/90',
  },
  CHECKED_IN: {
    label: 'Đang lưu trú',
    dot: 'bg-emerald-500',
    bar: 'border-emerald-600 bg-emerald-500 text-white hover:bg-emerald-600',
  },
};

function hasApprovedBasePrice(room) {
  return room?.basePrice != null && Number(room.basePrice) > 0;
}

function parseDateParts(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dow = dt.getDay();
  return {
    key: dateStr,
    day: d,
    month: m,
    weekdayLabel: WEEKDAY_LABELS[dow],
    isWeekend: dow === 0 || dow === 6,
  };
}

function diffDays(startStr, endStr) {
  const [sy, sm, sd] = startStr.split('-').map(Number);
  const [ey, em, ed] = endStr.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
}

/**
 * Màn hình Lịch phòng trực quan (Room Calendar / Tape Chart) chuẩn PMS.
 * Xây dựng 100% ở Frontend từ getManagerRoomsApi + getManagerBookingsApi.
 */
export default function ManagerRoomCalendarPage() {
  const navigate = useNavigate();
  const { homestay } = useOutletContext() || {};
  const [todayStr] = useState(() => getToday());

  // Ngày bắt đầu khung 14 ngày (mặc định là hôm nay)
  const [startDate, setStartDate] = useState(() => getToday());
  const [reloadKey, setReloadKey] = useState(0);

  // Bộ lọc nhanh trên lưới
  const [roomTypeFilter, setRoomTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyActiveRooms, setOnlyActiveRooms] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');

  // Dữ liệu phòng & booking
  const [rooms, setRooms] = useState([]);
  const [roomTypes, setRoomTypes] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [error, setError] = useState('');

  // Ngăn kéo xem nhanh khi bấm thanh booking + tooltip khi di chuột
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [hoveredBar, setHoveredBar] = useState(null);

  const days = useMemo(
    () => Array.from({ length: WINDOW_DAYS }, (_, idx) => parseDateParts(shiftDate(startDate, idx))),
    [startDate]
  );
  const windowEnd = days[days.length - 1].key;

  // 1. Tải toàn bộ phòng & loại phòng của cơ sở
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadRoomsAndTypes() {
      setLoadingRooms(true);
      try {
        const [roomsRes, typesRes] = await Promise.all([
          getManagerRoomsApi({ page: 0, size: 100, signal }),
          getManagerRoomTypesApi(),
        ]);
        if (signal.aborted) return;
        setRooms(roomsRes.items || []);
        setRoomTypes(Array.isArray(typesRes) ? typesRes : []);
      } catch (err) {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải danh sách phòng của cơ sở.');
        }
      } finally {
        if (!signal.aborted) setLoadingRooms(false);
      }
    }

    loadRoomsAndTypes();
    return () => controller.abort();
  }, [reloadKey]);

  // 2. Tải tất cả đơn đang hoạt động giao với khung 14 ngày
  // Lưu ý: API backend lọc fromDate theo checkInDate >= fromDate nên lùi 30 ngày với đơn chờ/xác nhận
  // và không giới hạn fromDate với CHECKED_IN để không bỏ sót khách lưu trú dài ngày.
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const lookbackStart = shiftDate(startDate, -30);

    async function loadBookingsForWindow() {
      setLoadingBookings(true);
      setError('');
      try {
        const [pendingDepRes, pendingAppRes, confirmedRes, checkedInRes] = await Promise.all([
          getManagerBookingsApi({
            status: 'PENDING_DEPOSIT',
            fromDate: lookbackStart,
            toDate: windowEnd,
            size: 100,
            sort: 'checkInDate,asc',
            signal,
          }),
          getManagerBookingsApi({
            status: 'PENDING_APPROVAL',
            fromDate: lookbackStart,
            toDate: windowEnd,
            size: 100,
            sort: 'checkInDate,asc',
            signal,
          }),
          getManagerBookingsApi({
            status: 'CONFIRMED',
            fromDate: lookbackStart,
            toDate: windowEnd,
            size: 100,
            sort: 'checkInDate,asc',
            signal,
          }),
          getManagerBookingsApi({
            status: 'CHECKED_IN',
            toDate: windowEnd,
            size: 100,
            sort: 'checkInDate,asc',
            signal,
          }),
        ]);

        if (signal.aborted) return;

        const mergedById = new Map();
        for (const res of [pendingDepRes, pendingAppRes, confirmedRes, checkedInRes]) {
          for (const item of res?.items || []) {
            if (
              item.checkInDate &&
              item.checkOutDate &&
              item.checkInDate <= windowEnd &&
              item.checkOutDate > startDate
            ) {
              mergedById.set(item.id, item);
            }
          }
        }
        setBookings([...mergedById.values()]);
      } catch (err) {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải lịch đặt phòng trong khoảng ngày đang chọn.');
        }
      } finally {
        if (!signal.aborted) setLoadingBookings(false);
      }
    }

    loadBookingsForWindow();
    return () => controller.abort();
  }, [startDate, windowEnd, reloadKey]);

  // Đếm số lượng đơn theo từng trạng thái trong khung 14 ngày
  const statusCounts = useMemo(() => {
    const counts = {
      PENDING_DEPOSIT: 0,
      PENDING_APPROVAL: 0,
      CONFIRMED: 0,
      CHECKED_IN: 0,
    };
    for (const b of bookings) {
      if (counts[b.status] != null) counts[b.status] += 1;
    }
    return counts;
  }, [bookings]);

  // Lọc booking theo trạng thái & từ khóa tìm nhanh (nếu có)
  const filteredBookings = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (!kw) return true;
      const haystack = [
        b.code,
        b.contactName,
        b.contactPhone,
        ...(b.rooms || []).map((r) => r.roomName),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(kw);
    });
  }, [bookings, statusFilter, searchKeyword]);

  // Gom booking theo roomId (1 booking nhiều phòng sẽ hiện trên tất cả các phòng tương ứng)
  const bookingsByRoomId = useMemo(() => {
    const map = new Map();
    for (const b of filteredBookings) {
      for (const r of b.rooms || []) {
        const key = Number(r.roomId);
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(b);
      }
    }
    return map;
  }, [filteredBookings]);

  // Tập các ô (roomId|dateStr) đang bị chiếm đêm đó bởi BẤT KỲ booking nào (kể cả khi đang lọc status/từ khóa)
  // để tránh bấm nhầm tạo trùng đơn vào ô đã có khách.
  const occupiedCellKeys = useMemo(() => {
    const set = new Set();
    for (const b of bookings) {
      if (!b.checkInDate || !b.checkOutDate) continue;
      const startIdx = Math.max(0, diffDays(startDate, b.checkInDate));
      const endIdx = Math.min(WINDOW_DAYS, diffDays(startDate, b.checkOutDate));
      for (const r of b.rooms || []) {
        for (let i = startIdx; i < endIdx; i += 1) {
          set.add(`${Number(r.roomId)}|${days[i].key}`);
        }
      }
    }
    return set;
  }, [bookings, startDate, days]);

  // Lọc và gom phòng theo Loại phòng
  const roomGroups = useMemo(() => {
    const filteredRooms = rooms.filter((room) => {
      if (onlyActiveRooms && room.status !== 'ACTIVE') return false;
      if (roomTypeFilter && String(room.roomTypeId) !== roomTypeFilter) return false;
      return true;
    });

    const groupsMap = new Map();
    for (const room of filteredRooms) {
      const groupKey = room.roomTypeName || 'Chưa phân loại';
      if (!groupsMap.has(groupKey)) groupsMap.set(groupKey, []);
      groupsMap.get(groupKey).push(room);
    }

    return [...groupsMap.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'vi'))
      .map(([typeName, list]) => ({
        typeName,
        rooms: [...list].sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi')),
      }));
  }, [rooms, onlyActiveRooms, roomTypeFilter]);

  const activeRoomsCount = useMemo(
    () => rooms.filter((r) => r.status === 'ACTIVE').length,
    [rooms]
  );

  // Các phòng đang mở (ACTIVE) nhưng chưa có quy tắc giá cơ bản (BASE) được Giám đốc duyệt
  const unpricedActiveRooms = useMemo(
    () =>
      rooms
        .filter((r) => r.status === 'ACTIVE' && !hasApprovedBasePrice(r))
        .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'vi')),
    [rooms]
  );

  const bookableRoomsCount = useMemo(
    () => rooms.filter((r) => r.status === 'ACTIVE' && hasApprovedBasePrice(r)).length,
    [rooms]
  );

  // Số phòng ACTIVE đã có giá cơ bản còn trống mỗi ngày trong khung 14 ngày
  const dailyAvailableCounts = useMemo(() => {
    const bookableRooms = rooms.filter((r) => r.status === 'ACTIVE' && hasApprovedBasePrice(r));
    return days.map((day) => {
      let free = 0;
      for (const room of bookableRooms) {
        if (!occupiedCellKeys.has(`${Number(room.id)}|${day.key}`)) {
          free += 1;
        }
      }
      return free;
    });
  }, [rooms, days, occupiedCellKeys]);

  const isBusy = loadingRooms || loadingBookings;
  const isAtToday = startDate === todayStr;

  const handleEmptyCellClick = (room, dayKey) => {
    if (room.status !== 'ACTIVE' || !hasApprovedBasePrice(room)) return;
    if (dayKey < todayStr) return;
    if (occupiedCellKeys.has(`${Number(room.id)}|${dayKey}`)) return;

    const params = new URLSearchParams({
      roomId: String(room.id),
      checkIn: dayKey,
    });
    navigate(`/manager/bookings/create?${params.toString()}`);
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-4 pb-10">
      {/* ── Header ── */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <CalendarRange className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Lịch phòng trực quan
            </h1>
            <p className="mt-0.5 truncate text-xs sm:text-sm text-[var(--color-muted)]">
              {homestay?.name ? `${homestay.name} · ` : ''}
              Khung 14 ngày ({formatDate(startDate)} – {formatDate(windowEnd)}) · Bấm thanh đơn để xem nhanh, bấm ô trống để đặt phòng hộ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/manager/bookings/create"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Đặt phòng hộ</span>
          </Link>
          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            disabled={isBusy}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* ── Thanh điều hướng ngày + Bộ lọc + Chú thích màu ── */}
      <section className="rounded-2xl border border-[var(--color-border)] bg-white p-3.5 shadow-[var(--shadow-1)] space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Điều hướng khung 14 ngày */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-0.5">
              <button
                type="button"
                onClick={() => setStartDate((prev) => shiftDate(prev, -7))}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-white cursor-pointer"
                title="Lùi 7 ngày"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>7 ngày</span>
              </button>
              <button
                type="button"
                onClick={() => setStartDate(todayStr)}
                disabled={isAtToday}
                className={`h-9 rounded-lg px-3 text-xs font-bold transition cursor-pointer ${
                  isAtToday
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'text-[var(--color-ink)] hover:bg-white'
                }`}
              >
                Hôm nay
              </button>
              <button
                type="button"
                onClick={() => setStartDate((prev) => shiftDate(prev, 7))}
                className="inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-white cursor-pointer"
                title="Tiến 7 ngày"
              >
                <span>7 ngày</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-2.5 h-10 text-xs text-[var(--color-muted)]">
              <span className="hidden sm:inline font-medium">Từ ngày:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  if (e.target.value) setStartDate(e.target.value);
                }}
                aria-label="Chọn ngày bắt đầu khung lịch"
                className="bg-transparent text-xs font-semibold tabular-nums text-[var(--color-ink)] outline-none cursor-pointer"
              />
            </label>
          </div>

          {/* Bộ lọc phòng & tìm khách */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={roomTypeFilter}
              onChange={(e) => setRoomTypeFilter(e.target.value)}
              aria-label="Lọc theo loại phòng"
              className="h-10 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] cursor-pointer"
            >
              <option value="">Tất cả loại phòng ({roomTypes.length})</option>
              {roomTypes.map((rt) => (
                <option key={rt.id} value={String(rt.id)}>
                  {rt.name}
                </option>
              ))}
            </select>

            <label className="inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-body)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyActiveRooms}
                onChange={(e) => setOnlyActiveRooms(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--color-primary)] cursor-pointer"
              />
              <span>Chỉ phòng đang mở</span>
            </label>

            <div className="relative flex-1 min-w-[190px] sm:flex-none sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-muted)]" />
              <input
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Tìm mã đơn, tên, SĐT..."
                aria-label="Tìm nhanh trên lịch phòng"
                className="h-10 w-full rounded-xl border border-[var(--color-border)] bg-white pl-8 pr-8 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] outline-none focus:border-[var(--color-ink)]"
              />
              {searchKeyword && (
                <button
                  type="button"
                  onClick={() => setSearchKeyword('')}
                  aria-label="Xóa từ khóa"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Dải chú thích màu & lọc nhanh theo trạng thái đơn */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo trạng thái đơn">
            <button
              type="button"
              onClick={() => setStatusFilter('')}
              aria-pressed={statusFilter === ''}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition cursor-pointer ${
                statusFilter === ''
                  ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                  : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
              }`}
            >
              <span>Tất cả đơn</span>
              <span className="tabular-nums opacity-80">({bookings.length})</span>
            </button>

            {ACTIVE_CALENDAR_STATUSES.map((statusKey) => {
              const meta = STATUS_BAR_STYLES[statusKey];
              const active = statusFilter === statusKey;
              return (
                <button
                  key={statusKey}
                  type="button"
                  onClick={() => setStatusFilter((prev) => (prev === statusKey ? '' : statusKey))}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-semibold transition cursor-pointer ${
                    active
                      ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                      : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
                  }`}
                >
                  <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} aria-hidden="true" />
                  <span>{meta.label}</span>
                  <span className="tabular-nums opacity-75">({statusCounts[statusKey]})</span>
                </button>
              );
            })}
          </div>

          <span className="text-[11px] text-[var(--color-muted)]">
            Ô sáng cuối tuần (T7–CN) · Bấm ô trống từ hôm nay trở đi để tạo đơn nhanh
          </span>
        </div>
      </section>

      {!loadingRooms && unpricedActiveRooms.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3.5 text-amber-950 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <div className="min-w-0 text-xs sm:text-sm">
              <p className="font-bold text-amber-950">
                Có {unpricedActiveRooms.length} phòng đang mở nhưng chưa có quy tắc giá cơ bản
              </p>
              <p className="mt-0.5 text-amber-900/90">
                <span className="font-semibold">
                  {unpricedActiveRooms.map((r) => r.name).join(', ')}
                </span>{' '}
                tạm thời không thể đặt phòng. Hãy gửi đề xuất quy tắc giá cơ bản để Giám đốc phê duyệt.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {unpricedActiveRooms.length <= 3 ? (
              unpricedActiveRooms.map((room) => (
                <Link
                  key={room.id}
                  to={`/manager/price-rules?proposeBaseRoomId=${room.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-900 shadow-2xs transition hover:bg-amber-100/70"
                >
                  <BadgeDollarSign className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                  <span>Đề xuất giá {room.name}</span>
                </Link>
              ))
            ) : (
              <Link
                to={`/manager/price-rules?proposeBaseRoomId=${unpricedActiveRooms[0].id}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-amber-700"
              >
                <BadgeDollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Gửi đề xuất quy tắc giá</span>
              </Link>
            )}
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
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

      {/* ── Lưới Tape Chart 14 ngày ── */}
      <section
        aria-label="Sơ đồ lịch phòng 14 ngày"
        className="relative overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]"
      >
        {loadingRooms ? (
          <div className="p-6 space-y-3 animate-pulse">
            <div className="h-12 rounded-xl bg-[var(--color-surface-soft)]" />
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-[var(--color-surface-soft)]/70" />
            ))}
          </div>
        ) : roomGroups.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-base font-bold text-[var(--color-ink)]">Không có phòng nào phù hợp bộ lọc</p>
            <p className="text-sm text-[var(--color-muted)]">
              Hãy tắt bộ lọc loại phòng hoặc thêm phòng mới trong mục Quản lý phòng.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[1120px]">
              {/* Header trục ngày */}
              <div className="grid grid-cols-[220px_minmax(0,1fr)] border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/80">
                <div className="sticky left-0 z-20 flex flex-col justify-center border-r border-[var(--color-border)] bg-[#F8FAFC] px-4 py-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    Phòng / Loại phòng
                  </span>
                  <span className="mt-0.5 text-xs font-semibold text-[var(--color-ink)] tabular-nums">
                    {bookableRoomsCount}/{rooms.length} phòng sẵn sàng đặt
                  </span>
                  {unpricedActiveRooms.length > 0 && (
                    <span className="text-[10px] font-semibold text-amber-700 tabular-nums">
                      {activeRoomsCount} đang mở · {unpricedActiveRooms.length} chưa có giá
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-[repeat(14,minmax(0,1fr))] divide-x divide-[var(--color-border)]">
                  {days.map((day, idx) => {
                    const isToday = day.key === todayStr;
                    const showMonth = idx === 0 || day.day === 1;
                    const freeCount = dailyAvailableCounts[idx] ?? 0;

                    return (
                      <div
                        key={day.key}
                        className={`flex flex-col items-center justify-center px-1 py-2 text-center ${
                          isToday
                            ? 'bg-[var(--color-primary-soft)]/75'
                            : day.isWeekend
                              ? 'bg-amber-50/70'
                              : ''
                        }`}
                      >
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                          {showMonth ? `Th${day.month} · ${day.weekdayLabel}` : day.weekdayLabel}
                        </span>
                        <span
                          className={`mt-0.5 inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-extrabold tabular-nums ${
                            isToday
                              ? 'bg-[var(--color-primary)] text-white'
                              : day.isWeekend
                                ? 'text-amber-900'
                                : 'text-[var(--color-ink)]'
                          }`}
                        >
                          {day.day}
                        </span>
                        <span
                          title={`Còn ${freeCount} phòng đang mở trống đêm ${formatDate(day.key)}`}
                          className={`mt-0.5 text-[10px] font-semibold tabular-nums ${
                            freeCount === 0
                              ? 'text-rose-600'
                              : freeCount <= 2
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {freeCount > 0 ? `${freeCount} trống` : 'Hết phòng'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Các nhóm Loại phòng & từng hàng Phòng */}
              <div className="divide-y divide-[var(--color-border)]">
                {roomGroups.map((group) => (
                  <div key={group.typeName}>
                    {/* Thanh tiêu đề nhóm loại phòng */}
                    <div className="grid grid-cols-[220px_minmax(0,1fr)] bg-[var(--color-surface-soft)]/60 border-b border-[var(--color-border)]">
                      <div className="sticky left-0 z-10 flex items-center justify-between border-r border-[var(--color-border)] bg-[#F4F5F7] px-4 py-2">
                        <span className="truncate text-xs font-bold uppercase tracking-wide text-[var(--color-ink)]">
                          {group.typeName}
                        </span>
                        <span className="ml-2 shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[var(--color-muted)] border border-[var(--color-border)] tabular-nums">
                          {group.rooms.length}
                        </span>
                      </div>
                      <div className="h-8" />
                    </div>

                    {/* Danh sách từng phòng trong nhóm */}
                    <div className="divide-y divide-[var(--color-border)]">
                      {group.rooms.map((room) => {
                        const isLocked = room.status === 'LOCKED';
                        const isInactive = room.status === 'INACTIVE';
                        const isActiveRoom = room.status === 'ACTIVE';
                        const isMissingPrice = isActiveRoom && !hasApprovedBasePrice(room);
                        const isBookableRoom = isActiveRoom && !isMissingPrice;
                        const roomBookings = bookingsByRoomId.get(Number(room.id)) || [];

                        return (
                          <div
                            key={room.id}
                            className="grid grid-cols-[220px_minmax(0,1fr)] min-h-[60px] transition-colors hover:bg-[var(--color-surface-soft)]/25"
                          >
                            {/* Cột phòng cố định bên trái */}
                            <div className="sticky left-0 z-10 flex flex-col justify-center border-r border-[var(--color-border)] bg-white px-4 py-2">
                              <div className="flex items-center justify-between gap-2">
                                <Link
                                  to={`/manager/rooms/${room.id}`}
                                  className="truncate text-sm font-bold text-[var(--color-ink)] hover:text-[var(--color-primary)] hover:underline"
                                  title={room.name}
                                >
                                  {room.name}
                                </Link>
                                {isMissingPrice && (
                                  <Link
                                    to={`/manager/price-rules?proposeBaseRoomId=${room.id}`}
                                    title={`${room.name} chưa có giá cơ bản được duyệt — bấm để gửi đề xuất giá`}
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 transition hover:bg-amber-100"
                                  >
                                    <BadgeDollarSign className="h-2.5 w-2.5" />
                                    Chưa có giá
                                  </Link>
                                )}
                                {isLocked && (
                                  <span
                                    title={room.statusReason || 'Phòng đang tạm khóa'}
                                    className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                                  >
                                    <Lock className="h-2.5 w-2.5" />
                                    Khóa
                                  </span>
                                )}
                                {isInactive && (
                                  <span className="inline-flex shrink-0 rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">
                                    Ngừng
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--color-muted)]">
                                <span className="inline-flex items-center gap-0.5 tabular-nums">
                                  <Users className="h-3 w-3" />
                                  {room.maxGuests} khách
                                </span>
                                {isBookableRoom && (
                                  <span className="text-emerald-700 font-medium">· Đang mở</span>
                                )}
                                {isMissingPrice && (
                                  <Link
                                    to={`/manager/price-rules?proposeBaseRoomId=${room.id}`}
                                    className="font-semibold text-amber-700 hover:underline"
                                  >
                                    · Đề xuất giá →
                                  </Link>
                                )}
                              </div>
                            </div>

                            {/* Trục 14 ngày + các thanh màu Booking */}
                            <div className="relative grid grid-cols-[repeat(14,minmax(0,1fr))] divide-x divide-[var(--color-border)]/70">
                              {/* Lớp ô nền theo ngày (nhấn ô trống để Đặt phòng hộ) */}
                              {days.map((day) => {
                                const isToday = day.key === todayStr;
                                const isPast = day.key < todayStr;
                                const isOccupied = occupiedCellKeys.has(`${Number(room.id)}|${day.key}`);
                                const canQuickBook = isBookableRoom && !isPast && !isOccupied;

                                return (
                                  <div
                                    key={day.key}
                                    onClick={canQuickBook ? () => handleEmptyCellClick(room, day.key) : undefined}
                                    title={
                                      canQuickBook
                                        ? `Đặt phòng hộ: ${room.name} từ ${formatDate(day.key)}`
                                        : isMissingPrice
                                          ? `${room.name} chưa có quy tắc giá cơ bản được duyệt — hãy gửi đề xuất giá trước khi đặt`
                                          : !isBookableRoom
                                            ? `${room.name} hiện không nhận đặt`
                                            : undefined
                                    }
                                    className={`group/cell relative min-h-[60px] transition-colors ${
                                      isMissingPrice
                                        ? 'bg-amber-50/45'
                                        : !isBookableRoom
                                          ? 'bg-zinc-100/80'
                                          : isToday
                                            ? 'bg-[var(--color-primary-soft)]/30'
                                            : day.isWeekend
                                              ? 'bg-amber-50/40'
                                              : 'bg-white'
                                    } ${
                                      canQuickBook
                                        ? 'cursor-pointer hover:bg-[var(--color-primary-soft)]/50'
                                        : ''
                                    }`}
                                  >
                                    {canQuickBook && (
                                      <span
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover/cell:opacity-100"
                                      >
                                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--color-primary)] px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                          <Plus className="h-2.5 w-2.5" />
                                          Đặt
                                        </span>
                                      </span>
                                    )}
                                  </div>
                                );
                              })}

                              {/* Lớp các thanh màu Booking chồng lên đúng khoảng đêm */}
                              {roomBookings.map((booking) => {
                                const rawStart = diffDays(startDate, booking.checkInDate);
                                const rawEnd = diffDays(startDate, booking.checkOutDate);
                                const clampedStart = Math.max(0, rawStart);
                                const clampedEnd = Math.min(WINDOW_DAYS, rawEnd);
                                if (clampedEnd <= clampedStart) return null;

                                const startsBefore = rawStart < 0;
                                const endsAfter = rawEnd > WINDOW_DAYS;
                                const leftPct = (clampedStart / WINDOW_DAYS) * 100;
                                const widthPct = ((clampedEnd - clampedStart) / WINDOW_DAYS) * 100;

                                const style = STATUS_BAR_STYLES[booking.status] || STATUS_BAR_STYLES.CONFIRMED;
                                const nights = nightsBetween(booking.checkInDate, booking.checkOutDate);
                                const isOverdue =
                                  booking.status === 'CHECKED_IN' && booking.checkOutDate < todayStr;
                                const extraRooms = Math.max(0, (booking.rooms?.length || 1) - 1);

                                return (
                                  <button
                                    key={`${room.id}-${booking.id}`}
                                    type="button"
                                    onClick={() => setSelectedBooking(booking)}
                                    onMouseEnter={(e) => {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      setHoveredBar({
                                        booking,
                                        nights,
                                        extraRooms,
                                        isOverdue,
                                        x: rect.left + rect.width / 2,
                                        y: rect.top,
                                      });
                                    }}
                                    onMouseLeave={() => setHoveredBar(null)}
                                    style={{
                                      left: `calc(${leftPct}% + ${startsBefore ? '0px' : '3px'})`,
                                      width: `calc(${widthPct}% - ${(startsBefore ? 0 : 3) + (endsAfter ? 0 : 3)}px)`,
                                    }}
                                    className={`absolute top-2 bottom-2 z-[5] flex items-center justify-between gap-1.5 overflow-hidden border px-2 text-left text-xs shadow-xs transition-all cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] ${
                                      style.bar
                                    } ${isOverdue ? 'ring-2 ring-rose-500 ring-offset-1' : ''} ${
                                      startsBefore ? 'rounded-l-none border-l-0' : 'rounded-l-lg'
                                    } ${endsAfter ? 'rounded-r-none border-r-0' : 'rounded-r-lg'}`}
                                  >
                                    <div className="min-w-0 flex-1 leading-tight">
                                      <div className="flex items-center gap-1">
                                        {startsBefore && (
                                          <span className="text-[10px] opacity-80" aria-hidden="true">◀</span>
                                        )}
                                        {isOverdue && (
                                          <AlertTriangle className="h-3 w-3 shrink-0 text-amber-200" aria-hidden="true" />
                                        )}
                                        <span className="truncate font-bold">
                                          {booking.contactName || `#${booking.code}`}
                                        </span>
                                      </div>
                                      <p className="truncate text-[10px] opacity-85 tabular-nums">
                                        #{booking.code} · {nights}đ{extraRooms > 0 ? ` · +${extraRooms}P` : ''}
                                      </p>
                                    </div>
                                    {endsAfter && (
                                      <span className="shrink-0 text-[10px] opacity-80" aria-hidden="true">▶</span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Loading indicator nhẹ khi chuyển tuần */}
        {loadingBookings && !loadingRooms && (
          <div className="pointer-events-none absolute right-4 top-3 z-30 inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-white/95 px-3 py-1 text-xs font-semibold text-[var(--color-ink)] shadow-sm">
            <RefreshCw className="h-3.5 w-3.5 animate-spin text-[var(--color-primary)]" />
            <span>Đang tải lịch…</span>
          </div>
        )}
      </section>

      {/* Tooltip nổi gọn khi di chuột vào thanh booking */}
      {hoveredBar && !selectedBooking && (
        <div
          role="tooltip"
          style={{
            left: `${Math.min(Math.max(hoveredBar.x, 160), window.innerWidth - 160)}px`,
            top: `${Math.max(hoveredBar.y - 10, 76)}px`,
          }}
          className="pointer-events-none fixed z-50 w-72 -translate-x-1/2 -translate-y-full rounded-xl border border-[var(--color-border-strong)] bg-[#18181B] p-3 text-xs text-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono font-bold text-white">#{hoveredBar.booking.code}</span>
            <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold">
              {STATUS_BAR_STYLES[hoveredBar.booking.status]?.label || hoveredBar.booking.status}
            </span>
          </div>
          <p className="mt-1 font-bold text-sm text-white">
            {hoveredBar.booking.contactName}
          </p>
          <p className="text-[11px] text-white/75">
            {hoveredBar.booking.contactPhone} · {hoveredBar.booking.guestCount} khách
          </p>
          <p className="mt-1.5 border-t border-white/15 pt-1.5 text-[11px] text-white/90 tabular-nums">
            {formatDate(hoveredBar.booking.checkInDate)} → {formatDate(hoveredBar.booking.checkOutDate)} ({hoveredBar.nights} đêm)
            {hoveredBar.extraRooms > 0 ? ` · Đoàn ${hoveredBar.extraRooms + 1} phòng` : ''}
          </p>
          <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-white/75">Tiền phòng:</span>
            <strong className="text-white">{formatVnd(hoveredBar.booking.roomTotalPrice)}</strong>
          </div>
          {hoveredBar.isOverdue && (
            <p className="mt-1.5 rounded-md bg-rose-500/25 px-2 py-1 text-[11px] font-semibold text-rose-200">
              Cảnh báo: Đã quá ngày trả phòng dự kiến!
            </p>
          )}
          <p className="mt-1.5 text-[10px] text-white/60">Bấm để mở ngăn kéo xem nhanh & thao tác</p>
        </div>
      )}

      {/* Ngăn kéo xem nhanh (Quick Drawer) */}
      <BookingQuickDrawer
        booking={selectedBooking}
        onClose={() => setSelectedBooking(null)}
      />
    </div>
  );
}
