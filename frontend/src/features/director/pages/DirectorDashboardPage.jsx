import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CircleDollarSign,
  LayoutDashboard,
  PieChart,
  RefreshCw,
  TrendingUp,
  UserX,
  Wallet,
} from 'lucide-react';
import {
  getDirectorHomestaysApi,
  getDirectorPriceRequestsApi,
  getDirectorReportFinanceApi,
  getDirectorReportOccupancyApi,
} from '../api';
import { CARD_CLASS, DeltaBadge } from '../../manager/components/OperationsWidgets';
import {
  displayPeriod,
  getPresetRange,
  getPreviousPeriod,
} from '../../manager/utils/dateRange';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import { formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

const DEC_FORMAT = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const PERIOD_OPTIONS = [
  { key: 'month', label: 'Tháng này' },
  { key: 'lastMonth', label: 'Tháng trước' },
  { key: 'quarter', label: 'Quý này' },
];

const LEADERBOARD_SORTS = [
  { key: 'profit', label: 'Lợi nhuận' },
  { key: 'revenue', label: 'Doanh thu' },
  { key: 'occupancyRate', label: 'OCC (%)' },
  { key: 'revPar', label: 'RevPAR' },
];

function formatSignedVnd(amount) {
  const value = Number(amount || 0);
  if (value > 0) return `+${formatVnd(value)}`;
  if (value < 0) return `-${formatVnd(Math.abs(value))}`;
  return formatVnd(0);
}

/**
 * Trung tâm điều hành Giám đốc (/director/dashboard).
 * Gọn trong 1 màn hình: 4 KPI vàng toàn chuỗi, khối Cần chú ý / Cảnh báo,
 * và Bảng xếp hạng cơ sở hợp nhất (Tài chính + Công suất).
 */
export function DirectorDashboardPage() {
  const [preset, setPreset] = useState('month');
  const [sortBy, setSortBy] = useState('profit');
  const [reloadKey, setReloadKey] = useState(0);

  const range = useMemo(() => getPresetRange(preset), [preset]);
  const prevRange = useMemo(
    () => getPreviousPeriod(range.fromDate, range.toDate),
    [range.fromDate, range.toDate]
  );

  const [finance, setFinance] = useState(null);
  const [prevFinance, setPrevFinance] = useState(null);
  const [occupancy, setOccupancy] = useState(null);
  const [prevOccupancy, setPrevOccupancy] = useState(null);
  const [homestays, setHomestays] = useState([]);
  const [pendingPriceCount, setPendingPriceCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      getDirectorReportFinanceApi({ fromDate: range.fromDate, toDate: range.toDate, signal }),
      getDirectorReportOccupancyApi({ fromDate: range.fromDate, toDate: range.toDate, signal }),
      getDirectorHomestaysApi({ page: 0, size: 100, signal }).catch(() => ({ items: [] })),
      getDirectorPriceRequestsApi({ status: 'PENDING_APPROVAL', page: 0, size: 1, signal }).catch(
        () => ({ meta: { totalElements: 0 } })
      ),
      prevRange
        ? getDirectorReportFinanceApi({
            fromDate: prevRange.fromDate,
            toDate: prevRange.toDate,
            signal,
          }).catch(() => null)
        : Promise.resolve(null),
      prevRange
        ? getDirectorReportOccupancyApi({
            fromDate: prevRange.fromDate,
            toDate: prevRange.toDate,
            signal,
          }).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([finData, occData, hsData, priceData, prevFinData, prevOccData]) => {
        if (signal.aborted) return;
        setError('');
        setFinance(finData);
        setOccupancy(occData);
        setHomestays(hsData?.items || []);
        setPendingPriceCount(priceData?.meta?.totalElements ?? 0);
        setPrevFinance(prevFinData);
        setPrevOccupancy(prevOccData);
      })
      .catch((err) => {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải dữ liệu Trung tâm điều hành.');
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [range.fromDate, range.toDate, prevRange, reloadKey]);

  const handlePresetChange = (nextPreset) => {
    if (nextPreset === preset) return;
    setLoading(true);
    setPreset(nextPreset);
  };

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  // Hợp nhất bảng xếp hạng cơ sở từ Finance + Occupancy + danh sách Homestay
  const leaderboard = useMemo(() => {
    const map = new Map();

    for (const hs of homestays) {
      map.set(hs.id, {
        homestayId: hs.id,
        name: hs.name,
        province: hs.province,
        status: hs.status,
        managerName: hs.manager?.fullName || null,
        revenue: 0,
        expense: 0,
        profit: 0,
        profitMarginPercent: 0,
        totalRooms: hs.totalRooms ?? 0,
        occupancyRate: 0,
        adr: 0,
        revPar: 0,
      });
    }

    for (const item of finance?.byHomestay || []) {
      const existing = map.get(item.homestayId) || {
        homestayId: item.homestayId,
        name: item.name,
        province: item.province,
        status: item.status,
        managerName: null,
        totalRooms: 0,
        occupancyRate: 0,
        adr: 0,
        revPar: 0,
      };
      map.set(item.homestayId, {
        ...existing,
        name: item.name || existing.name,
        province: item.province || existing.province,
        status: item.status || existing.status,
        revenue: item.revenue ?? 0,
        expense: item.expense ?? 0,
        profit: item.profit ?? 0,
        profitMarginPercent: item.profitMarginPercent ?? 0,
      });
    }

    for (const item of occupancy?.byHomestay || []) {
      const existing = map.get(item.homestayId) || {
        homestayId: item.homestayId,
        name: item.name,
        province: item.province,
        status: item.status,
        managerName: null,
        revenue: 0,
        expense: 0,
        profit: 0,
        profitMarginPercent: 0,
      };
      map.set(item.homestayId, {
        ...existing,
        name: item.name || existing.name,
        province: item.province || existing.province,
        status: item.status || existing.status,
        totalRooms: item.totalRooms ?? existing.totalRooms ?? 0,
        occupancyRate: item.occupancyRate ?? 0,
        adr: item.adr ?? 0,
        revPar: item.revPar ?? 0,
      });
    }

    return Array.from(map.values()).sort((a, b) => (b[sortBy] ?? 0) - (a[sortBy] ?? 0));
  }, [homestays, finance, occupancy, sortBy]);

  // Cảnh báo điều hành thực tế (không vẽ thêm thông tin thừa)
  const alerts = useMemo(() => {
    const list = [];

    if (pendingPriceCount > 0) {
      list.push({
        key: 'pending-price',
        tone: 'amber',
        icon: CircleDollarSign,
        title: `${pendingPriceCount} yêu cầu thay đổi giá đang chờ phê duyệt`,
        detail: 'Quản lý cơ sở đã gửi đề xuất điều chỉnh giá phòng cần Giám đốc xem xét.',
        to: '/director/price-requests',
        actionLabel: 'Duyệt ngay',
      });
    }

    const unassigned = homestays.filter((hs) => hs.status === 'ACTIVE' && !hs.manager?.id);
    if (unassigned.length > 0) {
      list.push({
        key: 'unassigned-hs',
        tone: 'amber',
        icon: UserX,
        title: `${unassigned.length} cơ sở đang mở nhưng chưa gán Quản lý`,
        detail: unassigned.map((h) => h.name).join(', '),
        to: '/director/homestays',
        actionLabel: 'Phân công',
      });
    }

    const lossHomestays = leaderboard.filter((hs) => hs.profit < 0);
    if (lossHomestays.length > 0) {
      list.push({
        key: 'loss-hs',
        tone: 'rose',
        icon: AlertTriangle,
        title: `${lossHomestays.length} cơ sở có lợi nhuận âm trong kỳ`,
        detail: lossHomestays
          .map((h) => `${h.name} (${formatSignedVnd(h.profit)})`)
          .join(' · '),
        to: `/director/reports?tab=finance&fromDate=${range.fromDate}&toDate=${range.toDate}`,
        actionLabel: 'Xem tài chính',
      });
    }

    const lowOccHomestays = leaderboard.filter(
      (hs) => hs.status === 'ACTIVE' && hs.occupancyRate < 20
    );
    if (lowOccHomestays.length > 0) {
      list.push({
        key: 'low-occ-hs',
        tone: 'slate',
        icon: PieChart,
        title: `${lowOccHomestays.length} cơ sở có công suất dưới 20%`,
        detail: lowOccHomestays
          .map((h) =>
            h.totalRooms === 0
              ? `${h.name} (0% · chưa có phòng)`
              : `${h.name} (${DEC_FORMAT.format(h.occupancyRate)}%)`
          )
          .join(' · '),
        to: `/director/reports?tab=occupancy&fromDate=${range.fromDate}&toDate=${range.toDate}`,
        actionLabel: 'Xem công suất',
      });
    }

    return list;
  }, [pendingPriceCount, homestays, leaderboard, range.fromDate, range.toDate]);

  const periodLabel = displayPeriod(range.fromDate, range.toDate);
  const reportRangeQuery = `fromDate=${range.fromDate}&toDate=${range.toDate}`;

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Header gọn 1 hàng ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Trung tâm điều hành
            </h1>
            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
              Toàn cảnh hiệu quả chuỗi homestay kỳ {periodLabel}.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <div
            className="inline-flex h-10 items-center rounded-xl border border-[var(--color-border)] bg-white p-1"
            role="group"
            aria-label="Chọn kỳ điều hành"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => handlePresetChange(opt.key)}
                className={`h-8 rounded-lg px-3 text-xs font-semibold transition ${
                  preset === opt.key
                    ? 'bg-[var(--color-ink)] text-white'
                    : 'text-[var(--color-body)] hover:text-[var(--color-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-white px-3 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden md:inline">Làm mới</span>
          </button>
        </div>
      </header>

      {error && (
        <ErrorBanner
          message={error}
          action={
            <button type="button" onClick={handleRefresh} className="text-xs font-semibold underline">
              Thử lại
            </button>
          }
        />
      )}

      {/* ── Hàng 1: 4 KPI vàng toàn chuỗi ── */}
      <section aria-label="Chỉ số điều hành trọng yếu" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* KPI 1: Doanh thu thuần */}
        <Link
          to={`/director/reports?tab=finance&${reportRangeQuery}`}
          className={`${CARD_CLASS} group flex flex-col justify-between p-5 transition hover:border-[var(--color-border-strong)]`}
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
              <Wallet className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-[var(--color-muted)] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </div>
          <div className="mt-4">
            <p className="text-xs font-semibold text-[var(--color-muted)]">Doanh thu thuần</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <p className="text-2xl font-bold tabular-nums text-[var(--color-ink)]">
                {loading && !finance ? '…' : formatVnd(finance?.revenue ?? 0)}
              </p>
              {!loading && finance && prevFinance && (
                <DeltaBadge current={finance.revenue} previous={prevFinance.revenue} />
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Chi phí vận hành: {formatVnd(finance?.expense ?? 0)}
            </p>
          </div>
        </Link>

        {/* KPI 2: Lợi nhuận & Biên LN */}
        <Link
          to={`/director/reports?tab=finance&${reportRangeQuery}`}
          className={`${CARD_CLASS} group flex flex-col justify-between p-5 transition hover:border-[var(--color-border-strong)]`}
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-[var(--color-muted)] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </div>
          <div className="mt-4">
            <p className="text-xs font-semibold text-[var(--color-muted)]">Lợi nhuận gộp</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <p
                className={`text-2xl font-bold tabular-nums ${
                  (finance?.profit ?? 0) < 0 ? 'text-rose-600' : 'text-[var(--color-ink)]'
                }`}
              >
                {loading && !finance ? '…' : formatSignedVnd(finance?.profit ?? 0)}
              </p>
              {!loading && finance && prevFinance && (
                <DeltaBadge current={finance.profit} previous={prevFinance.profit} />
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Biên lợi nhuận:{' '}
              <strong className="text-[var(--color-body)]">
                {(finance?.revenue ?? 0) > 0
                  ? `${DEC_FORMAT.format(finance?.profitMarginPercent ?? 0)}%`
                  : '—'}
              </strong>
            </p>
          </div>
        </Link>

        {/* KPI 3: Công suất OCC & RevPAR */}
        <Link
          to={`/director/reports?tab=occupancy&${reportRangeQuery}`}
          className={`${CARD_CLASS} group flex flex-col justify-between p-5 transition hover:border-[var(--color-border-strong)]`}
        >
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-sky-50 text-sky-700">
              <PieChart className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-[var(--color-muted)] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </div>
          <div className="mt-4">
            <p className="text-xs font-semibold text-[var(--color-muted)]">Công suất phòng (OCC)</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2">
              <p className="text-2xl font-bold tabular-nums text-[var(--color-ink)]">
                {loading && !occupancy ? '…' : `${DEC_FORMAT.format(occupancy?.occupancyRate ?? 0)}%`}
              </p>
              {!loading && occupancy && prevOccupancy && (
                <DeltaBadge current={occupancy.occupancyRate} previous={prevOccupancy.occupancyRate} />
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              RevPAR: <strong className="text-[var(--color-body)]">{formatVnd(occupancy?.revPar ?? 0)}</strong>
              {' · '}ADR: {formatVnd(occupancy?.adr ?? 0)}
            </p>
          </div>
        </Link>

        {/* KPI 4: Chờ duyệt giá */}
        <Link
          to="/director/price-requests"
          className={`${CARD_CLASS} group flex flex-col justify-between p-5 transition ${
            pendingPriceCount > 0
              ? 'border-amber-300 bg-amber-50/30 hover:border-amber-400'
              : 'hover:border-[var(--color-border-strong)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span
              className={`grid h-10 w-10 place-items-center rounded-xl ${
                pendingPriceCount > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-[var(--color-surface-soft)] text-[var(--color-body)]'
              }`}
            >
              <CircleDollarSign className="h-5 w-5" aria-hidden="true" />
            </span>
            <ArrowUpRight className="h-4 w-4 text-[var(--color-muted)] opacity-60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:opacity-100" />
          </div>
          <div className="mt-4">
            <p className="text-xs font-semibold text-[var(--color-muted)]">Chờ phê duyệt giá</p>
            <p
              className={`mt-1 text-2xl font-bold tabular-nums ${
                pendingPriceCount > 0 ? 'text-amber-700' : 'text-[var(--color-ink)]'
              }`}
            >
              {loading ? '…' : pendingPriceCount}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {pendingPriceCount > 0
                ? 'Đề xuất đổi giá đang chờ quyết định'
                : 'Không có yêu cầu tồn đọng'}
            </p>
          </div>
        </Link>
      </section>

      {/* ── Hàng 2: Khối Cần chú ý / Cảnh báo ── */}
      <section aria-labelledby="director-alerts-heading" className={`${CARD_CLASS} p-5`}>
        <div className="flex items-center justify-between gap-2">
          <h2 id="director-alerts-heading" className="text-sm font-bold uppercase tracking-wider text-[var(--color-muted)]">
            Cần chú ý ngay
          </h2>
          {!loading && alerts.length > 0 && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {alerts.length} mục
            </span>
          )}
        </div>

        {loading ? (
          <div className="mt-3 h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
        ) : alerts.length === 0 ? (
          <div className="mt-3 flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>Toàn chuỗi vận hành ổn định — không có cảnh báo hay yêu cầu tồn đọng.</span>
          </div>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {alerts.map((alert) => {
              const Icon = alert.icon;
              const iconTone =
                alert.tone === 'rose'
                  ? 'bg-rose-50 text-rose-600'
                  : alert.tone === 'amber'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-600';
              return (
                <li key={alert.key} className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${iconTone}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--color-ink)]">{alert.title}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--color-muted)]">{alert.detail}</p>
                    </div>
                  </div>
                  <Link
                    to={alert.to}
                    className="inline-flex h-8 shrink-0 items-center gap-1 self-start rounded-lg border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] sm:self-center"
                  >
                    <span>{alert.actionLabel}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* ── Hàng 3: Bảng xếp hạng cơ sở hợp nhất (Tài chính + Công suất) ── */}
      <section aria-labelledby="director-leaderboard-heading" className={`${CARD_CLASS} overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-[var(--color-border)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="director-leaderboard-heading" className="text-base font-bold text-[var(--color-ink)]">
              So sánh hiệu quả các cơ sở ({leaderboard.length})
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Đối chiếu song song Tài chính và Công suất khai thác trên cùng một bảng.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-xs">
            <span className="px-2 text-[11px] font-medium text-[var(--color-muted)]">Xếp theo:</span>
            {LEADERBOARD_SORTS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSortBy(opt.key)}
                className={`rounded-lg px-2.5 py-1 font-semibold transition ${
                  sortBy === opt.key
                    ? 'bg-white text-[var(--color-ink)] shadow-xs'
                    : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {loading && leaderboard.length === 0 ? (
          <div className="space-y-2.5 p-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
            ))}
          </div>
        ) : leaderboard.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--color-muted)]">
            Chưa có cơ sở homestay nào trong hệ thống.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs text-[var(--color-ink)]">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <tr>
                  <th className="px-5 py-3">Cơ sở</th>
                  <th className="px-3 py-3 text-right">Doanh thu thuần</th>
                  <th className="px-3 py-3 text-right">Chi phí</th>
                  <th className="px-3 py-3 text-right">Lợi nhuận &amp; Biên</th>
                  <th className="px-3 py-3 text-right">OCC</th>
                  <th className="px-3 py-3 text-right">ADR</th>
                  <th className="px-3 py-3 text-right">RevPAR</th>
                  <th className="px-5 py-3 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {leaderboard.map((row, idx) => (
                  <tr key={row.homestayId} className="transition-colors hover:bg-[var(--color-surface)]/70">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface-soft)] text-[11px] font-bold text-[var(--color-body)]">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-sm text-[var(--color-ink)]">
                            <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                            <span className="truncate">{row.name}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                            {row.province || '—'} · {row.totalRooms} phòng
                            {row.status === 'INACTIVE' ? ' · Tạm ngừng' : ''}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="px-3 py-3.5 text-right font-semibold tabular-nums">
                      {formatVnd(row.revenue)}
                    </td>

                    <td className="px-3 py-3.5 text-right tabular-nums text-[var(--color-body)]">
                      {formatVnd(row.expense)}
                    </td>

                    <td className="px-3 py-3.5 text-right tabular-nums">
                      <div
                        className={`font-bold ${
                          row.profit > 0
                            ? 'text-emerald-700'
                            : row.profit < 0
                            ? 'text-rose-600'
                            : 'text-[var(--color-ink)]'
                        }`}
                      >
                        {formatSignedVnd(row.profit)}
                      </div>
                      <div className="text-[11px] text-[var(--color-muted)]">
                        {row.revenue > 0 ? `${DEC_FORMAT.format(row.profitMarginPercent)}%` : '—'}
                      </div>
                    </td>

                    <td className="px-3 py-3.5 text-right tabular-nums">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 font-semibold ${
                          row.occupancyRate >= 60
                            ? 'bg-emerald-50 text-emerald-700'
                            : row.occupancyRate >= 25
                            ? 'bg-sky-50 text-sky-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {DEC_FORMAT.format(row.occupancyRate)}%
                      </span>
                    </td>

                    <td className="px-3 py-3.5 text-right tabular-nums text-[var(--color-body)]">
                      {formatVnd(row.adr)}
                    </td>

                    <td className="px-3 py-3.5 text-right font-semibold tabular-nums text-[var(--color-ink)]">
                      {formatVnd(row.revPar)}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <Link
                        to={`/director/reports?homestayId=${row.homestayId}&${reportRangeQuery}`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                      >
                        <span>Báo cáo</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default DirectorDashboardPage;
