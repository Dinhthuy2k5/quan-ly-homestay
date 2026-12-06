import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  LoaderCircle,
  X,
} from 'lucide-react';
import { extendManagerStayApi, previewManagerExtendStayApi } from '../api';
import { formatDate, formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

function formatLocalIsoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysToIso(isoDate, days) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return formatLocalIsoDate(dt);
}

/**
 * Nội dung modal được mount mới mỗi lần mở để tránh cần đồng bộ state trong useEffect.
 */
function ExtendStayModalContent({ booking, onClose, onExtended }) {
  const [todayIso] = useState(() => formatLocalIsoDate(new Date()));

  const baseDate = useMemo(() => {
    const oldCheckOut = booking?.checkOutDate || todayIso;
    return oldCheckOut > todayIso ? oldCheckOut : todayIso;
  }, [booking?.checkOutDate, todayIso]);

  const minNewCheckOutDate = useMemo(() => addDaysToIso(baseDate, 1), [baseDate]);

  const [newCheckOutDate, setNewCheckOutDate] = useState(minNewCheckOutDate);
  const [note, setNote] = useState('');
  const [previewState, setPreviewState] = useState({
    date: null,
    data: null,
    error: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const dateValidationError =
    !newCheckOutDate || newCheckOutDate < minNewCheckOutDate
      ? `Ngày trả phòng mới phải từ ${formatDate(minNewCheckOutDate)} trở đi.`
      : '';

  // Gọi API extend-preview khi ngày trả phòng mới hợp lệ thay đổi
  useEffect(() => {
    if (!booking?.id || !newCheckOutDate || dateValidationError) return undefined;

    const controller = new AbortController();
    previewManagerExtendStayApi(booking.id, newCheckOutDate, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setPreviewState({ date: newCheckOutDate, data, error: '' });
        }
      })
      .catch((err) => {
        if (controller.signal.aborted || err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        setPreviewState({
          date: newCheckOutDate,
          data: null,
          error: getErrorMessage(err) || 'Không thể kiểm tra phòng trống để gia hạn.',
        });
      });

    return () => controller.abort();
  }, [booking?.id, newCheckOutDate, dateValidationError]);

  const previewLoading = Boolean(!dateValidationError && previewState.date !== newCheckOutDate);
  const preview = previewLoading || dateValidationError ? null : previewState.data;
  const previewError = dateValidationError || (previewLoading ? '' : previewState.error);

  const handleDateChange = (nextDate) => {
    setNewCheckOutDate(nextDate);
    setSubmitError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!preview?.available || previewLoading || submitting) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await extendManagerStayApi(booking.id, {
        newCheckOutDate,
        note: note.trim() || null,
      });
      onExtended?.(result);
    } catch (err) {
      setSubmitError(getErrorMessage(err) || 'Không thể gia hạn lưu trú. Vui lòng kiểm tra lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickOptions = [1, 2, 3].map((delta) => ({
    label: `+${delta} đêm`,
    date: addDaysToIso(baseDate, delta),
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extend-stay-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <CalendarPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 id="extend-stay-modal-title" className="text-base font-bold text-[var(--color-ink)]">
                Gia hạn lưu trú · #{booking.code}
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Lịch hiện tại: {formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-lg p-1.5 text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
            aria-label="Đóng hộp thoại gia hạn lưu trú"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form id="extend-stay-form" onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Chọn ngày trả phòng mới */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="extendNewCheckOutDate" className="text-sm font-bold text-[var(--color-ink)]">
                Ngày trả phòng mới <span className="text-[var(--color-danger)]">*</span>
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickOptions.map((opt) => {
                  const active = newCheckOutDate === opt.date;
                  return (
                    <button
                      key={opt.date}
                      type="button"
                      onClick={() => handleDateChange(opt.date)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:border-[var(--color-ink)]'
                      }`}
                    >
                      {opt.label} ({formatDate(opt.date)})
                    </button>
                  );
                })}
              </div>
            </div>

            <input
              id="extendNewCheckOutDate"
              type="date"
              min={minNewCheckOutDate}
              value={newCheckOutDate}
              onChange={(e) => handleDateChange(e.target.value)}
              required
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-sm font-semibold text-[var(--color-ink)] outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
            />
          </div>

          {/* Khu vực kết quả xem trước */}
          {previewLoading ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-4 py-5 text-sm text-[var(--color-muted)]">
              <LoaderCircle className="h-4 w-4 animate-spin text-indigo-600" />
              <span>Đang kiểm tra lịch phòng trống và tính giá các đêm phát sinh...</span>
            </div>
          ) : previewError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{previewError}</span>
            </div>
          ) : preview && !preview.available ? (
            <div
              role="alert"
              className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs text-rose-900"
            >
              <div className="flex items-center gap-2 font-bold text-rose-800">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>Không thể gia hạn đến {formatDate(preview.newCheckOutDate)} do trùng lịch phòng</span>
              </div>
              <ul className="list-disc space-y-1 pl-5 text-rose-800">
                {(preview.conflicts || []).map((msg, idx) => (
                  <li key={`${idx}-${msg}`}>{msg}</li>
                ))}
              </ul>
            </div>
          ) : preview && preview.available ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <p className="font-bold text-emerald-950">
                    Còn trống {preview.addedNights} đêm ({formatDate(preview.oldCheckOutDate)} → {formatDate(preview.newCheckOutDate)})
                  </p>
                  <p className="mt-0.5 text-emerald-800">
                    Các đêm đã lưu trú trước đó giữ nguyên đơn giá gốc. Tiền đặt cọc không thay đổi; phần phát sinh sẽ được quyết toán khi khách trả phòng.
                  </p>
                </div>
              </div>

              {/* Bảng chi tiết các đêm cộng thêm */}
              {Array.isArray(preview.addedNightBreakdown) && preview.addedNightBreakdown.length > 0 && (
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)] text-[var(--color-muted)]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-semibold">Phòng</th>
                          <th className="px-3.5 py-2.5 font-semibold">Đêm cộng thêm</th>
                          <th className="px-3.5 py-2.5 font-semibold">Quy tắc giá</th>
                          <th className="px-3.5 py-2.5 text-right font-semibold">Đơn giá</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)] bg-white">
                        {preview.addedNightBreakdown.map((item) => (
                          <tr key={`${item.roomId}-${item.stayDate}`}>
                            <td className="px-3.5 py-2 font-semibold text-[var(--color-ink)]">
                              {item.roomName || `Phòng #${item.roomId}`}
                            </td>
                            <td className="px-3.5 py-2 tabular-nums text-[var(--color-body)]">
                              {formatDate(item.stayDate)}
                            </td>
                            <td className="px-3.5 py-2 text-[var(--color-muted)]">
                              {item.appliedRuleName || 'Giá cơ bản'}
                            </td>
                            <td className="px-3.5 py-2 text-right font-bold tabular-nums text-[var(--color-ink)]">
                              {formatVnd(item.nightlyPrice)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Tóm tắt tài chính sau gia hạn */}
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-medium text-[var(--color-muted)]">Tiền phòng phát sinh</p>
                  <p className="mt-0.5 text-base font-extrabold tabular-nums text-indigo-700">
                    +{formatVnd(preview.addedRoomPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--color-muted)]">
                    Tổng tiền phòng mới ({preview.totalNightsAfterExtend} đêm)
                  </p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[var(--color-ink)]">
                    {formatVnd(preview.newRoomTotalPrice)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-[var(--color-muted)]">Công nợ dự kiến mới</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[var(--color-ink)]">
                    {formatVnd(preview.newOutstandingAmount)}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          {/* Ghi chú gia hạn */}
          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="extendStayNote" className="text-xs font-bold text-[var(--color-ink)]">
                Ghi chú gia hạn
              </label>
              <span className="text-[11px] text-[var(--color-muted)]">Tùy chọn</span>
            </div>
            <textarea
              id="extendStayNote"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Khách xin ở thêm 1 đêm do thay đổi lịch trình..."
              className="mt-1.5 w-full rounded-xl border border-[var(--color-border)] bg-white p-3 text-sm text-[var(--color-ink)] placeholder-[var(--color-muted)] outline-none transition focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/15"
            />
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </form>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="rounded-xl border border-[var(--color-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="submit"
            form="extend-stay-form"
            disabled={!preview?.available || previewLoading || submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700 disabled:pointer-events-none disabled:opacity-45 cursor-pointer"
          >
            {submitting ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                <span>Đang gia hạn...</span>
              </>
            ) : (
              <>
                <CalendarPlus className="h-4 w-4" />
                <span>Xác nhận gia hạn lưu trú</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Modal gia hạn lưu trú cho đơn đang CHECKED_IN (API-MGR-STAY-03).
 */
export default function ExtendStayModal({ open, booking, onClose, onExtended }) {
  if (!open || !booking) return null;
  return (
    <ExtendStayModalContent
      key={`${booking.id}-${booking.checkOutDate}`}
      booking={booking}
      onClose={onClose}
      onExtended={onExtended}
    />
  );
}
