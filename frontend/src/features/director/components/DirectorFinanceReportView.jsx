import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  CreditCard,
  Filter,
  Info,
  Landmark,
  Receipt,
  Wallet,
  X,
} from 'lucide-react';
import { getDirectorReportFinanceApi } from '../api';
import { CARD_CLASS, DeltaBadge } from '../../manager/components/OperationsWidgets';
import {
  displayPeriod,
  getPresetRange,
  getPreviousPeriod,
  inclusiveDays,
} from '../../manager/utils/dateRange';
import { formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

const NUM_FORMAT = new Intl.NumberFormat('vi-VN');
const DEC_FORMAT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const PAYMENT_METHOD_META = {
  CASH: { label: 'Tiền mặt', icon: Banknote },
  BANK_TRANSFER: { label: 'Chuyển khoản', icon: Landmark },
  VNPAY: { label: 'VNPay', icon: CreditCard },
  CARD: { label: 'Thẻ', icon: CreditCard },
  OTHER: { label: 'Khác', icon: Wallet },
  UNSPECIFIED: { label: 'Chưa phân loại', icon: Wallet },
};

function formatSignedVnd(amount) {
  const value = Number(amount || 0);
  if (value > 0) return `+${formatVnd(value)}`;
  if (value < 0) return `-${formatVnd(Math.abs(value))}`;
  return formatVnd(0);
}

/**
 * Giao diện tab "Tài chính toàn công ty" (API-REPORT-DIR-02: GET /api/v1/director/reports/finance).
 * Hỗ trợ lọc theo kỳ thời gian, cơ sở homestayId và danh mục chi phí categoryId (khi xem 1 cơ sở),
 * kèm 3 bảng phân tích: theo homestay, theo danh mục chi phí và theo phương thức thu.
 */
export function DirectorFinanceReportView({
  reloadKey = 0,
  homestayOptions = [],
  onLoadingChange,
}) {
  const initialRange = useMemo(() => getPresetRange('month'), []);

  const [filters, setFilters] = useState(initialRange);
  const [appliedFilters, setAppliedFilters] = useState(initialRange);
  const [preset, setPreset] = useState('month');
  const [selectedHomestayId, setSelectedHomestayId] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [selectedCategoryName, setSelectedCategoryName] = useState('');

  const [report, setReport] = useState(null);
  const [prevReport, setPrevReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [localReload, setLocalReload] = useState(0);

  const prevRange = useMemo(
    () => getPreviousPeriod(appliedFilters.fromDate, appliedFilters.toDate),
    [appliedFilters.fromDate, appliedFilters.toDate]
  );

  useEffect(() => {
    onLoadingChange?.(loading);
  }, [loading, onLoadingChange]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchFinanceReport() {
      setLoading(true);
      setError('');

      try {
        const currentPromise = getDirectorReportFinanceApi({
          fromDate: appliedFilters.fromDate,
          toDate: appliedFilters.toDate,
          homestayId: selectedHomestayId || undefined,
          categoryId: selectedCategoryId || undefined,
          signal,
        });

        const prevPromise = prevRange
          ? getDirectorReportFinanceApi({
              fromDate: prevRange.fromDate,
              toDate: prevRange.toDate,
              homestayId: selectedHomestayId || undefined,
              categoryId: selectedCategoryId || undefined,
              signal,
            }).catch(() => null)
          : Promise.resolve(null);

        const [currentData, prevData] = await Promise.all([currentPromise, prevPromise]);
        if (!signal.aborted) {
          setReport(currentData);
          setPrevReport(prevData);
        }
      } catch (requestError) {
        if (!signal.aborted) {
          setError(getErrorMessage(requestError) || 'Không thể tải báo cáo tài chính toàn công ty.');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    fetchFinanceReport();
    return () => controller.abort();
  }, [appliedFilters, prevRange, selectedHomestayId, selectedCategoryId, reloadKey, localReload]);

  const choosePreset = (nextPreset) => {
    const nextRange = getPresetRange(nextPreset);
    setFilters(nextRange);
    setAppliedFilters(nextRange);
    setPreset(nextPreset);
    setError('');
  };

  const updateDate = (event) => {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
    setPreset('custom');
  };

  const applyDateFilters = (event) => {
    event.preventDefault();
    if (!filters.fromDate || !filters.toDate) {
      setError('Vui lòng chọn đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (filters.fromDate > filters.toDate) {
      setError('Ngày bắt đầu không được sau ngày kết thúc.');
      return;
    }
    setError('');
    setAppliedFilters({ ...filters });
  };

  /** Khi đổi homestayId phải xóa categoryId cũ vì mỗi cơ sở có danh mục chi phí riêng. */
  const handleHomestayChange = (nextHomestayId) => {
    setSelectedHomestayId(nextHomestayId);
    setSelectedCategoryId('');
    setSelectedCategoryName('');
  };

  /** Bấm vào 1 danh mục chi phí khi đang lọc 1 cơ sở để bật/tắt lọc categoryId. */
  const handleToggleCategory = (item) => {
    if (!item?.categoryId) return;
    const idStr = String(item.categoryId);
    if (selectedCategoryId === idStr) {
      setSelectedCategoryId('');
      setSelectedCategoryName('');
    } else {
      setSelectedCategoryId(idStr);
      setSelectedCategoryName(item.categoryName || '');
    }
  };

  // Biến dẫn xuất
  const effectiveFrom = report?.fromDate || appliedFilters.fromDate;
  const effectiveTo = report?.toDate || appliedFilters.toDate;
  const periodLabel = displayPeriod(effectiveFrom, effectiveTo);
  const prevPeriodLabel = prevRange ? displayPeriod(prevRange.fromDate, prevRange.toDate) : '';
  const days = inclusiveDays(effectiveFrom, effectiveTo);

  const revenue = report?.revenue ?? 0;
  const grossReceipts = report?.grossReceipts ?? 0;
  const depositReceipts = report?.depositReceipts ?? 0;
  const settlementReceipts = report?.settlementReceipts ?? 0;
  const refunds = report?.refunds ?? 0;
  const expense = report?.expense ?? 0;
  const profit = report?.profit ?? 0;
  const profitMarginPercent = report?.profitMarginPercent ?? 0;
  const expenseRatio = revenue > 0 ? (expense / revenue) * 100 : null;

  const byHomestay = useMemo(() => report?.byHomestay ?? [], [report]);
  const expensesByCategory = useMemo(() => report?.expensesByCategory ?? [], [report]);
  const receiptsByPaymentMethod = useMemo(() => report?.receiptsByPaymentMethod ?? [], [report]);

  const selectedHomestayObj = useMemo(() => {
    if (!selectedHomestayId) return null;
    const numericId = Number(selectedHomestayId);
    return (
      homestayOptions.find((h) => Number(h.id) === numericId) ||
      byHomestay.find((h) => Number(h.homestayId) === numericId) ||
      null
    );
  }, [selectedHomestayId, homestayOptions, byHomestay]);

  const hasAnyActivity = Boolean(
    report && (report.receiptCount > 0 || report.refundCount > 0 || report.expenseCount > 0)
  );

  return (
    <div className="space-y-5">
      {/* ── Thanh bộ lọc kỳ & cơ sở ── */}
      <section className={`${CARD_CLASS} px-4 py-3.5 sm:px-5 space-y-3`} aria-label="Bộ lọc báo cáo tài chính toàn công ty">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn nhanh kỳ báo cáo">
            {[
              ['today', 'Hôm nay'],
              ['week', 'Tuần này'],
              ['month', 'Tháng này'],
              ['lastMonth', 'Tháng trước'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => choosePreset(value)}
                disabled={loading}
                aria-pressed={preset === value}
                className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                  preset === value
                    ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                    : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-body)]">
              <Filter className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
              <span className="sr-only">Lọc theo cơ sở homestay</span>
              <select
                value={selectedHomestayId}
                onChange={(e) => handleHomestayChange(e.target.value)}
                disabled={loading}
                aria-label="Lọc theo cơ sở homestay"
                className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60 cursor-pointer"
              >
                <option value="">Tất cả cơ sở ({homestayOptions.length || byHomestay.length || 0})</option>
                {homestayOptions.map((hs) => (
                  <option key={hs.id} value={String(hs.id)}>
                    {hs.name} {hs.status === 'INACTIVE' ? '(Tạm ngừng)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <form onSubmit={applyDateFilters} className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center text-xs font-semibold text-[var(--color-body)]">
                <span className="sr-only">Từ ngày</span>
                <input
                  type="date"
                  name="fromDate"
                  value={filters.fromDate}
                  onChange={updateDate}
                  disabled={loading}
                  className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60"
                />
              </label>
              <span className="text-xs text-[var(--color-muted)]" aria-hidden="true">→</span>
              <label className="inline-flex items-center text-xs font-semibold text-[var(--color-body)]">
                <span className="sr-only">Đến ngày</span>
                <input
                  type="date"
                  name="toDate"
                  value={filters.toDate}
                  onChange={updateDate}
                  disabled={loading}
                  className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60"
                />
              </label>
              <button
                type="submit"
                disabled={loading}
                className="min-h-9 rounded-xl bg-[var(--color-ink)] px-4 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50 cursor-pointer"
              >
                Áp dụng
              </button>
            </form>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-xs text-[var(--color-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Kỳ đang xem: <strong className="font-semibold text-[var(--color-ink)]">{periodLabel}</strong>
              {' '}({days} ngày)
              {prevPeriodLabel && (
                <>
                  {' '}· So sánh với <span className="font-medium text-[var(--color-body)]">{prevPeriodLabel}</span>
                </>
              )}
            </span>

            {selectedHomestayId && (
              <button
                type="button"
                onClick={() => handleHomestayChange('')}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--color-primary-disabled)] bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)] hover:opacity-90 cursor-pointer"
              >
                <span>Cơ sở: {selectedHomestayObj?.name || `#${selectedHomestayId}`}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {selectedCategoryId && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategoryId('');
                  setSelectedCategoryName('');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
              >
                <span>Danh mục chi: {selectedCategoryName || `#${selectedCategoryId}`}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="hidden sm:inline">
            Thực thu (payments CONFIRMED giờ VN) · Chi phí hiệu lực (expenses chưa hủy).
          </span>
        </div>

        {selectedCategoryId && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Đang lọc chi phí theo riêng danh mục <strong>{selectedCategoryName || `#${selectedCategoryId}`}</strong> —
              tiền thực thu vẫn tính toàn kỳ của phạm vi cơ sở nên chỉ số lợi nhuận chỉ phản ánh phần chi phí thuộc danh mục này.
            </span>
          </div>
        )}
      </section>

      {/* ── Banner lỗi ── */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setLocalReload((v) => v + 1)}
            className="font-semibold underline cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── Hàng 1: 3 thẻ KPI tài chính chính (Thực thu ròng / Chi phí vận hành / Lợi nhuận ròng) ── */}
      <section aria-labelledby="director-finance-kpi-heading" className="grid gap-4 md:grid-cols-3">
        <h2 id="director-finance-kpi-heading" className="sr-only">
          Tổng hợp thực thu, chi phí và lợi nhuận toàn công ty
        </h2>

        {/* KPI 1: Tiền thực thu ròng */}
        <article className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Tiền thực thu ròng</p>
              {loading ? (
                <div className="mt-2 h-8 w-36 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 whitespace-nowrap text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {formatVnd(revenue)}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-success-soft)] text-[var(--color-success)]">
              <ArrowDownLeft className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              Thu gộp {formatVnd(grossReceipts)}
              {refunds > 0 ? ` · Hoàn -${formatVnd(refunds)}` : ''}
            </span>
            {!loading && <DeltaBadge current={revenue} previous={prevReport?.revenue} mode="currency" />}
          </div>
        </article>

        {/* KPI 2: Chi phí vận hành */}
        <article className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Chi phí vận hành</p>
              {loading ? (
                <div className="mt-2 h-8 w-36 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 whitespace-nowrap text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {formatVnd(expense)}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-surface-soft)] text-[var(--color-body)]">
              <ArrowUpRight className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              {NUM_FORMAT.format(report?.expenseCount ?? 0)} khoản chi hiệu lực
              {expenseRatio !== null ? ` · ${DEC_FORMAT.format(expenseRatio)}% thực thu` : ''}
            </span>
            {!loading && (
              <DeltaBadge current={expense} previous={prevReport?.expense} mode="currency" invertTone />
            )}
          </div>
        </article>

        {/* KPI 3: Lợi nhuận ròng */}
        <article className={`${CARD_CLASS} flex flex-col justify-between border-[var(--color-border-strong)] p-5`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Lợi nhuận ròng</p>
              {loading ? (
                <div className="mt-2 h-8 w-36 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p
                  className={`mt-1.5 whitespace-nowrap text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums ${
                    profit > 0
                      ? 'text-[var(--color-success)]'
                      : profit < 0
                        ? 'text-[var(--color-danger)]'
                        : 'text-[var(--color-ink)]'
                  }`}
                >
                  {formatSignedVnd(profit)}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-ink)] text-white">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              {revenue > 0
                ? `Biên lợi nhuận: ${DEC_FORMAT.format(profitMarginPercent)}%`
                : 'Thực thu ròng − Chi phí vận hành'}
            </span>
            {!loading && <DeltaBadge current={profit} previous={prevReport?.profit} mode="currency" />}
          </div>
        </article>
      </section>

      {/* ── Hàng 2: Cơ cấu dòng thu đã xác nhận ── */}
      <section aria-labelledby="director-receipt-structure-heading" className={`${CARD_CLASS} p-5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="director-receipt-structure-heading" className="text-sm font-bold text-[var(--color-ink)]">
            Cơ cấu dòng thu đã xác nhận ({NUM_FORMAT.format(report?.receiptCount ?? 0)} lượt thu)
          </h2>
          <span className="text-xs text-[var(--color-muted)]">
            Tính theo thời điểm xác nhận giao dịch (CONFIRMED) giờ Việt Nam GMT+7.
          </span>
        </div>

        <div className="mt-3.5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-3">
            <p className="text-xs text-[var(--color-muted)]">Tiền đặt cọc (DEPOSIT)</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-[var(--color-ink)]">
              {loading ? '—' : formatVnd(depositReceipts)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-3">
            <p className="text-xs text-[var(--color-muted)]">Thanh toán trả phòng / bổ sung (PAYMENT)</p>
            <p className="mt-1 text-lg font-bold tabular-nums text-[var(--color-ink)]">
              {loading ? '—' : formatVnd(settlementReceipts)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-3">
            <p className="text-xs text-[var(--color-muted)]">
              Hoàn tiền cọc cho khách ({NUM_FORMAT.format(report?.refundCount ?? 0)} lượt)
            </p>
            <p
              className={`mt-1 text-lg font-bold tabular-nums ${
                refunds > 0 ? 'text-[var(--color-danger)]' : 'text-[var(--color-ink)]'
              }`}
            >
              {loading ? '—' : refunds > 0 ? `-${formatVnd(refunds)}` : formatVnd(0)}
            </p>
          </div>
        </div>
      </section>

      {/* ── Hàng 3: Bảng đối chiếu Tài chính theo từng cơ sở homestay (byHomestay) ── */}
      <section className={`${CARD_CLASS} overflow-hidden`} aria-labelledby="director-finance-by-homestay-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-5 py-4">
          <div>
            <h2 id="director-finance-by-homestay-heading" className="text-base font-bold text-[var(--color-ink)]">
              Kết quả tài chính theo từng cơ sở
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Sắp xếp theo lợi nhuận ròng giảm dần; khớp trực tiếp với báo cáo tài chính của từng Quản lý cơ sở.
            </p>
          </div>
          {selectedHomestayId && (
            <button
              type="button"
              onClick={() => handleHomestayChange('')}
              className="inline-flex min-h-8 items-center rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
            >
              Xem tất cả cơ sở
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
            ))}
          </div>
        ) : byHomestay.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[var(--color-muted)]">
            Chưa có cơ sở homestay nào trong hệ thống.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                  <th className="py-3 pl-5 pr-3">Cơ sở homestay</th>
                  <th className="py-3 px-3 text-right">Thu gộp</th>
                  <th className="py-3 px-3 text-right">Hoàn tiền</th>
                  <th className="py-3 px-3 text-right">Thực thu ròng</th>
                  <th className="py-3 px-3 text-right">Chi phí</th>
                  <th className="py-3 px-3 text-right">Lợi nhuận ròng</th>
                  <th className="py-3 px-3 text-right">Biên LN</th>
                  <th className="py-3 pl-3 pr-5 text-right">Phạm vi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {byHomestay.map((item) => {
                  const isActive = item.status === 'ACTIVE';
                  const isFocused = String(item.homestayId) === selectedHomestayId;
                  return (
                    <tr
                      key={item.homestayId}
                      className={`transition hover:bg-[var(--color-surface-soft)]/50 ${
                        isFocused ? 'bg-[var(--color-primary-soft)]/30' : 'bg-white'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-[var(--color-ink)]">{item.name}</span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                              isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-gray-200 bg-gray-100 text-gray-600'
                            }`}
                          >
                            {isActive ? 'Hoạt động' : 'Tạm ngừng'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-[var(--color-ink)] tabular-nums">
                        {formatVnd(item.grossReceipts)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-[var(--color-muted)] tabular-nums">
                        {item.refunds > 0 ? `-${formatVnd(item.refunds)}` : '0 ₫'}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-[var(--color-ink)] tabular-nums">
                        {formatVnd(item.revenue)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-medium text-[var(--color-body)] tabular-nums">
                        {formatVnd(item.expense)}
                      </td>
                      <td
                        className={`py-3.5 px-3 text-right font-extrabold tabular-nums ${
                          item.profit > 0
                            ? 'text-[var(--color-success)]'
                            : item.profit < 0
                              ? 'text-[var(--color-danger)]'
                              : 'text-[var(--color-ink)]'
                        }`}
                      >
                        {formatSignedVnd(item.profit)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                            item.revenue <= 0
                              ? 'border-gray-200 bg-gray-50 text-gray-600'
                              : item.profitMarginPercent >= 40
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : item.profitMarginPercent >= 0
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-rose-200 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {item.revenue > 0 ? `${DEC_FORMAT.format(item.profitMarginPercent)}%` : '—'}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            handleHomestayChange(isFocused ? '' : String(item.homestayId))
                          }
                          className={`inline-flex min-h-8 items-center rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${
                            isFocused
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                              : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:border-[var(--color-ink)] hover:text-[var(--color-ink)]'
                          }`}
                        >
                          {isFocused ? 'Bỏ lọc' : 'Xem riêng'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              {byHomestay.length > 1 && report && (
                <tfoot>
                  <tr className="border-t-2 border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 font-bold text-[var(--color-ink)] tabular-nums">
                    <td className="py-3 pl-5 pr-3 text-sm">
                      Tổng toàn công ty ({NUM_FORMAT.format(byHomestay.length)} cơ sở)
                    </td>
                    <td className="py-3 px-3 text-right">{formatVnd(grossReceipts)}</td>
                    <td className="py-3 px-3 text-right">
                      {refunds > 0 ? `-${formatVnd(refunds)}` : '0 ₫'}
                    </td>
                    <td className="py-3 px-3 text-right">{formatVnd(revenue)}</td>
                    <td className="py-3 px-3 text-right">{formatVnd(expense)}</td>
                    <td
                      className={`py-3 px-3 text-right ${
                        profit > 0
                          ? 'text-[var(--color-success)]'
                          : profit < 0
                            ? 'text-[var(--color-danger)]'
                            : 'text-[var(--color-ink)]'
                      }`}
                    >
                      {formatSignedVnd(profit)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {revenue > 0 ? `${DEC_FORMAT.format(profitMarginPercent)}%` : '—'}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right text-[11px] text-[var(--color-muted)]">
                      100%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </section>

      {/* ── Hàng 4: Dòng thu theo kênh thanh toán (7 cột) + Chi phí theo danh mục (5 cột) ── */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Cột trái: Dòng thu theo phương thức thanh toán */}
        <section
          aria-labelledby="director-receipt-method-heading"
          className={`${CARD_CLASS} flex flex-col p-5 sm:p-6 xl:col-span-7`}
        >
          <div className="pb-4 border-b border-[var(--color-border)]">
            <h2 id="director-receipt-method-heading" className="text-base font-bold text-[var(--color-ink)]">
              Dòng thu theo phương thức thanh toán
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Đối soát tiền vào/hoàn ra qua Tiền mặt, Chuyển khoản ngân hàng và cổng VNPay.
            </p>
          </div>

          <div className="mt-4 flex-1 overflow-x-auto">
            {loading ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-11 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
                ))}
              </div>
            ) : receiptsByPaymentMethod.length === 0 ? (
              <p className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-8 text-center text-xs text-[var(--color-muted)]">
                Chưa có giao dịch thu hoặc hoàn tiền đã xác nhận trong kỳ này.
              </p>
            ) : (
              <table className="w-full min-w-[480px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                    <th className="py-2.5 pr-3">Kênh thanh toán</th>
                    <th className="py-2.5 px-2 text-right">Thu gộp</th>
                    <th className="py-2.5 px-2 text-right">Hoàn tiền</th>
                    <th className="py-2.5 pl-2 text-right">Thực thu ròng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {receiptsByPaymentMethod.map((row) => {
                    const meta = PAYMENT_METHOD_META[row.paymentMethod] || PAYMENT_METHOD_META.OTHER;
                    const Icon = meta.icon;
                    return (
                      <tr key={row.paymentMethod} className="bg-white">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2">
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--color-surface-soft)] text-[var(--color-body)]">
                              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                            <div>
                              <p className="font-semibold text-[var(--color-ink)]">{meta.label}</p>
                              <p className="text-[11px] text-[var(--color-muted)] tabular-nums">
                                {NUM_FORMAT.format(row.receiptCount)} lượt thu
                                {row.refundCount > 0 ? ` · ${NUM_FORMAT.format(row.refundCount)} lượt hoàn` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-right font-medium tabular-nums text-[var(--color-ink)]">
                          {formatVnd(row.grossReceipts)}
                        </td>
                        <td className="py-3 px-2 text-right font-medium tabular-nums text-[var(--color-muted)]">
                          {row.refunds > 0 ? `-${formatVnd(row.refunds)}` : '0 ₫'}
                        </td>
                        <td
                          className={`py-3 pl-2 text-right font-bold tabular-nums ${
                            row.netRevenue > 0
                              ? 'text-[var(--color-success)]'
                              : row.netRevenue < 0
                                ? 'text-[var(--color-danger)]'
                                : 'text-[var(--color-ink)]'
                          }`}
                        >
                          {formatVnd(row.netRevenue)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[var(--color-border)] font-bold text-[var(--color-ink)]">
                    <td className="pt-3 pr-3">Tổng cộng</td>
                    <td className="pt-3 px-2 text-right tabular-nums">{formatVnd(grossReceipts)}</td>
                    <td className="pt-3 px-2 text-right tabular-nums">
                      {refunds > 0 ? `-${formatVnd(refunds)}` : '0 ₫'}
                    </td>
                    <td className="pt-3 pl-2 text-right tabular-nums">{formatVnd(revenue)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </section>

        {/* Cột phải: Chi phí theo danh mục */}
        <section
          aria-labelledby="director-expense-category-heading"
          className={`${CARD_CLASS} flex flex-col p-5 sm:p-6 xl:col-span-5`}
        >
          <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--color-border)]">
            <div>
              <h2 id="director-expense-category-heading" className="text-base font-bold text-[var(--color-ink)]">
                Chi phí theo danh mục
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                {selectedHomestayId
                  ? 'Bấm vào một danh mục để lọc sâu riêng danh mục đó.'
                  : 'Tự động gộp các danh mục trùng tên giữa các cơ sở homestay.'}
              </p>
            </div>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--color-surface-soft)] text-[var(--color-body)]">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-3 flex justify-end">
            <Link
              to={`/director/expenses?${new URLSearchParams({
                ...(appliedFilters.fromDate ? { fromDate: appliedFilters.fromDate } : {}),
                ...(appliedFilters.toDate ? { toDate: appliedFilters.toDate } : {}),
                ...(selectedHomestayId ? { homestayId: selectedHomestayId } : {}),
                ...(selectedCategoryId ? { categoryId: selectedCategoryId } : {}),
              }).toString()}`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
            >
              <span>Kiểm toán chi tiết phiếu chi</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-3 flex-1">
            {loading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
                ))}
              </div>
            ) : expensesByCategory.length === 0 ? (
              <p className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-8 text-center text-xs text-[var(--color-muted)]">
                Không có khoản chi phí hiệu lực nào trong kỳ này.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {expensesByCategory.map((item, idx) => {
                  const pct = expense > 0 ? (item.totalAmount / expense) * 100 : 0;
                  const canFilterByCategory = Boolean(item.categoryId);
                  const isSelected = Boolean(
                    item.categoryId && String(item.categoryId) === selectedCategoryId
                  );
                  const RowTag = canFilterByCategory ? 'button' : 'div';

                  return (
                    <li key={item.categoryId ?? `${item.categoryName}-${idx}`}>
                      <RowTag
                        type={canFilterByCategory ? 'button' : undefined}
                        onClick={canFilterByCategory ? () => handleToggleCategory(item) : undefined}
                        className={`w-full rounded-xl border p-3 text-left transition ${
                          isSelected
                            ? 'border-amber-300 bg-amber-50/60 ring-1 ring-amber-300'
                            : 'border-[var(--color-border)] bg-white'
                        } ${canFilterByCategory ? 'hover:border-[var(--color-border-strong)] cursor-pointer' : ''}`}
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-[var(--color-ink)]">
                            {item.categoryName}
                          </span>
                          <span className="shrink-0 font-bold tabular-nums text-[var(--color-ink)]">
                            {formatVnd(item.totalAmount)}
                          </span>
                        </div>
                        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-soft)]">
                          <div
                            className="h-full rounded-full bg-[var(--color-ink)] transition-all"
                            style={{ width: `${Math.min(Math.max(pct, 2), 100)}%` }}
                          />
                        </div>
                        <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--color-muted)] tabular-nums">
                          <span>{NUM_FORMAT.format(item.expenseCount)} khoản chi</span>
                          <span>{DEC_FORMAT.format(pct)}%</span>
                        </div>
                      </RowTag>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* Trạng thái rỗng toàn kỳ */}
      {!loading && report && !hasAnyActivity && !error && (
        <p
          role="status"
          className={`${CARD_CLASS} px-5 py-6 text-center text-sm text-[var(--color-muted)]`}
        >
          Chưa có giao dịch thu hoặc khoản chi nào phát sinh trong kỳ {periodLabel}.
        </p>
      )}
    </div>
  );
}

export default DirectorFinanceReportView;
