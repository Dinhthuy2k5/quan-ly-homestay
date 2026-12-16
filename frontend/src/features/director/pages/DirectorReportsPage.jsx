import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  BarChart3,
  BedDouble,
  Building2,
  ClipboardList,
  Download,
  Filter,
  LogIn,
  LogOut,
  MapPin,
  PieChart,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { getDirectorHomestaysApi, getDirectorReportOverviewApi } from '../api';
import DirectorFinanceReportView from '../components/DirectorFinanceReportView';
import DirectorOccupancyReportView from '../components/DirectorOccupancyReportView';
import {
  CARD_CLASS,
  DeltaBadge,
  OccupancyHeroCard,
} from '../../manager/components/OperationsWidgets';
import {
  displayPeriod,
  getPresetRange,
  getPreviousPeriod,
  inclusiveDays,
} from '../../manager/utils/dateRange';
import { downloadCsv } from '../../../lib/exportCsv';
import { getErrorMessage } from '../../../lib/errors';

const NUM_FORMAT = new Intl.NumberFormat('vi-VN');
const DEC_FORMAT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

// 3 tab báo cáo của Giám đốc theo đúng tài liệu thiết kế (DIR-01, DIR-02, DIR-03)
const REPORT_TABS = [
  {
    key: 'overview',
    label: 'Tổng quan toàn công ty',
    apiCode: 'API-REPORT-DIR-01',
    icon: BarChart3,
    ready: true,
  },
  {
    key: 'finance',
    label: 'Tài chính toàn công ty',
    apiCode: 'API-REPORT-DIR-02',
    icon: Wallet,
    ready: true,
  },
  {
    key: 'occupancy',
    label: 'Công suất toàn công ty',
    apiCode: 'API-REPORT-DIR-03',
    icon: PieChart,
    ready: true,
  },
];

const VALID_TAB_KEYS = new Set(REPORT_TABS.map((t) => t.key));

/** Tính công suất ước tính (%) của một cơ sở trong kỳ, làm tròn 1 chữ số thập phân */
function calcOccupancyPercent(occupiedRoomNights, totalRooms, days) {
  const capacity = totalRooms * days;
  if (capacity <= 0) return 0;
  return Math.round((occupiedRoomNights * 1000) / capacity) / 10;
}

function detectPresetFromRange(fromDate, toDate) {
  if (!fromDate || !toDate) return 'month';
  for (const key of ['today', 'week', 'month', 'lastMonth', 'quarter', 'next30Days']) {
    const r = getPresetRange(key);
    if (r.fromDate === fromDate && r.toDate === toDate) return key;
  }
  return 'custom';
}

/**
 * Trang Báo cáo hoạt động toàn công ty dành cho Giám đốc (/director/reports).
 * Dùng chung 1 thanh lọc Kỳ & Cơ sở xuyên suốt 3 tab (Tổng quan / Tài chính / Công suất) kèm xuất Excel (CSV).
 */
