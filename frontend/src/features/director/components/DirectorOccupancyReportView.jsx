import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CircleDollarSign,
  Filter,
  Info,
  Layers,
  MapPin,
  Moon,
  PieChart,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { getDirectorReportOccupancyApi } from '../api';
import { CARD_CLASS, DeltaBadge } from '../../manager/components/OperationsWidgets';
import {
  displayPeriod,
  getPresetRange,
  getPreviousPeriod,
  inclusiveDays,
} from '../../manager/utils/dateRange';
import { formatDate, formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

const NUM_FORMAT = new Intl.NumberFormat('vi-VN');
const DEC_FORMAT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function shortDayMonth(isoDate) {
  if (!isoDate || isoDate.length < 10) return '';
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;
}

function isWeekend(isoDate) {
  if (!isoDate) return false;
  const [y, m, d] = isoDate.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return dow === 0 || dow === 6;
}

/**
 * Giao diện tab "Công suất toàn công ty" (API-REPORT-DIR-03: GET /api/v1/director/reports/occupancy).
 * Hiển thị:
 * - 4 KPI điều hành chuỗi (OCC %, Đêm-phòng khai thác, ADR, RevPAR) kèm so sánh kỳ liền trước
 * - Biểu đồ cột biến động công suất theo từng ngày (nhấn mạnh cuối tuần T7/CN & ngày cao điểm)
 * - Bảng công suất theo hạng phòng (toàn chuỗi hoặc lọc sâu từng hạng phòng khi xem 1 cơ sở)
 * - Bảng đối chiếu công suất & hiệu suất khai thác theo từng cơ sở homestay
 */
export function DirectorOccupancyReportView({
  reloadKey = 0,
  homestayOptions = [],
  onLoadingChange,
}) {
  const initialRange = useMemo(() => getPresetRange('month'), []);

  const [filters, setFilters] = useState(initialRange);
  const [appliedFilters, setAppliedFilters] = useState(initialRange);
  const [preset, setPreset] = useState('month');
  const [selectedHomestayId, setSelectedHomestayId] = useState('');
  const [selectedRoomTypeId, setSelectedRoomTypeId] = useState('');
  const [selectedRoomTypeName, setSelectedRoomTypeName] = useState('');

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

    async function fetchOccupancyReport() {
      setLoading(true);
      setError('');

      try {
        const currentPromise = getDirectorReportOccupancyApi({
          fromDate: appliedFilters.fromDate,
          toDate: appliedFilters.toDate,
          homestayId: selectedHomestayId || undefined,
          roomTypeId: selectedRoomTypeId || undefined,
          signal,
        });

        const prevPromise = prevRange
          ? getDirectorReportOccupancyApi({
              fromDate: prevRange.fromDate,
              toDate: prevRange.toDate,
              homestayId: selectedHomestayId || undefined,
              roomTypeId: selectedRoomTypeId || undefined,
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
          setError(getErrorMessage(requestError) || 'Không thể tải báo cáo công suất toàn công ty.');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    fetchOccupancyReport();
    return () => controller.abort();
  }, [appliedFilters, prevRange, selectedHomestayId, selectedRoomTypeId, reloadKey, localReload]);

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

  /** Khi đổi cơ sở phải xóa bộ lọc roomTypeId cũ vì mỗi cơ sở có bộ hạng phòng riêng. */
  const handleHomestayChange = (nextHomestayId) => {
    setSelectedHomestayId(nextHomestayId);
    setSelectedRoomTypeId('');
    setSelectedRoomTypeName('');
  };

  /** Bật/tắt lọc theo một hạng phòng cụ thể (chỉ khả dụng khi item có roomTypeId). */
  const handleToggleRoomType = (item) => {
    if (!item?.roomTypeId) return;
    const idStr = String(item.roomTypeId);
    if (selectedRoomTypeId === idStr) {
      setSelectedRoomTypeId('');
      setSelectedRoomTypeName('');
    } else {
      setSelectedRoomTypeId(idStr);
      setSelectedRoomTypeName(item.roomTypeName || '');
    }
  };

  // Biến dẫn xuất
  const effectiveFrom = report?.fromDate || appliedFilters.fromDate;
  const effectiveTo = report?.toDate || appliedFilters.toDate;
  const periodLabel = displayPeriod(effectiveFrom, effectiveTo);
  const prevPeriodLabel = prevRange ? displayPeriod(prevRange.fromDate, prevRange.toDate) : '';
  const days = report?.periodDays ?? inclusiveDays(effectiveFrom, effectiveTo);

  const activeRooms = report?.activeRooms ?? 0;
  const totalRooms = report?.totalRooms ?? 0;
  const capacityRoomNights = report?.capacityRoomNights ?? 0;
  const occupiedRoomNights = report?.occupiedRoomNights ?? 0;
  const vacantRoomNights = report?.vacantRoomNights ?? 0;
  const occupancyRate = report?.occupancyRate ?? 0;
  const bookedRoomValue = report?.bookedRoomValue ?? 0;
  const adr = report?.adr ?? 0;
  const revPar = report?.revPar ?? 0;

  const byHomestay = useMemo(() => report?.byHomestay ?? [], [report]);
  const byRoomType = useMemo(() => report?.byRoomType ?? [], [report]);
  const byDate = useMemo(() => report?.byDate ?? [], [report]);

  const peakDay = useMemo(() => {
    if (byDate.length === 0) return null;
    return byDate.reduce(
      (best, cur) => (cur.occupiedRooms > (best?.occupiedRooms ?? -1) ? cur : best),
      null
    );
  }, [byDate]);

  const weekendSummary = useMemo(() => {
    let weekendSum = 0;
    let weekendCount = 0;
    let weekdaySum = 0;
    let weekdayCount = 0;
    for (const item of byDate) {
      if (isWeekend(item.stayDate)) {
        weekendSum += Number(item.occupancyRate || 0);
        weekendCount += 1;
      } else {
        weekdaySum += Number(item.occupancyRate || 0);
        weekdayCount += 1;
      }
    }
    return {
      weekendAvg: weekendCount > 0 ? Math.round((weekendSum / weekendCount) * 10) / 10 : null,
      weekdayAvg: weekdayCount > 0 ? Math.round((weekdaySum / weekdayCount) * 10) / 10 : null,
    };
  }, [byDate]);

  const selectedHomestayObj = useMemo(() => {
    if (!selectedHomestayId) return null;
    const numericId = Number(selectedHomestayId);
    return (
      homestayOptions.find((h) => Number(h.id) === numericId) ||
      byHomestay.find((h) => Number(h.homestayId) === numericId) ||
      null
    );
  }, [selectedHomestayId, homestayOptions, byHomestay]);

  return (
    <div className="space-y-5">
      {/* ── Thanh bộ lọc kỳ & cơ sở ── */}
      <section className={`${CARD_CLASS} px-4 py-3.5 sm:px-5 space-y-3`} aria-label="Bộ lọc báo cáo công suất toàn công ty">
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
                className="inline-flex items-center gap-1 rounded-full border border-[var(--color-primary-disabled)] bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-primary)] hover:opacity-90 cursor-pointer"
              >
                <span>Cơ sở: {selectedHomestayObj?.name || `#${selectedHomestayId}`}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}

            {selectedRoomTypeId && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRoomTypeId('');
                  setSelectedRoomTypeName('');
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--color-teal)]/30 bg-[var(--color-teal-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-teal)] hover:opacity-90 cursor-pointer"
              >
                <span>Hạng phòng: {selectedRoomTypeName || `#${selectedRoomTypeId}`}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>

          <span className="hidden sm:inline">
            Tính trên booking đã xác nhận / đang lưu trú / đã trả phòng; khớp 100% báo cáo Quản lý.
          </span>
        </div>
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

      {/* ── Hàng 1: 4 thẻ KPI công suất & hiệu suất khai thác (OCC · Đêm khai thác · ADR · RevPAR) ── */}
      <section aria-labelledby="director-occ-kpi-heading" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <h2 id="director-occ-kpi-heading" className="sr-only">
          Chỉ số công suất và hiệu suất khai thác phòng toàn công ty
        </h2>

        {/* KPI 1: Tỷ lệ lấp đầy (OCC) */}
        <article className={`${CARD_CLASS} flex flex-col justify-between border-[var(--color-border-strong)] p-5`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Tỷ lệ lấp đầy (OCC)</p>
              {loading ? (
                <div className="mt-2 h-8 w-24 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 text-2xl xl:text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {totalRooms > 0 ? `${DEC_FORMAT.format(occupancyRate)}%` : '—'}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-ink)] text-white">
              <PieChart className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              Quỹ phòng: <strong className="text-[var(--color-ink)]">{NUM_FORMAT.format(activeRooms)}</strong>/{NUM_FORMAT.format(totalRooms)} mở bán
            </span>
            {!loading && totalRooms > 0 && prevReport && (
              <DeltaBadge current={occupancyRate} previous={prevReport.occupancyRate} mode="points" />
            )}
          </div>
        </article>

        {/* KPI 2: Đêm-phòng khai thác */}
        <article className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Đêm-phòng khai thác</p>
              {loading ? (
                <div className="mt-2 h-8 w-24 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 text-2xl xl:text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {NUM_FORMAT.format(occupiedRoomNights)}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-success-soft)] text-[var(--color-success)]">
              <Moon className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              Trống {NUM_FORMAT.format(vacantRoomNights)} / {NUM_FORMAT.format(capacityRoomNights)} đêm
            </span>
            {!loading && (
              <DeltaBadge current={occupiedRoomNights} previous={prevReport?.occupiedRoomNights} />
            )}
          </div>
        </article>

        {/* KPI 3: ADR — Giá bình quân / đêm bán */}
        <article className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Giá bình quân / đêm (ADR)</p>
              {loading ? (
                <div className="mt-2 h-8 w-32 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 whitespace-nowrap text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {occupiedRoomNights > 0 ? formatVnd(adr) : '—'}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <CircleDollarSign className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)] tabular-nums">
              Giá trị phòng: {formatVnd(bookedRoomValue)}
            </span>
            {!loading && occupiedRoomNights > 0 && (
              <DeltaBadge current={adr} previous={prevReport?.adr} mode="currency" />
            )}
          </div>
        </article>

        {/* KPI 4: RevPAR — Doanh thu / phòng khả dụng */}
        <article className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-muted)]">Doanh thu / phòng khả dụng (RevPAR)</p>
              {loading ? (
                <div className="mt-2 h-8 w-32 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
              ) : (
                <p className="mt-1.5 whitespace-nowrap text-xl xl:text-2xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                  {capacityRoomNights > 0 ? formatVnd(revPar) : '—'}
                </p>
              )}
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--color-teal-soft)] text-[var(--color-teal)]">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)]">ADR × Tỷ lệ lấp đầy</span>
            {!loading && capacityRoomNights > 0 && (
              <DeltaBadge current={revPar} previous={prevReport?.revPar} mode="currency" />
            )}
          </div>
        </article>
      </section>

      {/* ── Hàng 2: Biểu đồ biến động công suất theo từng ngày toàn chuỗi ── */}
      <section aria-labelledby="director-occ-daily-heading" className={`${CARD_CLASS} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h2 id="director-occ-daily-heading" className="text-base font-bold text-[var(--color-ink)]">
              Biến động công suất theo từng ngày
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Rê chuột vào từng cột để xem số phòng có khách, tỷ lệ lấp đầy và giá trị tiền phòng trong đêm. Cột hồng là cuối tuần (T7/CN).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!loading && weekendSummary.weekendAvg !== null && weekendSummary.weekdayAvg !== null && (
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-white px-3 py-1 text-xs font-medium text-[var(--color-body)] tabular-nums">
                <span>
                  Ngày thường: <strong className="text-[var(--color-ink)]">{DEC_FORMAT.format(weekendSummary.weekdayAvg)}%</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Cuối tuần: <strong className="text-[var(--color-primary)]">{DEC_FORMAT.format(weekendSummary.weekendAvg)}%</strong>
                </span>
              </span>
            )}
            {!loading && peakDay && peakDay.occupiedRooms > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-ink)] tabular-nums">
                <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>
                  Cao điểm: {formatDate(peakDay.stayDate)} ({peakDay.occupiedRooms}/{peakDay.totalRooms} phòng · {DEC_FORMAT.format(peakDay.occupancyRate)}%)
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-5">
          {loading ? (
            <div className="h-48 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
          ) : totalRooms === 0 ? (
            <p className="rounded-xl bg-[var(--color-warning-soft)] px-4 py-6 text-center text-xs font-medium text-[var(--color-warning)]">
              Chưa có phòng thuộc phạm vi lọc hiện tại để tính công suất theo ngày.
            </p>
          ) : byDate.length === 0 ? (
            <p className="rounded-xl bg-[var(--color-surface-soft)] px-4 py-8 text-center text-xs text-[var(--color-muted)]">
              Không có dữ liệu ngày lưu trú trong kỳ này.
            </p>
          ) : (
            <div className="overflow-x-auto pb-2">
              <div
                className="flex h-52 items-end gap-1.5 pt-6"
                style={{ minWidth: byDate.length > 24 ? `${byDate.length * 28}px` : '100%' }}
                role="img"
                aria-label={`Biểu đồ công suất theo ngày từ ${periodLabel}`}
              >
                {byDate.map((item) => {
                  const pct = Math.min(Math.max(item.occupancyRate || 0, 0), 100);
                  const weekend = isWeekend(item.stayDate);
                  const heightStyle = item.occupiedRooms > 0 ? `${Math.max(pct, 6)}%` : '2px';

                  return (
                    <div
                      key={item.stayDate}
                      className="group relative flex h-full flex-1 flex-col items-center justify-end"
                      title={`${formatDate(item.stayDate)}: ${item.occupiedRooms}/${item.totalRooms} phòng (${DEC_FORMAT.format(item.occupancyRate)}%) · Giá trị phòng: ${formatVnd(item.bookedRoomValue)}`}
                    >
                      <span className="pointer-events-none mb-1 text-[10px] font-bold tabular-nums text-[var(--color-ink)] opacity-0 transition-opacity group-hover:opacity-100">
                        {DEC_FORMAT.format(item.occupancyRate)}%
                      </span>

                      <div className="flex h-38 w-full max-w-8 items-end justify-center rounded-t-md bg-[var(--color-surface-soft)]/70">
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            item.occupiedRooms === 0
                              ? 'bg-[var(--color-border)]'
                              : weekend
                                ? 'bg-[var(--color-primary)] group-hover:bg-[var(--color-primary-hover)]'
                                : 'bg-[var(--color-ink)] group-hover:bg-black'
                          }`}
                          style={{ height: heightStyle }}
                        />
                      </div>

                      <span
                        className={`mt-1.5 text-[10px] tabular-nums ${
                          weekend
                            ? 'font-bold text-[var(--color-primary)]'
                            : 'text-[var(--color-muted)]'
                        }`}
                      >
                        {shortDayMonth(item.stayDate)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ── Hàng 3: Bảng công suất theo hạng phòng toàn chuỗi / từng cơ sở ── */}
      <section aria-labelledby="director-occ-roomtype-heading" className={`${CARD_CLASS} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <Layers className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
            <div>
              <h2 id="director-occ-roomtype-heading" className="text-base font-bold text-[var(--color-ink)]">
                Công suất theo hạng phòng {selectedHomestayId ? `— ${selectedHomestayObj?.name || ''}` : 'toàn chuỗi'}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                {selectedHomestayId
                  ? 'Bấm vào một hạng phòng để lọc sâu biểu đồ ngày và chỉ số theo riêng hạng phòng đó.'
                  : 'Gom nhóm theo tên hạng phòng trên toàn hệ thống. Chọn riêng 1 cơ sở phía trên để lọc sâu từng hạng phòng.'}
              </p>
            </div>
          </div>

          {selectedRoomTypeId && (
            <button
              type="button"
              onClick={() => {
                setSelectedRoomTypeId('');
                setSelectedRoomTypeName('');
              }}
              className="inline-flex min-h-8 items-center rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
            >
              Xem tất cả hạng phòng
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
            ))}
          </div>
        ) : byRoomType.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-[var(--color-muted)]">
            Chưa có hạng phòng nào trong phạm vi lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 text-xs font-semibold text-[var(--color-muted)]">
                  <th className="py-3 pl-5 pr-3">Hạng phòng</th>
                  <th className="py-3 px-3 text-right">Quỹ phòng</th>
                  <th className="py-3 px-3 text-right">Đêm khai thác</th>
                  <th className="py-3 px-3 w-48">Tỷ lệ lấp đầy (OCC)</th>
                  <th className="py-3 px-3 text-right">ADR</th>
                  <th className="py-3 px-3 text-right">RevPAR</th>
                  <th className="py-3 pl-3 pr-5 text-right">Giá trị phòng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {byRoomType.map((item, idx) => {
                  const pct = Math.min(Math.max(item.occupancyRate || 0, 0), 100);
                  const canFilter = Boolean(item.roomTypeId);
                  const isFocused = canFilter && String(item.roomTypeId) === selectedRoomTypeId;

                  return (
                    <tr
                      key={item.roomTypeId ?? `${item.roomTypeName}-${idx}`}
                      onClick={canFilter ? () => handleToggleRoomType(item) : undefined}
                      className={`transition ${
                        canFilter ? 'cursor-pointer hover:bg-[var(--color-surface-soft)]/60' : 'hover:bg-[var(--color-surface-soft)]/40'
                      } ${isFocused ? 'bg-[var(--color-teal-soft)]/40' : 'bg-white'}`}
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[var(--color-ink)]">{item.roomTypeName}</span>
                          {!selectedHomestayId && item.homestayCount > 0 && (
                            <span className="rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2 py-0.5 text-xs font-medium text-[var(--color-muted)] tabular-nums">
                              {item.homestayCount} cơ sở
                            </span>
                          )}
                          {isFocused && (
                            <span className="rounded-full bg-[var(--color-teal-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-teal)]">
                              Đang lọc
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {NUM_FORMAT.format(item.activeRooms)}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          {' '}/ {NUM_FORMAT.format(item.totalRooms)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {NUM_FORMAT.format(item.occupiedRoomNights)}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          /{NUM_FORMAT.format(item.capacityRoomNights)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--color-surface-soft)]">
                            <div
                              className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-12 text-right font-bold tabular-nums text-[var(--color-ink)]">
                            {item.capacityRoomNights > 0 ? `${DEC_FORMAT.format(item.occupancyRate)}%` : '—'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right font-medium tabular-nums text-[var(--color-body)]">
                        {item.occupiedRoomNights > 0 ? formatVnd(item.adr) : '—'}
                      </td>

                      <td className="py-3.5 px-3 text-right font-medium tabular-nums text-[var(--color-body)]">
                        {item.capacityRoomNights > 0 ? formatVnd(item.revPar) : '—'}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right font-bold tabular-nums text-[var(--color-ink)]">
                        {formatVnd(item.bookedRoomValue)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Hàng 4: Bảng đối chiếu công suất theo từng cơ sở homestay (byHomestay) ── */}
      <section aria-labelledby="director-occ-homestay-heading" className={`${CARD_CLASS} overflow-hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-5 py-4">
          <div className="flex items-start gap-2.5">
            <Building2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-[var(--color-primary)]" aria-hidden="true" />
            <div>
              <h2 id="director-occ-homestay-heading" className="text-base font-bold text-[var(--color-ink)]">
                Đối chiếu công suất &amp; RevPAR theo từng cơ sở
              </h2>
              <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                Sắp xếp theo số đêm-phòng khai thác giảm dần — giúp so sánh công bằng hiệu quả khai thác giữa các cơ sở khác quy mô.
              </p>
            </div>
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
            Chưa có cơ sở homestay nào trong phạm vi lọc.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 text-xs font-semibold text-[var(--color-muted)]">
                  <th className="py-3 pl-5 pr-3">Cơ sở homestay</th>
                  <th className="py-3 px-3 text-right">Phòng mở bán</th>
                  <th className="py-3 px-3 text-right">Đêm khai thác / Trống</th>
                  <th className="py-3 px-3 text-right">Công suất</th>
                  <th className="py-3 px-3 text-right">ADR</th>
                  <th className="py-3 px-3 text-right">RevPAR</th>
                  <th className="py-3 px-3 text-right">Giá trị phòng</th>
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
                        <div className="flex items-start gap-2.5">
                          <span
                            className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-[var(--color-ink)]">{item.name}</span>
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  isActive
                                    ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                                    : 'bg-[var(--color-surface-soft)] text-[var(--color-muted)]'
                                }`}
                              >
                                {isActive ? 'Hoạt động' : 'Tạm ngừng'}
                              </span>
                            </div>
                            {item.province && (
                              <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-[var(--color-muted)]">
                                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>{item.province}</span>
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {NUM_FORMAT.format(item.activeRooms)}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          {' '}/ {NUM_FORMAT.format(item.totalRooms)}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {NUM_FORMAT.format(item.occupiedRoomNights)}
                        </span>
                        <span className="text-xs text-[var(--color-muted)]">
                          {' '}/ {NUM_FORMAT.format(item.vacantRoomNights)} trống
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            item.occupancyRate >= 65
                              ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                              : item.occupancyRate >= 30
                                ? 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]'
                                : 'bg-[var(--color-surface-soft)] text-[var(--color-body)]'
                          }`}
                        >
                          {DEC_FORMAT.format(item.occupancyRate)}%
                        </span>
                      </td>

                      <td className="py-3.5 px-3 text-right font-medium tabular-nums text-[var(--color-body)]">
                        {item.occupiedRoomNights > 0 ? formatVnd(item.adr) : '—'}
                      </td>

                      <td className="py-3.5 px-3 text-right font-medium tabular-nums text-[var(--color-body)]">
                        {item.capacityRoomNights > 0 ? formatVnd(item.revPar) : '—'}
                      </td>

                      <td className="py-3.5 px-3 text-right font-bold tabular-nums text-[var(--color-ink)]">
                        {formatVnd(item.bookedRoomValue)}
                      </td>

                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <button
                          type="button"
                          onClick={() => handleHomestayChange(isFocused ? '' : String(item.homestayId))}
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
                    <td className="py-3 pl-5 pr-3">
                      Tổng toàn công ty ({NUM_FORMAT.format(byHomestay.length)} cơ sở)
                    </td>
                    <td className="py-3 px-3 text-right">
                      {NUM_FORMAT.format(activeRooms)}
                      <span className="text-xs font-semibold text-[var(--color-muted)]">
                        {' '}/ {NUM_FORMAT.format(totalRooms)}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      {NUM_FORMAT.format(occupiedRoomNights)}
                      <span className="text-xs font-semibold text-[var(--color-muted)]">
                        {' '}/ {NUM_FORMAT.format(vacantRoomNights)} trống
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">{DEC_FORMAT.format(occupancyRate)}%</td>
                    <td className="py-3 px-3 text-right">{occupiedRoomNights > 0 ? formatVnd(adr) : '—'}</td>
                    <td className="py-3 px-3 text-right">{capacityRoomNights > 0 ? formatVnd(revPar) : '—'}</td>
                    <td className="py-3 px-3 text-right">{formatVnd(bookedRoomValue)}</td>
                    <td className="py-3 pl-3 pr-5 text-right text-xs font-semibold text-[var(--color-muted)]">
                      100%
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        <div className="flex items-start gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/40 px-5 py-3 text-xs text-[var(--color-muted)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            &ldquo;Giá trị phòng&rdquo;, <strong>ADR</strong> và <strong>RevPAR</strong> được tính từ giá từng đêm trên booking (
            <code className="font-mono">nightly_price</code>) trong kỳ lưu trú, tách biệt với dòng tiền thực thu theo ngày xác nhận giao dịch ở tab Tài chính.
          </span>
        </div>
      </section>
    </div>
  );
}

export default DirectorOccupancyReportView;
