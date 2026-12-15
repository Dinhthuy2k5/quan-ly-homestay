import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Ban,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileSearch,
  FileText,
  History,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import {
  getDirectorExpenseCategoriesApi,
  getDirectorExpensesApi,
  getDirectorExpensesSummaryApi,
  getDirectorHomestaysApi,
} from '../api';
import ExpenseAuditDrawer from '../components/ExpenseAuditDrawer';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import EmptyState from '../../../components/ui/EmptyState';
import { fileUrl } from '../../../lib/api/client';
import { formatDate, formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';
import { displayPeriod, getPresetRange } from '../../manager/utils/dateRange';

const PERIOD_PRESETS = [
  { value: 'month', label: 'Tháng này' },
  { value: 'lastMonth', label: 'Tháng trước' },
  { value: 'quarter', label: 'Quý này' },
  { value: 'year', label: 'Cả năm nay' },
  { value: 'all', label: 'Tất cả thời gian' },
  { value: 'custom', label: 'Tùy chọn ngày…' },
];

function detectInitialPreset(urlFrom, urlTo) {
  if (!urlFrom && !urlTo) return 'month';
  for (const key of ['month', 'lastMonth', 'quarter', 'year']) {
    const range = getPresetRange(key);
    if (range.fromDate === urlFrom && range.toDate === urlTo) {
      return key;
    }
  }
  return 'custom';
}

const CARD_CLASS =
  'rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]';
const PAGE_SIZE = 15;

const DOCUMENT_TYPE_LABELS = {
  INVOICE: 'Hóa đơn VAT',
  RECEIPT: 'Biên nhận',
  BANK_TRANSFER_CONFIRMATION: 'Ủy nhiệm chi',
  OTHER: 'Khác',
};

/**
 * Màn hình Kiểm toán chi phí toàn chuỗi (/director/expenses).
 * Chế độ chỉ đọc (read-only): tra cứu phiếu chi đa cơ sở, đối chiếu chứng từ và xem lịch sử audit log (API-DIR-EXP-AUDIT-01).
 */
export function DirectorExpensesPage() {
  const [searchParams] = useSearchParams();
  const defaultRange = useMemo(() => getPresetRange('month'), []);

  // Bộ lọc khởi tạo từ URL (nếu nhảy từ Báo cáo tài chính sang), mặc định lọc trong tháng này
  const [homestayId, setHomestayId] = useState(() => searchParams.get('homestayId') || '');
  const [categoryId, setCategoryId] = useState(() => searchParams.get('categoryId') || '');
  const [statusFilter, setStatusFilter] = useState(() => {
    const raw = (searchParams.get('status') || '').toUpperCase();
    return raw === 'ACTIVE' || raw === 'CANCELLED' ? raw : 'ALL';
  });
  const [periodPreset, setPeriodPreset] = useState(() =>
    detectInitialPreset(searchParams.get('fromDate') || '', searchParams.get('toDate') || '')
  );
  const [fromDate, setFromDate] = useState(() => searchParams.get('fromDate') || defaultRange.fromDate);
  const [toDate, setToDate] = useState(() => searchParams.get('toDate') || defaultRange.toDate);
  const [sort, setSort] = useState('expenseDate,desc');
  const [page, setPage] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  // Dữ liệu dropdown & danh sách
  const [homestays, setHomestays] = useState([]);
  const [categories, setCategories] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [meta, setMeta] = useState({
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  });
  const [summary, setSummary] = useState({
    totalCount: 0,
    activeCount: 0,
    cancelledCount: 0,
    activeAmount: 0,
    cancelledAmount: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Ngăn kéo kiểm toán chi tiết + audit history
  const [selectedExpense, setSelectedExpense] = useState(null);

  // 1. Nạp danh sách cơ sở homestay (chỉ tải 1 lần)
  useEffect(() => {
    const controller = new AbortController();
    getDirectorHomestaysApi({ page: 0, size: 100, signal: controller.signal })
      .then(({ items }) => {
        if (!controller.signal.aborted) setHomestays(items || []);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // 2. Nạp danh mục chi phí theo cơ sở đang chọn (hoặc toàn chuỗi)
  useEffect(() => {
    const controller = new AbortController();
    getDirectorExpenseCategoriesApi({
      homestayId: homestayId || undefined,
      signal: controller.signal,
    })
      .then((list) => {
        if (!controller.signal.aborted) setCategories(list || []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setCategories([]);
      });
    return () => controller.abort();
  }, [homestayId]);

  // 3. Nạp danh sách khoản chi + tổng hợp số liệu song song
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    Promise.all([
      getDirectorExpensesApi({
        homestayId: homestayId || undefined,
        categoryId: categoryId || undefined,
        status: statusFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        page,
        size: PAGE_SIZE,
        sort,
        signal,
      }),
      getDirectorExpensesSummaryApi({
        homestayId: homestayId || undefined,
        categoryId: categoryId || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        signal,
      }),
    ])
      .then(([listRes, summaryRes]) => {
        if (signal.aborted) return;
        setError('');
        setExpenses(listRes.items || []);
        setMeta(listRes.meta);
        if (summaryRes) setSummary(summaryRes);
      })
      .catch((err) => {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải danh sách kiểm toán chi phí.');
        }
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [
    homestayId,
    categoryId,
    statusFilter,
    fromDate,
    toDate,
    page,
    sort,
    reloadKey,
  ]);

  const handleRefresh = () => {
    setLoading(true);
    setReloadKey((k) => k + 1);
  };

  const handleHomestayChange = (nextHomestayId) => {
    setLoading(true);
    setHomestayId(nextHomestayId);
    setCategoryId('');
    setPage(0);
  };

  const handleStatusChange = (nextStatus) => {
    setLoading(true);
    setStatusFilter(nextStatus);
    setPage(0);
  };

  const handlePeriodPresetChange = (nextPreset) => {
    setPeriodPreset(nextPreset);
    if (nextPreset === 'custom') return;
    const range = getPresetRange(nextPreset);
    setLoading(true);
    setFromDate(range.fromDate);
    setToDate(range.toDate);
    setPage(0);
  };

  const handleResetFilters = () => {
    setLoading(true);
    setHomestayId('');
    setCategoryId('');
    setStatusFilter('ALL');
    setPeriodPreset('month');
    setFromDate(defaultRange.fromDate);
    setToDate(defaultRange.toDate);
    setSort('expenseDate,desc');
    setPage(0);
  };

  const hasActiveFilters = Boolean(
    homestayId ||
      categoryId ||
      statusFilter !== 'ALL' ||
      periodPreset !== 'month' ||
      fromDate !== defaultRange.fromDate ||
      toDate !== defaultRange.toDate ||
      sort !== 'expenseDate,desc'
  );

  const cancelRate = useMemo(() => {
    if (!summary.totalCount) return 0;
    return Math.round((summary.cancelledCount * 1000) / summary.totalCount) / 10;
  }, [summary.cancelledCount, summary.totalCount]);

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Page Header ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <FileSearch className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Kiểm toán chi phí toàn chuỗi
            </h1>
            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
              Tra cứu phiếu chi chỉ đọc, đối soát chứng từ và theo dõi lịch sử tạo / chỉnh sửa / hủy (audit log).
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-white px-3.5 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* ── 4 Thẻ KPI tổng hợp theo phạm vi lọc hiện tại ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <button
          type="button"
          onClick={() => handleStatusChange('ALL')}
          className={`${CARD_CLASS} p-4 text-left transition hover:border-[var(--color-border-strong)] ${
            statusFilter === 'ALL' ? 'ring-1 ring-[var(--color-primary)]/25 border-[var(--color-primary)]/40' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Tổng phiếu chi</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-[var(--color-ink)]">
              {summary.totalCount}
            </span>
            <span className="text-xs text-[var(--color-muted)]">phiếu trong kỳ</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleStatusChange('ACTIVE')}
          className={`${CARD_CLASS} p-4 text-left transition hover:border-emerald-300 ${
            statusFilter === 'ACTIVE' ? 'border-emerald-500 ring-1 ring-emerald-500/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Khoản chi hiệu lực</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-xl font-bold tabular-nums text-emerald-700">
              {formatVnd(summary.activeAmount)}
            </div>
            <div className="mt-0.5 text-xs text-[var(--color-muted)]">
              {summary.activeCount} phiếu tính vào chi phí
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleStatusChange('CANCELLED')}
          className={`${CARD_CLASS} p-4 text-left transition hover:border-rose-300 ${
            statusFilter === 'CANCELLED' ? 'border-rose-500 ring-1 ring-rose-500/20' : ''
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Khoản chi đã hủy</span>
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-rose-50 text-rose-600">
              <Ban className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2">
            <div className="text-xl font-bold tabular-nums text-rose-700">
              {formatVnd(summary.cancelledAmount)}
            </div>
            <div className="mt-0.5 text-xs text-[var(--color-muted)]">
              {summary.cancelledCount} phiếu cần đối soát
            </div>
          </div>
        </button>

        <div className={`${CARD_CLASS} p-4`}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Tỷ lệ hủy phiếu</span>
            <span
              className={`grid h-8 w-8 place-items-center rounded-lg ${
                cancelRate >= 15
                  ? 'bg-amber-50 text-amber-600'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span
              className={`text-2xl font-bold tabular-nums ${
                cancelRate >= 15 ? 'text-amber-700' : 'text-[var(--color-ink)]'
              }`}
            >
              {cancelRate}%
            </span>
            <span className="text-xs text-[var(--color-muted)]">
              {summary.cancelledCount}/{summary.totalCount} phiếu
            </span>
          </div>
        </div>
      </div>

      {/* ── Filter Toolbar (Trạng thái + Cơ sở + Danh mục + Khoảng ngày + Sắp xếp) ── */}
      <div className={`${CARD_CLASS} p-4 space-y-3`}>
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-xs">
            {[
              { value: 'ALL', label: 'Tất cả', count: summary.totalCount, activeText: 'text-[var(--color-primary)]' },
              { value: 'ACTIVE', label: 'Hiệu lực', count: summary.activeCount, activeText: 'text-emerald-700' },
              { value: 'CANCELLED', label: 'Đã hủy', count: summary.cancelledCount, activeText: 'text-rose-700' },
            ].map((tab) => {
              const active = statusFilter === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => handleStatusChange(tab.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    active
                      ? `bg-white ${tab.activeText} font-semibold shadow-xs`
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="rounded-full bg-[var(--color-surface-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--color-ink)]">
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Lọc theo cơ sở homestay"
              value={homestayId}
              onChange={(e) => handleHomestayChange(e.target.value)}
              className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              <option value="">Tất cả cơ sở ({homestays.length})</option>
              {homestays.map((hs) => (
                <option key={hs.id} value={hs.id}>
                  {hs.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Lọc theo danh mục chi phí"
              value={categoryId}
              onChange={(e) => {
                setLoading(true);
                setCategoryId(e.target.value);
                setPage(0);
              }}
              className="h-9 max-w-[230px] rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              <option value="">Tất cả danh mục</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {homestayId ? cat.name : `${cat.name} (${cat.homestayName})`}
                </option>
              ))}
            </select>

            <select
              aria-label="Chọn kỳ thời gian"
              value={periodPreset}
              onChange={(e) => handlePeriodPresetChange(e.target.value)}
              className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              {PERIOD_PRESETS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            {periodPreset === 'custom' && (
              <div className="inline-flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                <input
                  type="date"
                  aria-label="Từ ngày chi"
                  value={fromDate}
                  onChange={(e) => {
                    setLoading(true);
                    setFromDate(e.target.value);
                    setPage(0);
                  }}
                  className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-2.5 text-xs text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                />
                <span>→</span>
                <input
                  type="date"
                  aria-label="Đến ngày chi"
                  value={toDate}
                  onChange={(e) => {
                    setLoading(true);
                    setToDate(e.target.value);
                    setPage(0);
                  }}
                  className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-2.5 text-xs text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
                />
              </div>
            )}

            <select
              aria-label="Sắp xếp"
              value={sort}
              onChange={(e) => {
                setLoading(true);
                setSort(e.target.value);
                setPage(0);
              }}
              className="h-9 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none"
            >
              <option value="expenseDate,desc">Ngày chi mới nhất</option>
              <option value="expenseDate,asc">Ngày chi cũ nhất</option>
              <option value="amount,desc">Số tiền cao nhất</option>
              <option value="amount,asc">Số tiền thấp nhất</option>
              <option value="updatedAt,desc">Cập nhật gần nhất</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-9 items-center gap-1 rounded-xl border border-dashed border-[var(--color-border)] px-3 text-xs font-semibold text-[var(--color-muted)] transition hover:border-rose-300 hover:text-rose-600"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-[var(--color-border)] pt-2 text-xs text-[var(--color-muted)]">
          Kỳ đang kiểm toán:{' '}
          <strong className="font-semibold text-[var(--color-ink)]">
            {fromDate && toDate
              ? displayPeriod(fromDate, toDate)
              : fromDate
              ? `Từ ${formatDate(fromDate)}`
              : toDate
              ? `Đến ${formatDate(toDate)}`
              : 'Tất cả thời gian'}
          </strong>
        </div>
      </div>

      {/* ── Error Banner ── */}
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

      {/* ── Audit Table ── */}
      {loading ? (
        <div className={`${CARD_CLASS} space-y-3 p-6`}>
          {[1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-soft)]" />
          ))}
        </div>
      ) : expenses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-white p-12 text-center">
          <EmptyState
            title="Không có khoản chi phù hợp"
            description={
              hasActiveFilters
                ? 'Không tìm thấy phiếu chi nào khớp với điều kiện lọc hiện tại.'
                : 'Hệ thống chưa ghi nhận khoản chi vận hành nào trên toàn chuỗi.'
            }
            action={
              hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Xóa bộ lọc</span>
                </button>
              )
            }
          />
        </div>
      ) : (
        <div className={`${CARD_CLASS} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-xs text-[var(--color-ink)]">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3.5">Mã &amp; Ngày chi</th>
                  <th className="px-4 py-3.5">Cơ sở &amp; Danh mục</th>
                  <th className="px-4 py-3.5">Nội dung &amp; Chứng từ</th>
                  <th className="px-4 py-3.5 text-right">Số tiền</th>
                  <th className="px-4 py-3.5">Trạng thái &amp; Audit</th>
                  <th className="px-4 py-3.5 text-right">Kiểm toán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {expenses.map((expense) => {
                  const isCancelled = expense.status === 'CANCELLED' || Boolean(expense.cancelledAt);
                  const isEdited = !isCancelled && expense.auditLogCount > 1;

                  return (
                    <tr
                      key={expense.id}
                      onClick={() => setSelectedExpense(expense)}
                      className={`cursor-pointer transition-colors hover:bg-[var(--color-surface)]/80 ${
                        isCancelled ? 'bg-rose-50/25' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-mono font-bold text-[var(--color-ink)]">
                          #{expense.id}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--color-muted)]">
                          {formatDate(expense.expenseDate)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
                          <Building2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                          <span className="truncate max-w-[200px]">{expense.homestayName}</span>
                        </div>
                        <span className="mt-1 inline-block rounded-md bg-[var(--color-surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-body)]">
                          {expense.categoryName}
                        </span>
                      </td>

                      <td className="max-w-xs px-4 py-3.5">
                        <div className="font-semibold text-[var(--color-ink)] line-clamp-1">
                          {expense.description || expense.supplierName || 'Khoản chi vận hành'}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--color-muted)]">
                          {expense.supplierName && <span>NCC: {expense.supplierName}</span>}
                          {expense.documentNumber && (
                            <span className="font-mono">
                              {DOCUMENT_TYPE_LABELS[expense.documentType] || 'CT'}: {expense.documentNumber}
                            </span>
                          )}
                          {expense.proofUrl && (
                            <a
                              href={fileUrl(expense.proofUrl)}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-primary)] hover:underline"
                            >
                              <FileText className="h-3 w-3" aria-hidden="true" />
                              <span>Chứng từ</span>
                              <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                            </a>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            isCancelled ? 'text-rose-600 line-through' : 'text-[var(--color-ink)]'
                          }`}
                        >
                          {formatVnd(expense.amount)}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              isCancelled
                                ? 'border-rose-200 bg-rose-50 text-rose-700'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            {isCancelled ? <Ban className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                            <span>{isCancelled ? 'Đã hủy' : 'Hiệu lực'}</span>
                          </span>

                          {isEdited && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              <AlertCircle className="h-3 w-3" />
                              <span>Đã sửa · {expense.auditLogCount} log</span>
                            </span>
                          )}

                          {!isEdited && expense.auditLogCount > 0 && (
                            <span className="rounded-full bg-[var(--color-surface-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted)]">
                              {expense.auditLogCount} log
                            </span>
                          )}
                        </div>
                        {isCancelled && expense.cancellationReason && (
                          <p className="mt-1 line-clamp-1 text-[11px] text-rose-700">
                            Lý do: {expense.cancellationReason}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedExpense(expense);
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] shadow-xs transition hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                        >
                          <History className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Lịch sử</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Pagination ── */}
      {meta.totalPages > 1 && (
        <div className={`${CARD_CLASS} flex flex-col gap-3 px-5 py-3.5 text-xs text-[var(--color-muted)] sm:flex-row sm:items-center sm:justify-between`}>
          <div>
            Hiển thị{' '}
            <strong className="text-[var(--color-ink)]">{meta.page * meta.size + 1}</strong> –{' '}
            <strong className="text-[var(--color-ink)]">
              {Math.min((meta.page + 1) * meta.size, meta.totalElements)}
            </strong>{' '}
            trong tổng số <strong className="text-[var(--color-ink)]">{meta.totalElements}</strong> phiếu chi
          </div>

          <div className="flex items-center gap-1.5 self-center sm:self-auto">
            <button
              type="button"
              disabled={meta.first || page === 0}
              onClick={() => {
                setLoading(true);
                setPage((p) => Math.max(0, p - 1));
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] px-2.5 font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Trước</span>
            </button>
            <span className="px-2 font-semibold text-[var(--color-ink)]">
              Trang {meta.page + 1} / {meta.totalPages}
            </span>
            <button
              type="button"
              disabled={meta.last || page >= meta.totalPages - 1}
              onClick={() => {
                setLoading(true);
                setPage((p) => p + 1);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] px-2.5 font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:opacity-40"
            >
              <span>Sau</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── Drawer Kiểm toán chi tiết & Nhật ký Audit ── */}
      {selectedExpense && (
        <ExpenseAuditDrawer
          key={selectedExpense.id}
          expense={selectedExpense}
          onClose={() => setSelectedExpense(null)}
        />
      )}
    </div>
  );
}

export default DirectorExpensesPage;