export function DirectorReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialRange = useMemo(() => {
    const urlFrom = searchParams.get('fromDate');
    const urlTo = searchParams.get('toDate');
    if (urlFrom && urlTo && urlFrom <= urlTo) {
      return { fromDate: urlFrom, toDate: urlTo };
    }
    return getPresetRange('month');
    // Chỉ khởi tạo 1 lần từ URL lúc mở trang
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rawTab = searchParams.get('tab');
  const activeReportTab = VALID_TAB_KEYS.has(rawTab) ? rawTab : 'overview';

  // Bộ lọc kỳ & cơ sở dùng chung xuyên suốt cả 3 tab
  const [filters, setFilters] = useState(initialRange);
  const [appliedFilters, setAppliedFilters] = useState(initialRange);
  const [preset, setPreset] = useState(() =>
    detectPresetFromRange(initialRange.fromDate, initialRange.toDate)
  );
  const [selectedHomestayId, setSelectedHomestayId] = useState(
    () => searchParams.get('homestayId') || ''
  );
  const [filterError, setFilterError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Danh sách homestay phục vụ bộ lọc chọn nhanh cơ sở
  const [homestayOptions, setHomestayOptions] = useState([]);

  // Dữ liệu báo cáo cho 3 tab (lưu lại để phục vụ xuất CSV của tab đang mở)
  const [report, setReport] = useState(null);
  const [prevReport, setPrevReport] = useState(null);
  const [financeReport, setFinanceReport] = useState(null);
  const [occupancyReport, setOccupancyReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [financeLoading, setFinanceLoading] = useState(false);
  const [occupancyLoading, setOccupancyLoading] = useState(false);
  const [error, setError] = useState('');

  const handleFinanceLoadingChange = useCallback((isBusy) => {
    setFinanceLoading(isBusy);
  }, []);

  const handleOccupancyLoadingChange = useCallback((isBusy) => {
    setOccupancyLoading(isBusy);
  }, []);

  const handleFinanceReportLoaded = useCallback((data) => {
    setFinanceReport(data);
  }, []);

  const handleOccupancyReportLoaded = useCallback((data) => {
    setOccupancyReport(data);
  }, []);

  const handleSelectHomestay = useCallback((nextId) => {
    setSelectedHomestayId(nextId || '');
  }, []);

  const handleTabChange = (nextTab) => {
    const next = new URLSearchParams(searchParams);
    if (nextTab === 'overview') {
      next.delete('tab');
    } else {
      next.set('tab', nextTab);
    }
    setSearchParams(next, { replace: true });
  };

  // Nạp danh sách cơ sở homestay cho dropdown lọc phạm vi
  useEffect(() => {
    const controller = new AbortController();
    getDirectorHomestaysApi({ page: 0, size: 100, signal: controller.signal })
      .then(({ items }) => {
        if (!controller.signal.aborted) {
          setHomestayOptions(items);
        }
      })
      .catch(() => {
        // Không chặn tải báo cáo chính nếu danh sách dropdown lỗi
      });
    return () => controller.abort();
  }, []);

  // Tính kỳ liền trước cùng số ngày để so sánh xu hướng
  const prevRange = useMemo(
    () => getPreviousPeriod(appliedFilters.fromDate, appliedFilters.toDate),
    [appliedFilters.fromDate, appliedFilters.toDate]
  );

  // Gọi API-REPORT-DIR-01 khi đang mở tab Tổng quan toàn công ty
  useEffect(() => {
    if (activeReportTab !== 'overview') return undefined;

    const controller = new AbortController();
    const { signal } = controller;

    async function fetchOverviewReport() {
      setLoading(true);
      setError('');

      try {
        const currentPromise = getDirectorReportOverviewApi({
          fromDate: appliedFilters.fromDate,
          toDate: appliedFilters.toDate,
          homestayId: selectedHomestayId || undefined,
          signal,
        });

        const prevPromise = prevRange
          ? getDirectorReportOverviewApi({
              fromDate: prevRange.fromDate,
              toDate: prevRange.toDate,
              homestayId: selectedHomestayId || undefined,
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
          setError(getErrorMessage(requestError) || 'Không thể tải báo cáo tổng quan toàn công ty.');
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    fetchOverviewReport();
    return () => controller.abort();
  }, [activeReportTab, appliedFilters, prevRange, selectedHomestayId, reloadKey]);

  const choosePreset = (nextPreset) => {
    const nextRange = getPresetRange(nextPreset);
    setFilters(nextRange);
    setAppliedFilters(nextRange);
    setPreset(nextPreset);
    setFilterError('');
    setError('');
  };

  const updateDate = (event) => {
    setFilters((current) => ({ ...current, [event.target.name]: event.target.value }));
    setPreset('custom');
  };

  const applyDateFilters = (event) => {
    event.preventDefault();
    if (!filters.fromDate || !filters.toDate) {
      setFilterError('Vui lòng chọn đủ ngày bắt đầu và ngày kết thúc.');
      return;
    }
    if (filters.fromDate > filters.toDate) {
      setFilterError('Ngày bắt đầu không được sau ngày kết thúc.');
      return;
    }
    setFilterError('');
    setError('');
    setAppliedFilters({ ...filters });
  };

  // Biến dẫn xuất hiển thị dùng chung cho thanh lọc
  const effectiveFrom = appliedFilters.fromDate;
  const effectiveTo = appliedFilters.toDate;
  const periodLabel = displayPeriod(effectiveFrom, effectiveTo);
  const prevPeriodLabel = prevRange ? displayPeriod(prevRange.fromDate, prevRange.toDate) : '';
  const days = inclusiveDays(effectiveFrom, effectiveTo);
  const byHomestay = useMemo(() => report?.byHomestay ?? [], [report]);
  const totalOccupiedNights = report?.occupiedRoomNights ?? 0;

  const canExportCsv =
    (activeReportTab === 'overview' && (report?.byHomestay?.length ?? 0) > 0) ||
    (activeReportTab === 'finance' && (financeReport?.byHomestay?.length ?? 0) > 0) ||
    (activeReportTab === 'occupancy' && (occupancyReport?.byHomestay?.length ?? 0) > 0);

  const handleExportCsv = () => {
    const suffix = `${effectiveFrom}_${effectiveTo}`;
    if (activeReportTab === 'overview' && report?.byHomestay?.length) {
      downloadCsv(
        `bao-cao-tong-quan_${suffix}.csv`,
        ['Cơ sở', 'Tỉnh/TP', 'Trạng thái', 'Phòng mở bán', 'Tổng phòng', 'Đơn đặt', 'Đêm khai thác', 'Check-in', 'Check-out', 'Công suất (%)'],
        report.byHomestay.map((item) => [
          item.name,
          item.province || '',
          item.status,
          item.activeRooms,
          item.totalRooms,
          item.bookingCount,
          item.occupiedRoomNights,
          item.checkIns,
          item.checkOuts,
          calcOccupancyPercent(item.occupiedRoomNights, item.totalRooms, days),
        ])
      );
      return;
    }
    if (activeReportTab === 'finance' && financeReport?.byHomestay?.length) {
      downloadCsv(
        `bao-cao-tai-chinh_${suffix}.csv`,
        ['Cơ sở', 'Tỉnh/TP', 'Thu gộp (VND)', 'Hoàn tiền (VND)', 'Thực thu ròng (VND)', 'Chi phí (VND)', 'Lợi nhuận ròng (VND)', 'Biên LN (%)'],
        financeReport.byHomestay.map((item) => [
          item.name,
          item.province || '',
          item.grossReceipts,
          item.refunds,
          item.revenue,
          item.expense,
          item.profit,
          item.profitMarginPercent,
        ])
      );
      return;
    }
    if (activeReportTab === 'occupancy' && occupancyReport?.byHomestay?.length) {
      downloadCsv(
        `bao-cao-cong-suat_${suffix}.csv`,
        ['Cơ sở', 'Tỉnh/TP', 'Tổng phòng', 'Năng lực (đêm-phòng)', 'Đã khai thác (đêm)', 'Còn trống (đêm)', 'OCC (%)', 'ADR (VND)', 'RevPAR (VND)', 'Giá trị phòng đặt (VND)'],
        occupancyReport.byHomestay.map((item) => [
          item.name,
          item.province || '',
          item.totalRooms,
          item.capacityRoomNights,
          item.occupiedRoomNights,
          item.vacantRoomNights,
          item.occupancyRate,
          item.adr,
          item.revPar,
          item.bookedRoomValue,
        ])
      );
    }
  };

  const selectedHomestayObj = useMemo(() => {
    if (!selectedHomestayId) return null;
    const numericId = Number(selectedHomestayId);
    return (
      homestayOptions.find((h) => Number(h.id) === numericId) ||
      byHomestay.find((h) => Number(h.homestayId) === numericId) ||
      null
    );
  }, [selectedHomestayId, homestayOptions, byHomestay]);

  const activeRoomRatio =
    report && report.totalRooms > 0
      ? Math.round((report.activeRooms * 1000) / report.totalRooms) / 10
      : 0;

  const selectedTabMeta = REPORT_TABS.find((t) => t.key === activeReportTab) || REPORT_TABS[0];
  const isCurrentTabBusy =
    (activeReportTab === 'overview' && loading) ||
    (activeReportTab === 'finance' && financeLoading) ||
    (activeReportTab === 'occupancy' && occupancyLoading);

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Header trang Báo cáo Giám đốc ── */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <BarChart3 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Báo cáo hoạt động công ty
            </h1>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              Tổng hợp vận hành, tài chính và công suất khai thác phòng trên toàn chuỗi homestay.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!canExportCsv || isCurrentTabBusy}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3.5 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-45 cursor-pointer"
            title="Xuất bảng số liệu tab hiện tại ra tệp CSV mở bằng Excel"
          >
            <Download className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
            <span>Xuất Excel</span>
          </button>
          {selectedTabMeta.ready && (
            <button
              type="button"
              onClick={() => setReloadKey((v) => v + 1)}
              disabled={isCurrentTabBusy}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${isCurrentTabBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Làm mới</span>
            </button>
          )}
        </div>
      </header>

      {/* ── Thanh 3 tab báo cáo (DIR-01 / DIR-02 / DIR-03) ── */}
      <nav
        aria-label="Danh mục báo cáo toàn công ty"
        className="flex flex-wrap gap-2 border-b border-[var(--color-border)] pb-3"
      >
        {REPORT_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeReportTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => handleTabChange(tab.key)}
              aria-current={isActive ? 'page' : undefined}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition cursor-pointer ${
                isActive
                  ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white shadow-xs'
                  : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ── Thanh lọc Kỳ & Cơ sở dùng chung xuyên suốt cả 3 tab ── */}
      <section className={`${CARD_CLASS} px-4 py-3.5 sm:px-5 space-y-3`} aria-label="Bộ lọc báo cáo dùng chung">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chọn nhanh kỳ báo cáo">
            {[
              ['today', 'Hôm nay'],
              ['week', 'Tuần này'],
              ['month', 'Tháng này'],
              ['lastMonth', 'Tháng trước'],
              ['quarter', 'Quý này'],
              ...(activeReportTab === 'occupancy'
                ? [['next30Days', '30 ngày tới (Đặt trước)']]
                : []),
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => choosePreset(value)}
                disabled={isCurrentTabBusy}
                aria-pressed={preset === value}
                className={`min-h-9 rounded-full border px-3 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                  preset === value
                    ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                    : value === 'next30Days'
                    ? 'border-sky-300 bg-sky-50/70 text-sky-800 hover:bg-sky-100'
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
                onChange={(e) => setSelectedHomestayId(e.target.value)}
                disabled={isCurrentTabBusy}
                aria-label="Lọc theo cơ sở homestay"
                className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60 cursor-pointer"
              >
                <option value="">Tất cả cơ sở ({homestayOptions.length || report?.homestayCount || 0})</option>
                {homestayOptions.map((hs) => (
                  <option key={hs.id} value={String(hs.id)}>
                    {hs.name} {hs.status === 'INACTIVE' ? '(Tạm ngừng)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <form onSubmit={applyDateFilters} className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                name="fromDate"
                aria-label="Từ ngày"
                value={filters.fromDate}
                onChange={updateDate}
                disabled={isCurrentTabBusy}
                className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-2.5 text-xs font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60"
              />
              <span className="text-xs text-[var(--color-muted)]" aria-hidden="true">→</span>
              <input
                type="date"
                name="toDate"
                aria-label="Đến ngày"
                value={filters.toDate}
                onChange={updateDate}
                disabled={isCurrentTabBusy}
                className="min-h-9 rounded-xl border border-[var(--color-border)] bg-white px-2.5 text-xs font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={isCurrentTabBusy}
                className="min-h-9 rounded-xl bg-[var(--color-ink)] px-3.5 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50 cursor-pointer"
              >
                Áp dụng
              </button>
            </form>
          </div>
        </div>

        {filterError && (
          <p role="alert" className="text-xs font-semibold text-rose-600">
            {filterError}
          </p>
        )}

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
                onClick={() => setSelectedHomestayId('')}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--color-primary-disabled)] bg-[var(--color-primary-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-primary)] hover:opacity-90 cursor-pointer"
              >
                <span>Cơ sở: {selectedHomestayObj?.name || `#${selectedHomestayId}`}</span>
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
          <span className="hidden sm:inline">
            Bộ lọc giữ nguyên khi chuyển qua lại giữa 3 tab báo cáo.
          </span>
        </div>
      </section>

      {/* ── Nội dung tab ── */}
      {activeReportTab === 'finance' ? (
        <DirectorFinanceReportView
          reloadKey={reloadKey}
          appliedFilters={appliedFilters}
          selectedHomestayId={selectedHomestayId}
          onSelectHomestay={handleSelectHomestay}
          onLoadingChange={handleFinanceLoadingChange}
          onReportLoaded={handleFinanceReportLoaded}
        />
      ) : activeReportTab === 'occupancy' ? (
        <DirectorOccupancyReportView
          reloadKey={reloadKey}
          homestayOptions={homestayOptions}
          appliedFilters={appliedFilters}
          selectedHomestayId={selectedHomestayId}
          onSelectHomestay={handleSelectHomestay}
          onLoadingChange={handleOccupancyLoadingChange}
          onReportLoaded={handleOccupancyReportLoaded}
        />
      ) : (
        <>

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
                onClick={() => setReloadKey((v) => v + 1)}
                className="font-semibold underline cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          )}

          {/* ── Khối KPI tổng quan: Tỷ lệ khai thác toàn chuỗi (5 cột) + 4 thẻ KPI điều hành (7 cột) ── */}
          <div className="grid gap-5 xl:grid-cols-12">
            <div className="xl:col-span-5">
              <OccupancyHeroCard
                report={report}
                prevReport={prevReport}
                days={days}
                prevDays={prevRange?.days}
                loading={loading}
                periodLabel={periodLabel}
              />
            </div>

            <section
              aria-labelledby="director-overview-kpi-heading"
              className="grid gap-4 sm:grid-cols-2 xl:col-span-7"
            >
              <h2 id="director-overview-kpi-heading" className="sr-only">
                Chỉ số tổng quan toàn công ty
              </h2>

              {/* KPI 1: Quy mô cơ sở */}
              <Link
                to="/director/homestays"
                className={`${CARD_CLASS} group flex flex-col justify-between p-5 transition hover:border-[var(--color-border-strong)]`}
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
                    <Building2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--color-muted)] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
                </div>
                <div className="mt-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)]">Cơ sở homestay</p>
                  {loading ? (
                    <div className="mt-2 h-9 w-24 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
                  ) : (
                    <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                      {NUM_FORMAT.format(report?.activeHomestays ?? 0)}
                      <span className="text-lg font-bold text-[var(--color-muted)]">
                        {' '}/ {NUM_FORMAT.format(report?.homestayCount ?? 0)}
                      </span>
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    {!loading && report
                      ? report.homestayCount > report.activeHomestays
                        ? `${NUM_FORMAT.format(report.homestayCount - report.activeHomestays)} cơ sở đang tạm ngừng · Xem danh sách`
                        : 'Tất cả cơ sở trong phạm vi đang hoạt động · Xem danh sách'
                      : 'Số cơ sở đang hoạt động (ACTIVE) trên tổng quy mô'}
                  </p>
                </div>
              </Link>

              {/* KPI 2: Đơn có hiệu lực */}
              <div className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-50 text-violet-700">
                    <ClipboardList className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {!loading && (
                    <DeltaBadge current={report?.bookingCount} previous={prevReport?.bookingCount} />
                  )}
                </div>
                <div className="mt-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)]">Đơn đặt phòng hợp lệ</p>
                  {loading ? (
                    <div className="mt-2 h-9 w-24 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
                  ) : (
                    <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                      {NUM_FORMAT.format(report?.bookingCount ?? 0)}
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    Tổng đơn có đêm lưu trú giao với kỳ {periodLabel}
                  </p>
                </div>
              </div>

              {/* KPI 3: Lượt nhận / trả phòng */}
              <div className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                      <LogIn className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 text-amber-700">
                      <LogOut className="h-5 w-5" aria-hidden="true" />
                    </span>
                  </div>
                  {!loading && (
                    <DeltaBadge
                      current={report?.checkIns}
                      previous={prevReport?.checkIns}
                      label="lượt nhận phòng so với kỳ trước"
                    />
                  )}
                </div>
                <div className="mt-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)]">Lượt nhận / trả phòng</p>
                  {loading ? (
                    <div className="mt-2 h-9 w-36 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
                  ) : (
                    <div className="mt-1 flex items-baseline gap-2.5 tabular-nums">
                      <span className="text-3xl font-extrabold tracking-tight text-emerald-700">
                        {NUM_FORMAT.format(report?.checkIns ?? 0)}
                      </span>
                      <span className="text-sm font-semibold text-[var(--color-muted)]">nhận ·</span>
                      <span className="text-2xl font-extrabold tracking-tight text-amber-700">
                        {NUM_FORMAT.format(report?.checkOuts ?? 0)}
                      </span>
                      <span className="text-sm font-semibold text-[var(--color-muted)]">trả</span>
                    </div>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    Theo ngày nhận và trả phòng dự kiến trên booking trong kỳ
                  </p>
                </div>
              </div>

              {/* KPI 4: Phòng đang mở bán */}
              <div className={`${CARD_CLASS} flex flex-col justify-between p-5`}>
                <div className="flex items-start justify-between gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-700">
                    <BedDouble className="h-5 w-5" aria-hidden="true" />
                  </span>
                  {!loading && report && report.totalRooms > 0 && (
                    <span className="inline-flex rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 tabular-nums">
                      {DEC_FORMAT.format(activeRoomRatio)}% sẵn sàng
                    </span>
                  )}
                </div>
                <div className="mt-4">
                  <p className="text-xs font-semibold text-[var(--color-muted)]">Phòng đang mở bán</p>
                  {loading ? (
                    <div className="mt-2 h-9 w-28 animate-pulse rounded-lg bg-[var(--color-surface-soft)]" />
                  ) : (
                    <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-[var(--color-ink)]">
                      {NUM_FORMAT.format(report?.activeRooms ?? 0)}
                      <span className="text-lg font-bold text-[var(--color-muted)]">
                        {' '}/ {NUM_FORMAT.format(report?.totalRooms ?? 0)}
                      </span>
                    </p>
                  )}
                  <p className="mt-1.5 text-xs text-[var(--color-muted)]">
                    {!loading && report && report.totalRooms > report.activeRooms
                      ? `${NUM_FORMAT.format(report.totalRooms - report.activeRooms)} phòng đang khóa hoặc ngừng kinh doanh`
                      : 'Số phòng trạng thái ACTIVE trên tổng số phòng toàn phạm vi'}
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* ── Bảng phân rã chi tiết theo từng cơ sở homestay (byHomestay) ── */}
          <section className={`${CARD_CLASS} overflow-hidden`} aria-labelledby="director-by-homestay-heading">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-5 py-4">
              <div>
                <h2 id="director-by-homestay-heading" className="text-base font-bold text-[var(--color-ink)]">
                  Hiệu quả vận hành theo từng cơ sở
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Hiển thị đầy đủ các cơ sở trong phạm vi (bao gồm cả cơ sở chưa phát sinh đơn trong kỳ), sắp xếp theo số đêm-phòng khai thác.
                </p>
              </div>
              {selectedHomestayId && (
                <button
                  type="button"
                  onClick={() => setSelectedHomestayId('')}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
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
              <div className="px-6 py-12 text-center text-sm text-[var(--color-muted)]">
                Chưa có cơ sở homestay nào trong hệ thống.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                      <th className="py-3 pl-5 pr-3">Cơ sở homestay</th>
                      <th className="py-3 px-3 text-right">Phòng mở bán</th>
                      <th className="py-3 px-3 text-right">Đơn hợp lệ</th>
                      <th className="py-3 px-3 text-right">Nhận / Trả</th>
                      <th className="py-3 px-3 text-right">Đêm-phòng khai thác</th>
                      <th className="py-3 px-3 text-right">Công suất kỳ</th>
                      <th className="py-3 pl-3 pr-5 text-right">Phạm vi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {byHomestay.map((item) => {
                      const isActive = item.status === 'ACTIVE';
                      const sharePercent =
                        totalOccupiedNights > 0
                          ? Math.round((item.occupiedRoomNights * 1000) / totalOccupiedNights) / 10
                          : 0;
                      const occupancyPct = calcOccupancyPercent(
                        item.occupiedRoomNights,
                        item.totalRooms,
                        days
                      );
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
                                className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                                  isActive ? 'bg-emerald-500' : 'bg-gray-400'
                                }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-[var(--color-ink)]">{item.name}</span>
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
                            <span className="font-bold text-[var(--color-ink)]">
                              {NUM_FORMAT.format(item.activeRooms)}
                            </span>
                            <span className="text-xs text-[var(--color-muted)]">
                              {' '}/ {NUM_FORMAT.format(item.totalRooms)}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-right font-bold text-[var(--color-ink)] tabular-nums">
                            {NUM_FORMAT.format(item.bookingCount)}
                          </td>

                          <td className="py-3.5 px-3 text-right tabular-nums">
                            <span className="font-semibold text-emerald-700">
                              {NUM_FORMAT.format(item.checkIns)}
                            </span>
                            <span className="mx-1 text-[var(--color-muted)]">/</span>
                            <span className="font-semibold text-amber-700">
                              {NUM_FORMAT.format(item.checkOuts)}
                            </span>
                          </td>

                          <td className="py-3.5 px-3 text-right tabular-nums">
                            <div className="inline-flex flex-col items-end gap-1">
                              <div>
                                <span className="font-bold text-[var(--color-ink)]">
                                  {NUM_FORMAT.format(item.occupiedRoomNights)}
                                </span>
                                <span className="ml-1.5 text-[11px] text-[var(--color-muted)]">
                                  ({DEC_FORMAT.format(sharePercent)}%)
                                </span>
                              </div>
                              <div className="h-1.5 w-28 overflow-hidden rounded-full bg-[var(--color-surface-soft)]">
                                <div
                                  className="h-full rounded-full bg-[var(--color-primary)] transition-all"
                                  style={{ width: `${Math.min(100, sharePercent)}%` }}
                                />
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-right tabular-nums">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                                occupancyPct >= 65
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : occupancyPct >= 30
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-gray-200 bg-gray-50 text-gray-700'
                              }`}
                            >
                              {DEC_FORMAT.format(occupancyPct)}%
                            </span>
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedHomestayId((prev) =>
                                  prev === String(item.homestayId) ? '' : String(item.homestayId)
                                )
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
                        <td className="py-3 pl-5 pr-3">
                          Tổng toàn công ty ({NUM_FORMAT.format(report.homestayCount)} cơ sở)
                        </td>
                        <td className="py-3 px-3 text-right">
                          {NUM_FORMAT.format(report.activeRooms)}
                          <span className="text-xs font-semibold text-[var(--color-muted)]">
                            {' '}/ {NUM_FORMAT.format(report.totalRooms)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-right">{NUM_FORMAT.format(report.bookingCount)}</td>
                        <td className="py-3 px-3 text-right">
                          <span className="text-emerald-700">{NUM_FORMAT.format(report.checkIns)}</span>
                          <span className="mx-1 text-[var(--color-muted)]">/</span>
                          <span className="text-amber-700">{NUM_FORMAT.format(report.checkOuts)}</span>
                        </td>
                        <td className="py-3 px-3 text-right">
                          {NUM_FORMAT.format(report.occupiedRoomNights)} đêm-phòng
                        </td>
                        <td className="py-3 px-3 text-right">
                          {DEC_FORMAT.format(
                            calcOccupancyPercent(report.occupiedRoomNights, report.totalRooms, days)
                          )}
                          %
                        </td>
                        <td className="py-3 pl-3 pr-5 text-right text-xs font-semibold text-[var(--color-muted)]">
                          100%
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export default DirectorReportsPage;
