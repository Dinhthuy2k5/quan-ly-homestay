import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, RefreshCw, Users } from 'lucide-react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchRoomAvailability } from '../api';
import { createCustomerBooking, searchAvailableRooms } from '../../homestays/api';
import { formatDate, formatVnd, nightsBetween } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../../../lib/constants';
import { useAuth } from '../../auth/context/useAuth';
import OptionalNotePicker from '../../../components/ui/OptionalNotePicker';
import BookingServiceSelector from '../../homestays/components/BookingServiceSelector';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const today = new Date();
today.setHours(0, 0, 0, 0);
const TODAY_KEY = toDateKey(today);
const RANGE_END = addDays(today, 366);

function toDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function fromDateKey(value) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function addDays(date, count) {
  const result = new Date(date);
  result.setDate(result.getDate() + count);
  return result;
}

function addMonths(date, count) {
  return new Date(date.getFullYear(), date.getMonth() + count, 1);
}

function MonthCalendar({ month, checkIn, checkOut, unavailable, onSelect }) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const firstWeekday = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells = [...Array(firstWeekday).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const title = new Intl.DateTimeFormat('vi-VN', { month: 'long', year: 'numeric' }).format(month);

  return (
    <section aria-label={title} className="min-w-0 flex-1">
      <h3 className="mb-3 text-center font-semibold capitalize text-[var(--color-ink)]">{title}</h3>
      <div className="grid grid-cols-7 text-center text-xs font-medium text-[var(--color-muted)]">
        {WEEKDAYS.map((day) => <span key={day} className="py-2">{day}</span>)}
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {cells.map((day, index) => {
          if (!day) return <span key={`blank-${index}`} aria-hidden="true" className="h-10" />;
          const date = new Date(year, monthIndex, day);
          const key = toDateKey(date);
          const isUnavailable = unavailable.has(key);
          const isPast = key < TODAY_KEY;
          const isAfterRange = key >= toDateKey(RANGE_END);
          const isCheckout = Boolean(checkIn && !checkOut && key > checkIn);
          const conflictsInStay = isCheckout && [...unavailable].some((blockedDate) => blockedDate >= checkIn && blockedDate < key);
          const choosingCheckIn = !checkIn || Boolean(checkOut) || key <= checkIn;
          const disabled = isPast || isAfterRange || (choosingCheckIn && isUnavailable) || (checkIn && key > checkIn && conflictsInStay);
          const selected = key === checkIn || key === checkOut;
          const inRange = checkIn && checkOut && key > checkIn && key < checkOut;
          return (
            <button
              key={key}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(key)}
              aria-label={`${day} ${title}${isUnavailable ? ', đã có khách lưu trú qua đêm' : ''}${key === checkIn ? ', ngày nhận phòng' : ''}${key === checkOut ? ', ngày trả phòng' : ''}`}
              aria-pressed={selected}
              title={isUnavailable ? 'Đã có khách lưu trú qua đêm; có thể chọn ngày này làm ngày trả phòng' : undefined}
              className={`relative mx-auto grid h-10 w-10 place-items-center rounded-full text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-ink)] ${selected ? 'z-10 bg-[var(--color-ink)] font-semibold text-white' : inRange ? 'rounded-none bg-[var(--color-surface-soft)] text-[var(--color-ink)]' : 'text-[var(--color-ink)] hover:border hover:border-[var(--color-ink)]'} ${disabled ? 'cursor-not-allowed text-[var(--color-muted)] opacity-50' : ''} ${isUnavailable ? 'line-through decoration-1' : ''}`}
            >
              {day}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function RoomAvailabilityCalendar({ room, policies = null }) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') || '');
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') || '');
  const [guestCount, setGuestCount] = useState(Math.max(1, Number(searchParams.get('guests') || 1)));
  const [firstMonth, setFirstMonth] = useState(() => {
    const initialDate = fromDateKey(searchParams.get('checkIn'));
    return initialDate ? new Date(initialDate.getFullYear(), initialDate.getMonth(), 1) : new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [unavailable, setUnavailable] = useState(new Set());
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState('');
  const [quote, setQuote] = useState(null);
  const [quoteError, setQuoteError] = useState('');
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteRetryKey, setQuoteRetryKey] = useState(0);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingErrorCode, setBookingErrorCode] = useState('');
  const [bookingNote, setBookingNote] = useState('');
  const [bookingServices, setBookingServices] = useState([]);
  const [dateError, setDateError] = useState('');

  const checkInTime = policies?.stayPolicy?.checkInTime || CHECK_IN_TIME;
  const checkOutDeadline = policies?.stayPolicy?.checkOutDeadline || CHECK_OUT_DEADLINE;
  const depositPercent = policies?.paymentPolicy?.depositPercent ?? 30;
  const maxGuests = Number(room.maxGuests || 0);
  const exceedsCapacity = maxGuests > 0 && guestCount > maxGuests;
  const hasValidDateRange = Boolean(checkIn && checkOut && checkOut > checkIn);

  useEffect(() => {
    let active = true;
    fetchRoomAvailability(room.id, { fromDate: TODAY_KEY, toDate: toDateKey(RANGE_END) })
      .then((result) => { if (active) setUnavailable(new Set(result.unavailableDates)); })
      .catch((error) => { if (active) setCalendarError(getErrorMessage(error)); })
      .finally(() => { if (active) setCalendarLoading(false); });
    return () => { active = false; };
  }, [room.id]);

  // Tự động tra cứu tình trạng trống và báo giá chi tiết từng đêm ngay khi khách chọn đủ ngày & số khách hợp lệ
  useEffect(() => {
    if (!hasValidDateRange || exceedsCapacity) {
      return undefined;
    }

    let active = true;
    const homestayId = room.homestay?.id || room.homestayId;

    const loadQuote = async () => {
      setQuoteLoading(true);
      setQuoteError('');
      setQuote(null);
      setBookingError('');
      setBookingErrorCode('');
      try {
        let page = 0;
        let totalPages = 1;
        let found = null;
        while (!found && page < totalPages) {
          const result = await searchAvailableRooms({
            homestayId,
            checkInDate: checkIn,
            checkOutDate: checkOut,
            guestCount,
            page,
            size: 100,
          });
          found = result.items.find((item) => Number(item.roomId) === Number(room.id)) ?? null;
          totalPages = result.totalPages ?? totalPages;
          page += 1;
        }
        if (!active) return;
        if (found) {
          setQuote(found);
        } else {
          setQuoteError('Phòng không còn trống trong khoảng ngày đã chọn. Hãy thử ngày khác.');
        }
      } catch (error) {
        if (active) setQuoteError(getErrorMessage(error));
      } finally {
        if (active) setQuoteLoading(false);
      }
    };

    loadQuote();
    return () => {
      active = false;
    };
  }, [hasValidDateRange, exceedsCapacity, checkIn, checkOut, guestCount, room.id, room.homestay?.id, room.homestayId, quoteRetryKey]);

  const lastNavigableMonth = useMemo(() => new Date(RANGE_END.getFullYear(), RANGE_END.getMonth() - 1, 1), []);
  const canGoBack = firstMonth > new Date(today.getFullYear(), today.getMonth(), 1);
  const canGoForward = firstMonth < lastNavigableMonth;
  const nights = nightsBetween(checkIn, checkOut);

  const onSelectDate = (selectedDate) => {
    setDateError(''); setQuote(null); setQuoteError(''); setBookingError(''); setBookingErrorCode('');
    if (!checkIn || checkOut || selectedDate <= checkIn) {
      setCheckIn(selectedDate); setCheckOut('');
      return;
    }
    const conflict = [...unavailable].some((bookedDate) => bookedDate >= checkIn && bookedDate < selectedDate);
    if (conflict) {
      setDateError('Khoảng lưu trú đi qua ngày đã có khách. Hãy chọn ngày nhận hoặc trả phòng khác.');
      setCheckIn(selectedDate); setCheckOut('');
      return;
    }
    setCheckOut(selectedDate);
  };

  const createBooking = async () => {
    if (!isAuthenticated) {
      const nextParams = new URLSearchParams(location.search);
      if (checkIn) nextParams.set('checkIn', checkIn);
      if (checkOut) nextParams.set('checkOut', checkOut);
      if (guestCount) nextParams.set('guests', String(guestCount));
      const queryStr = nextParams.toString();
      const redirectTarget = `${location.pathname}${queryStr ? `?${queryStr}` : ''}#availability`;
      navigate(`/login?redirect=${encodeURIComponent(redirectTarget)}`);
      return;
    }
    if (user?.role !== 'CUSTOMER') return;
    setBookingLoading(true);
    setBookingError('');
    setBookingErrorCode('');
    try {
      const result = await createCustomerBooking({
        homestayId: room.homestay?.id || room.homestayId,
        roomIds: [room.id],
        checkInDate: checkIn,
        checkOutDate: checkOut,
        guestCount,
        note: bookingNote,
        services: bookingServices,
      });
      navigate(`/customer/bookings/${result.id}`);
    } catch (error) {
      setBookingErrorCode(error?.response?.data?.error?.code || '');
      setBookingError(getErrorMessage(error));
    } finally {
      setBookingLoading(false);
    }
  };

  const clearDates = () => { setCheckIn(''); setCheckOut(''); setQuote(null); setQuoteError(''); setDateError(''); setBookingError(''); setBookingErrorCode(''); };
  const months = [firstMonth, addMonths(firstMonth, 1)];
  const activeQuote = hasValidDateRange && !exceedsCapacity ? quote : null;
  const estimatedDeposit = activeQuote ? Math.ceil((activeQuote.roomTotalPrice * depositPercent) / 100) : 0;

  return (
    <section id="availability" className="scroll-mt-28 rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)] sm:p-6">
      <div className="grid gap-6">
        <div>
          <div className="mb-5 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[var(--color-ink)]">Chọn ngày lưu trú</h2>
              <p className="mt-1 text-sm text-[var(--color-muted)]">Ngày gạch ngang đã có khách lưu trú qua đêm.</p>
            </div>
            <div className="flex gap-1">
              <button type="button" disabled={!canGoBack} onClick={() => setFirstMonth((month) => addMonths(month, -1))} aria-label="Hai tháng trước" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[var(--color-surface-soft)] disabled:opacity-40"><ChevronLeft className="h-5 w-5" /></button>
              <button type="button" disabled={!canGoForward} onClick={() => setFirstMonth((month) => addMonths(month, 1))} aria-label="Hai tháng tiếp theo" className="grid h-10 w-10 place-items-center rounded-full hover:bg-[var(--color-surface-soft)] disabled:opacity-40"><ChevronRight className="h-5 w-5" /></button>
            </div>
          </div>
          {calendarLoading ? <div className="flex min-h-60 items-center justify-center gap-2 text-sm text-[var(--color-muted)]"><LoaderCircle className="h-4 w-4 animate-spin" />Đang tải lịch phòng…</div> : calendarError ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{calendarError}</p> : <div className="flex flex-col gap-6 sm:flex-row sm:gap-8">{months.map((month) => <MonthCalendar key={`${month.getFullYear()}-${month.getMonth()}`} month={month} checkIn={checkIn} checkOut={checkOut} unavailable={unavailable} onSelect={onSelectDate} />)}</div>}
          <div className="mt-4 flex min-h-7 items-center justify-between gap-3 text-sm">
            <p className={dateError ? 'text-rose-700' : 'text-[var(--color-muted)]'} role={dateError ? 'alert' : undefined}>{dateError || (checkIn && checkOut ? `${nights} đêm · ${formatDate(checkIn)} – ${formatDate(checkOut)}` : 'Chọn ngày nhận phòng, sau đó chọn ngày trả phòng để xem báo giá tự động.')}</p>
            {(checkIn || checkOut) && <button type="button" onClick={clearDates} className="shrink-0 font-semibold underline underline-offset-4 cursor-pointer">Xóa ngày</button>}
          </div>
        </div>

        <aside className="rounded-[var(--radius-md)] border border-[var(--color-border)] bg-[var(--color-surface-soft)]/40 p-4 sm:p-6">
          <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-2xl font-semibold tabular-nums text-[var(--color-ink)]">{activeQuote ? formatVnd(activeQuote.roomTotalPrice) : room.nightlyPrice == null ? 'Chưa thiết lập giá' : formatVnd(room.nightlyPrice)}</span>
                <span className="text-sm text-[var(--color-muted)]">{activeQuote ? `cho ${nights} đêm` : '/ đêm'}</span>
              </div>
              <p className="mt-1 text-sm text-[var(--color-muted)]">{activeQuote ? 'Giá đã tính tự động theo từng đêm và quy tắc giá đang áp dụng.' : 'Chọn ngày nhận và trả phòng trên lịch để tự động tính giá từng đêm.'}</p>
              <div className="mt-5 grid grid-cols-2 overflow-hidden rounded-t-xl border border-[var(--color-border)] bg-white">
                <div className="p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-muted)]">Nhận phòng</p><p className="mt-1 text-sm font-medium tabular-nums">{checkIn ? formatDate(checkIn) : 'Chọn trên lịch'}</p></div>
                <div className="border-l border-[var(--color-border)] p-3.5"><p className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-muted)]">Trả phòng</p><p className="mt-1 text-sm font-medium tabular-nums">{checkOut ? formatDate(checkOut) : 'Chọn trên lịch'}</p></div>
              </div>
              <label className="block rounded-b-xl border border-t-0 border-[var(--color-border)] bg-white p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-muted)]">Số khách</span>
                <span className="mt-1 flex items-center gap-2"><Users aria-hidden="true" className="h-4 w-4 text-[var(--color-muted)]" /><input type="number" min="1" max={room.maxGuests || 255} value={guestCount} onChange={(event) => { setGuestCount(Math.max(1, Number(event.target.value) || 1)); setBookingError(''); }} aria-label="Số khách" className="w-full bg-transparent text-sm focus-visible:outline-none" /><span className="shrink-0 text-xs text-[var(--color-muted)]">tối đa {room.maxGuests}</span></span>
              </label>

              {exceedsCapacity && (
                <p role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  Phòng này tối đa {room.maxGuests} khách. Bạn có thể giảm số khách hoặc chọn kết hợp nhiều phòng.
                </p>
              )}

              {quoteLoading && (
                <div role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white p-3.5 text-sm text-[var(--color-muted)]">
                  <LoaderCircle className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
                  <span>Đang kiểm tra phòng trống và tính giá từng đêm…</span>
                </div>
              )}

              <p className="mt-3 text-center text-xs text-[var(--color-muted)]">Nhận phòng từ {checkInTime} · Trả phòng đến hết {checkOutDeadline}</p>

              {!quoteLoading && quoteError && hasValidDateRange && !exceedsCapacity && (
                <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  <span>{quoteError}</span>
                  <button
                    type="button"
                    onClick={() => setQuoteRetryKey((k) => k + 1)}
                    className="inline-flex shrink-0 items-center gap-1 font-semibold underline hover:no-underline cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Thử lại</span>
                  </button>
                </div>
              )}

              {activeQuote && !quoteLoading && <div className="mt-4 space-y-2.5 rounded-xl border border-[var(--color-border)] bg-white p-4">
                <p className="font-semibold text-emerald-700">Phòng còn trống · Đã tính giá chi tiết</p>
                {activeQuote.quotedNights.map((night) => <div key={night.stayDate} className="flex justify-between gap-4 text-sm text-[var(--color-body)]"><span className="tabular-nums">{formatDate(night.stayDate)}</span><span className="font-medium tabular-nums">{formatVnd(night.nightlyPrice)}</span></div>)}
                <p className="flex justify-between border-t border-[var(--color-border)] pt-3 text-sm font-semibold text-[var(--color-ink)]"><span>Tổng tiền phòng ({nights} đêm)</span><span className="tabular-nums">{formatVnd(activeQuote.roomTotalPrice)}</span></p>
                <p className="flex justify-between text-xs text-[var(--color-muted)]"><span>Đặt cọc giữ chỗ ({depositPercent}%)</span><span className="font-semibold tabular-nums text-[var(--color-primary)]">{formatVnd(estimatedDeposit)}</span></p>
              </div>}
            </div>

            <div className="min-w-0 space-y-4">
              {activeQuote && user?.role === 'CUSTOMER' && <>
                <OptionalNotePicker label="Ghi chú cho homestay (không bắt buộc)" value={bookingNote} onChange={setBookingNote} maxLength={500} placeholder="Nhập ghi chú riêng cho homestay" options={['Tôi dự kiến đến muộn', 'Đoàn có trẻ nhỏ', 'Vui lòng liên hệ để xác nhận giờ đến']} />
                <BookingServiceSelector homestayId={room.homestay?.id || room.homestayId} rooms={[{ id: room.id, name: room.name }]} checkInDate={checkIn} checkOutDate={checkOut} value={bookingServices} onChange={setBookingServices} />
                <button type="button" onClick={createBooking} disabled={bookingLoading} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-primary-hover)] disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer">{bookingLoading ? <><LoaderCircle className="h-4 w-4 animate-spin" />Đang tạo booking…</> : 'Đặt phòng ngay'}</button>
              </>}
              {activeQuote && !isAuthenticated && <button type="button" onClick={createBooking} className="flex min-h-12 w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-primary-hover)] cursor-pointer">Đăng nhập để đặt phòng</button>}
              {activeQuote && isAuthenticated && user?.role !== 'CUSTOMER' && <p className="rounded-lg bg-[var(--color-surface-soft)] p-3 text-sm text-[var(--color-muted)]">Chỉ tài khoản khách hàng mới có thể đặt phòng trực tuyến.</p>}
              {bookingError && (
                <div role="alert" className="space-y-1.5 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
                  <p>{bookingError}</p>
                  {bookingErrorCode === 'MAX_PENDING_BOOKINGS_EXCEEDED' && (
                    <Link
                      to="/customer/bookings?status=PENDING_DEPOSIT"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2 hover:text-rose-900"
                    >
                      <span>Xem các đơn chờ đặt cọc</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  )}
                </div>
              )}
              {(room.homestay?.id || room.homestayId) && <div className="rounded-xl border border-[var(--color-border)] bg-white p-4 text-sm text-[var(--color-muted)]">
                <p className="font-semibold text-[var(--color-ink)]">Cần đặt nhiều phòng cho đoàn hoặc gia đình?</p>
                <p className="mt-1.5">Chọn và kết hợp nhiều phòng trong cùng một đơn đặt.</p>
                <Link to={`/homestays/${room.homestay?.id || room.homestayId}${checkIn && checkOut ? `?checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}&guests=${encodeURIComponent(guestCount)}` : ''}#rooms-title`} className="mt-2 inline-flex items-center gap-1 font-semibold text-[var(--color-primary)] hover:underline">
                  <span>Xem và chọn nhiều phòng</span><span aria-hidden="true">→</span>
                </Link>
              </div>}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

export default RoomAvailabilityCalendar;
