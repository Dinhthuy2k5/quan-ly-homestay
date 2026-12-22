import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BedDouble,
  Calendar,
  Check,
  Copy,
  FileText,
  LoaderCircle,
  LogIn,
  LogOut,
  Phone,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { fetchManagerBookingDetailApi, getManagerBookingBalanceApi } from '../api';
import StatusBadge from '../../../components/ui/StatusBadge';
import HoldCountdown from '../../bookings/components/HoldCountdown';
import { formatDate, formatDateTime, formatVnd, nightsBetween } from '../../../lib/format';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../../../lib/constants';

/**
 * Ngăn kéo xem nhanh thông tin đơn đặt phòng (Slide-over Quick Drawer chuẩn PMS Cloudbeds/Mews).
 * Mở trực tiếp khi bấm vào thanh booking trên Lịch phòng để giảm chuyển trang.
 */
export default function BookingQuickDrawer({ booking, onClose }) {
  const [detailState, setDetailState] = useState({ bookingId: null, detail: null, balance: null });
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const bookingId = booking?.id ?? null;

  useEffect(() => {
    if (!bookingId) return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [bookingId]);

  useEffect(() => {
    if (!bookingId) return undefined;
    let active = true;

    Promise.allSettled([
      fetchManagerBookingDetailApi(bookingId),
      getManagerBookingBalanceApi(bookingId),
    ]).then(([detailRes, balanceRes]) => {
      if (!active) return;
      setDetailState({
        bookingId,
        detail: detailRes.status === 'fulfilled' ? detailRes.value : null,
        balance: balanceRes.status === 'fulfilled' ? balanceRes.value : null,
      });
    });

    return () => {
      active = false;
    };
  }, [bookingId]);

  useEffect(() => {
    if (!bookingId) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [bookingId, onClose]);

  if (!booking || typeof document === 'undefined') return null;

  const isLoadedForCurrent = detailState.bookingId === bookingId;
  const loadingExtra = !isLoadedForCurrent;
  const detail = isLoadedForCurrent ? detailState.detail : null;
  const balance = isLoadedForCurrent ? detailState.balance : null;

  const merged = detail || booking;
  const nights = nightsBetween(merged.checkInDate, merged.checkOutDate);
  const rooms = merged.rooms || booking.rooms || [];
  const checkInTime = merged.appliedPolicy?.checkInTime || CHECK_IN_TIME;
  const checkOutDeadline = merged.appliedPolicy?.checkOutDeadline || CHECK_OUT_DEADLINE;

  // Chỉ cho phép hiện nút Nhận phòng khi đã đến giờ nhận phòng và chưa quá ngày trả phòng
  // (đồng bộ với ManagerBookingsPage và ManagerBookingDetailPage).
  const now = new Date(nowMs);
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const currentDateTimeStr = `${todayStr}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const checkInStartStr = `${merged.checkInDate}T${checkInTime}`;
  const isCheckInTooEarly = currentDateTimeStr < checkInStartStr;
  const isCheckInExpired = todayStr >= merged.checkOutDate;
  const canCheckIn =
    merged.status === 'CONFIRMED' && !isCheckInTooEarly && !isCheckInExpired;
  const canCheckOut =
    merged.status === 'CHECKED_IN' && !isCheckInTooEarly;

  const totalRoomPrice = balance?.roomTotalPrice ?? merged.roomTotalPrice ?? 0;
  const usedServiceTotal = balance?.usedServiceTotal ?? 0;
  const lateCheckoutFee = balance?.lateCheckoutFee ?? merged.lateCheckoutFee ?? 0;
  const paidAmount = balance?.paidAmount ?? merged.paidAmount ?? null;
  const outstandingAmount = balance?.outstandingAmount ?? merged.outstandingAmount ?? null;

  const copyCode = () => {
    if (!merged.code) return;
    navigator.clipboard?.writeText(merged.code);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Xem nhanh đơn #${merged.code}`}
      onClick={onClose}
      className="fixed inset-0 z-[9990] flex justify-end bg-black/40 backdrop-blur-[1px]"
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl border-l border-[var(--color-border)]"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-lg font-extrabold text-[var(--color-ink)]">
                #{merged.code}
              </span>
              <button
                type="button"
                onClick={copyCode}
                title="Sao chép mã đơn"
                aria-label="Sao chép mã đơn"
                className="rounded-lg border border-[var(--color-border)] bg-white p-1 text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                {copiedCode ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
              <StatusBadge type="booking" status={merged.status} />
            </div>
            <p className="text-xs text-[var(--color-muted)]">
              Tạo lúc {formatDateTime(merged.createdAt)}
              {merged.source === 'MANAGER' ? ' · Đặt hộ tại quầy' : ' · Khách đặt trực tuyến'}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[var(--color-muted)] hover:bg-black/5 hover:text-[var(--color-ink)] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </header>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {/* Countdown nếu chờ cọc */}
          {merged.status === 'PENDING_DEPOSIT' && merged.holdExpiresAt && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950">
              <span>Giữ phòng đến <strong>{formatDateTime(merged.holdExpiresAt)}</strong></span>
              <HoldCountdown expiresAt={merged.holdExpiresAt} variant="pill" />
            </div>
          )}

          {/* Thông tin khách */}
          <section className="rounded-xl border border-[var(--color-border)] p-4 space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Khách lưu trú
            </h3>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-bold text-[var(--color-ink)]">
                  {merged.contactName || 'Chưa cập nhật tên'}
                </p>
                {merged.contactEmail && (
                  <p className="text-xs text-[var(--color-muted)] truncate">{merged.contactEmail}</p>
                )}
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)]">
                <Users className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                <span>{merged.guestCount} khách</span>
              </span>
            </div>

            {merged.contactPhone && (
              <a
                href={`tel:${merged.contactPhone}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-3 py-1.5 font-mono text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
              >
                <Phone className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                <span>{merged.contactPhone}</span>
              </a>
            )}
          </section>

          {/* Lịch lưu trú & phòng */}
          <section className="rounded-xl border border-[var(--color-border)] p-4 space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
              Lịch lưu trú & Phòng ({rooms.length} phòng)
            </h3>

            <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--color-surface-soft)] p-3">
              <div>
                <span className="text-[11px] text-[var(--color-muted)]">Nhận phòng</span>
                <p className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums text-[var(--color-ink)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  <span>{formatDate(merged.checkInDate)}</span>
                </p>
                <p className="text-[11px] text-[var(--color-muted)]">Từ {checkInTime}</p>
              </div>
              <div>
                <span className="text-[11px] text-[var(--color-muted)]">Trả phòng</span>
                <p className="mt-0.5 flex items-center gap-1.5 font-bold tabular-nums text-[var(--color-ink)]">
                  <Calendar className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                  <span>{formatDate(merged.checkOutDate)}</span>
                </p>
                <p className="text-[11px] text-[var(--color-muted)]">Trước {checkOutDeadline} · {nights} đêm</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {rooms.map((room) => (
                <span
                  key={room.roomId}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)]"
                >
                  <BedDouble className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                  <span>{room.roomName}</span>
                </span>
              ))}
            </div>
          </section>

          {/* Tài chính & Công nợ */}
          <section className="rounded-xl border border-[var(--color-border)] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                <Wallet className="h-3.5 w-3.5" />
                <span>Tài chính & Công nợ</span>
              </h3>
              {loadingExtra && (
                <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)]">
                  <LoaderCircle className="h-3 w-3 animate-spin" />
                  Đang cập nhật
                </span>
              )}
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Tiền phòng ({nights} đêm)</span>
                <span className="font-semibold tabular-nums text-[var(--color-ink)]">{formatVnd(totalRoomPrice)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[var(--color-muted)]">Tiền cọc quy định</span>
                <span className="font-semibold tabular-nums text-[var(--color-primary)]">
                  {formatVnd(merged.depositAmount)}
                </span>
              </div>
              {usedServiceTotal > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-muted)]">Dịch vụ đã sử dụng</span>
                  <span className="font-semibold tabular-nums text-[var(--color-ink)]">{formatVnd(usedServiceTotal)}</span>
                </div>
              )}
              {lateCheckoutFee > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--color-muted)]">Phụ thu trả muộn</span>
                  <span className="font-semibold tabular-nums text-[var(--color-warning)]">{formatVnd(lateCheckoutFee)}</span>
                </div>
              )}
              {paidAmount != null && (
                <div className="flex items-center justify-between border-t border-[var(--color-border)] pt-2">
                  <span className="text-[var(--color-muted)]">Đã thu</span>
                  <span className="font-semibold tabular-nums text-[var(--color-success)]">{formatVnd(paidAmount)}</span>
                </div>
              )}
              {outstandingAmount != null && (
                <div className="flex items-center justify-between text-sm">
                  <span className="font-bold text-[var(--color-ink)]">Còn phải thu</span>
                  <span className="font-bold tabular-nums text-[var(--color-ink)]">
                    {formatVnd(outstandingAmount)}
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Ghi chú */}
          {merged.note && (
            <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-3.5 text-xs">
              <p className="flex items-center gap-1.5 font-bold text-[var(--color-ink)]">
                <FileText className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                <span>Ghi chú đơn đặt</span>
              </p>
              <p className="mt-1 whitespace-pre-line leading-relaxed text-[var(--color-body)]">{merged.note}</p>
            </section>
          )}
        </div>

        {/* Sticky action footer */}
        <footer className="border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 space-y-2">
          {merged.status === 'PENDING_APPROVAL' && (
            <Link
              to={`/manager/bookings/${merged.id}`}
              state={{ initialTab: 'folio' }}
              onClick={onClose}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)]"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Đối chiếu & Duyệt cọc</span>
            </Link>
          )}

          {canCheckIn && (
            <Link
              to={`/manager/bookings/${merged.id}`}
              state={{ openCheckIn: true }}
              onClick={onClose}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <LogIn className="h-4 w-4" />
              <span>Nhận phòng</span>
            </Link>
          )}

          {merged.status === 'CONFIRMED' && !canCheckIn && (
            <p className="rounded-xl border border-[var(--color-border)] bg-white/80 px-3 py-2 text-center text-xs text-[var(--color-muted)]">
              {isCheckInTooEarly
                ? `Chưa đến giờ nhận phòng (mở từ ${checkInTime} ngày ${formatDate(merged.checkInDate)})`
                : 'Đã quá hạn nhận phòng của đơn đặt này'}
            </p>
          )}

          {canCheckOut && (
            <Link
              to={`/manager/bookings/${merged.id}/check-out`}
              onClick={onClose}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-indigo-700"
            >
              <LogOut className="h-4 w-4" />
              <span>Trả phòng & Quyết toán</span>
            </Link>
          )}

          <Link
            to={`/manager/bookings/${merged.id}`}
            onClick={onClose}
            className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)]"
          >
            <span>Mở toàn trang chi tiết đơn</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </footer>
      </aside>
    </div>,
    document.body
  );
}
