import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  ImagePlus,
  LayoutGrid,
  List,
  LoaderCircle,
  PauseCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Tag,
  Tags,
  X,
} from 'lucide-react';
import {
  getManagerServiceCategoriesApi,
  getManagerServicesApi,
  getManagerServicesOverviewApi,
  updateManagerServiceApi,
} from '../api';
import MediaManager from '../components/MediaManager';
import StatusBadge from '../../../components/ui/StatusBadge';
import EmptyState from '../../../components/ui/EmptyState';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import { useToast } from '../../../components/ui/toastContext';
import { fileUrl } from '../../../lib/api/client';
import { formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';
import { getServiceIcon } from '../../../lib/services';

function resolveCoverFromMedia(mediaList = []) {
  if (!mediaList.length) return null;
  const firstImage = mediaList.find((m) => m.mimeType?.startsWith('image/'));
  return (firstImage || mediaList[0])?.url || null;
}

export default function ManagerServicesPage() {
  const location = useLocation();
  const toast = useToast();
  const shownFlashRef = useRef('');

  // Services, Categories & Homestay-wide Overview state
  const [services, setServices] = useState([]);
  const [categories, setCategories] = useState([]);
  const [overview, setOverview] = useState({
    totalServices: 0,
    activeServices: 0,
    inactiveServices: 0,
    categoryCount: 0,
    servicesWithMedia: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [overviewReloadKey, setOverviewReloadKey] = useState(0);

  // Quick toggle status per-service busy map
  const [togglingMap, setTogglingMap] = useState({});

  // Quick media management modal
  const [mediaModalService, setMediaModalService] = useState(null);

  // View mode: 'grid' or 'table'
  const [viewMode, setViewMode] = useState('grid');

  // Filters & Pagination (lọc theo trạng thái & danh mục, không tìm kiếm từ khóa)
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSort, setSelectedSort] = useState('name,asc');
  const [page, setPage] = useState(0);
  const pageSize = 12;

  const [pagination, setPagination] = useState({
    page: 0,
    size: pageSize,
    totalElements: 0,
    totalPages: 1,
    first: true,
    last: true,
  });

  // Load homestay-wide overview & categories
  useEffect(() => {
    let isMounted = true;
    Promise.all([
      getManagerServicesOverviewApi(),
      getManagerServiceCategoriesApi(),
    ])
      .then(([overviewRes, categoriesRes]) => {
        if (!isMounted) return;
        if (overviewRes) setOverview(overviewRes);
        if (categoriesRes) setCategories(categoriesRes);
      })
      .catch((err) => {
        console.warn('Không thể tải thống kê/danh mục dịch vụ:', err);
      });
    return () => {
      isMounted = false;
    };
  }, [overviewReloadKey]);

  // Fetch paginated services whenever status, category, page, sort or reloadKey changes
  useEffect(() => {
    let isMounted = true;
    getManagerServicesApi({
      status: selectedStatus || undefined,
      categoryId: selectedCategory ? Number(selectedCategory) : undefined,
      page,
      size: pageSize,
      sort: selectedSort,
    })
      .then((res) => {
        if (!isMounted) return;
        setError('');
        setServices(res.items || []);
        setPagination(
          res.meta || {
            page: 0,
            size: pageSize,
            totalElements: res.items?.length || 0,
            totalPages: 1,
            first: true,
            last: true,
          }
        );
      })
      .catch((err) => {
        if (isMounted) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [selectedStatus, selectedCategory, page, selectedSort, reloadKey]);

  // Close media modal on Escape
  useEffect(() => {
    if (!mediaModalService) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setMediaModalService(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mediaModalService]);

  // Listen for flash success message from create/edit pages
  useEffect(() => {
    const msg = location.state?.successMessage;
    if (msg && shownFlashRef.current !== msg) {
      shownFlashRef.current = msg;
      toast.success({ title: msg });
      window.history.replaceState({}, document.title);
    }
  }, [location.state, toast]);

  const handleRefresh = () => {
    setLoading(true);
    setOverviewReloadKey((k) => k + 1);
    setReloadKey((k) => k + 1);
  };

  // Mục 2: Bật/tắt trạng thái nhanh 1-click ngay trên danh sách
  const handleQuickToggleStatus = async (service) => {
    if (togglingMap[service.id]) return;
    const nextStatus = service.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setTogglingMap((prev) => ({ ...prev, [service.id]: true }));
    try {
      const updated = await updateManagerServiceApi(service.id, { status: nextStatus });

      // Nếu đang lọc theo 1 trạng thái cụ thể thì tải lại danh sách cho đồng bộ phân trang
      if (selectedStatus && selectedStatus !== nextStatus) {
        setLoading(true);
        setReloadKey((k) => k + 1);
      } else {
        setServices((prev) =>
          prev.map((item) => (item.id === service.id ? { ...item, ...updated, status: nextStatus } : item))
        );
      }
      setOverviewReloadKey((k) => k + 1);

      toast.success({
        title:
          nextStatus === 'ACTIVE'
            ? `Đã mở phục vụ "${service.name}"`
            : `Đã tạm ngừng "${service.name}"`,
        description:
          nextStatus === 'ACTIVE'
            ? 'Dịch vụ đã hiển thị lại để khách và quản lý đặt kèm phòng.'
            : 'Dịch vụ tạm ẩn khỏi danh mục đặt mới, các đơn cũ không bị ảnh hưởng.',
      });
    } catch (err) {
      toast.error({
        title: 'Không thể cập nhật trạng thái dịch vụ',
        description: getErrorMessage(err),
      });
    } finally {
      setTogglingMap((prev) => {
        const next = { ...prev };
        delete next[service.id];
        return next;
      });
    }
  };

  // Đồng bộ danh sách & thống kê khi thêm/xóa ảnh trong Modal quản lý ảnh nhanh
  const handleServiceMediaChange = (serviceId, nextMedia) => {
    const nextCover = resolveCoverFromMedia(nextMedia);
    setServices((prev) =>
      prev.map((item) =>
        item.id === serviceId
          ? { ...item, media: nextMedia, coverImageUrl: nextCover }
          : item
      )
    );
    setMediaModalService((prev) =>
      prev && prev.id === serviceId
        ? { ...prev, media: nextMedia, coverImageUrl: nextCover }
        : prev
    );
    setOverviewReloadKey((k) => k + 1);
  };

  const handleResetFilters = () => {
    setSelectedStatus('');
    setSelectedCategory('');
    setSelectedSort('name,asc');
    setPage(0);
  };

  const selectStatusFilter = (statusValue) => {
    setSelectedStatus(statusValue);
    setPage(0);
  };

  const hasActiveFilters = Boolean(
    selectedStatus || selectedCategory || selectedSort !== 'name,asc'
  );

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-10">
      {/* ── Page Header (đồng bộ ManagerDashboardPage / ManagerBookingsPage) ── */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3.5">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
              Quản lý dịch vụ cơ sở
            </h1>
            <p className="mt-0.5 truncate text-sm text-[var(--color-muted)]">
              Danh mục dịch vụ ăn uống, trải nghiệm và tiện ích bổ trợ kèm hình ảnh minh họa cho khách lưu trú.
            </p>
          </div>
        </div>

        {/* Actions & View Mode Toggle */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          {/* View Mode Toggle */}
          <div className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-[var(--color-primary)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
              title="Xem dạng lưới có ảnh"
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lưới</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-[var(--color-primary)] shadow-xs'
                  : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
              }`}
              title="Xem dạng bảng gọn"
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bảng</span>
            </button>
          </div>

          <Link
            to="/manager/services/categories"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-white px-3 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
            title="Quản lý danh mục dịch vụ"
          >
            <Tags className="h-4 w-4 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
            <span>Danh mục</span>
          </Link>

          <Link
            to="/manager/services/create"
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--color-primary)] px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)]"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Khai báo dịch vụ</span>
          </Link>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={loading}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--color-border)] bg-white px-3 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50"
            title="Tải lại danh sách dịch vụ"
          >
            <RefreshCw className={`h-4 w-4 shrink-0 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span className="hidden xl:inline">Làm mới</span>
          </button>
        </div>
      </header>

      {/* ── KPI Overview Highlights (Số liệu chuẩn toàn cơ sở từ /manager/services/summary) ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        <button
          type="button"
          onClick={() => selectStatusFilter('')}
          className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition hover:border-[var(--color-border-strong)] ${
            selectedStatus === ''
              ? 'border-[var(--color-primary)]/40 ring-1 ring-[var(--color-primary)]/15'
              : 'border-[var(--color-border)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Tổng dịch vụ</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[var(--color-ink)]">
              {overview.totalServices}
            </span>
            <span className="text-xs text-[var(--color-muted)]">toàn cơ sở</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => selectStatusFilter('ACTIVE')}
          className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition hover:border-emerald-300 ${
            selectedStatus === 'ACTIVE'
              ? 'border-emerald-500 ring-1 ring-emerald-500/20'
              : 'border-[var(--color-border)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Đang phục vụ</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-emerald-700">
              {overview.activeServices}
            </span>
            <span className="text-xs text-[var(--color-muted)]">đang mở bán</span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => selectStatusFilter('INACTIVE')}
          className={`rounded-2xl border bg-white p-4 text-left shadow-xs transition hover:border-amber-300 ${
            selectedStatus === 'INACTIVE'
              ? 'border-amber-500 ring-1 ring-amber-500/20'
              : 'border-[var(--color-border)]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Tạm ngừng</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <PauseCircle className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-amber-700">
              {overview.inactiveServices}
            </span>
            <span className="text-xs text-[var(--color-muted)]">tạm khóa</span>
          </div>
        </button>

        <div className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--color-muted)]">Hình ảnh & Danh mục</span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-[var(--color-ink)]">
              {overview.servicesWithMedia}
              <span className="text-base font-semibold text-[var(--color-muted)]">/{overview.totalServices}</span>
            </span>
            <span className="text-xs text-[var(--color-muted)]">
              có ảnh · {overview.categoryCount || categories.length} danh mục
            </span>
          </div>
        </div>
      </div>

      {/* ── Toolbar: Status Tabs + Category & Sort Filter (không tìm kiếm từ khóa) ── */}
      <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Status Tabs kèm số đếm chính xác toàn cơ sở */}
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1 text-xs">
            {[
              { value: '', label: 'Tất cả', count: overview.totalServices, activeClass: 'text-[var(--color-primary)]' },
              { value: 'ACTIVE', label: 'Đang phục vụ', count: overview.activeServices, activeClass: 'text-emerald-700' },
              { value: 'INACTIVE', label: 'Tạm dừng', count: overview.inactiveServices, activeClass: 'text-amber-700' },
            ].map((tab) => {
              const isSelected = selectedStatus === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  onClick={() => selectStatusFilter(tab.value)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition-colors ${
                    isSelected
                      ? `bg-white ${tab.activeClass} font-semibold shadow-xs`
                      : 'text-[var(--color-muted)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                      isSelected
                        ? 'bg-[var(--color-surface-soft)] text-[var(--color-ink)]'
                        : 'bg-white/70 text-[var(--color-muted)]'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Category & Sort controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5">
              <label htmlFor="service-category-select" className="text-xs font-medium text-[var(--color-muted)]">
                Danh mục:
              </label>
              <select
                id="service-category-select"
                value={selectedCategory}
                onChange={(e) => {
                  setSelectedCategory(e.target.value);
                  setPage(0);
                }}
                className="h-10 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)]"
              >
                <option value="">Tất cả danh mục</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <label htmlFor="service-sort-select" className="text-xs font-medium text-[var(--color-muted)]">
                Sắp xếp:
              </label>
              <select
                id="service-sort-select"
                value={selectedSort}
                onChange={(e) => {
                  setSelectedSort(e.target.value);
                  setPage(0);
                }}
                className="h-10 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs font-medium text-[var(--color-ink)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary-soft)]"
              >
                <option value="name,asc">Tên (A → Z)</option>
                <option value="name,desc">Tên (Z → A)</option>
                <option value="unitPrice,asc">Giá tăng dần</option>
                <option value="unitPrice,desc">Giá giảm dần</option>
                <option value="id,desc">Mới nhất</option>
              </select>
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-[var(--color-border)] px-3 text-xs font-medium text-[var(--color-muted)] transition-colors hover:border-rose-300 hover:text-rose-600"
                title="Xóa toàn bộ bộ lọc"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        {/* Applied filter pills bar */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border-subtle)] pt-2.5 text-xs text-[var(--color-muted)]">
            <span className="font-medium text-[var(--color-ink)]">Đang áp dụng:</span>
            {selectedStatus && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-ink)]">
                Trạng thái: <strong>{selectedStatus === 'ACTIVE' ? 'Đang phục vụ' : 'Tạm dừng'}</strong>
                <button
                  type="button"
                  onClick={() => selectStatusFilter('')}
                  className="ml-1 text-[var(--color-muted)] hover:text-rose-500"
                  title="Bỏ lọc trạng thái"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedCategory && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-ink)]">
                Danh mục:{' '}
                <strong>
                  {categories.find((c) => String(c.id) === String(selectedCategory))?.name || selectedCategory}
                </strong>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('');
                    setPage(0);
                  }}
                  className="ml-1 text-[var(--color-muted)] hover:text-rose-500"
                  title="Bỏ lọc danh mục"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
            {selectedSort !== 'name,asc' && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs text-[var(--color-ink)]">
                Sắp xếp:{' '}
                <strong>
                  {selectedSort === 'name,desc'
                    ? 'Tên (Z → A)'
                    : selectedSort === 'unitPrice,asc'
                    ? 'Giá tăng dần'
                    : selectedSort === 'unitPrice,desc'
                    ? 'Giá giảm dần'
                    : 'Mới nhất'}
                </strong>
                <button
                  type="button"
                  onClick={() => setSelectedSort('name,asc')}
                  className="ml-1 text-[var(--color-muted)] hover:text-rose-500"
                  title="Về sắp xếp mặc định"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}
          </div>
        )}
      </div>

      {/* ── Error Banner ────────────────────────────────────────── */}
      {error && (
        <ErrorBanner
          message={error}
          action={
            <button
              type="button"
              onClick={handleRefresh}
              className="text-xs font-semibold underline hover:no-underline"
            >
              Thử lại
            </button>
          }
        />
      )}

      {/* ── Main Content Area ───────────────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="animate-pulse overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white"
            >
              <div className="aspect-[16/10] w-full bg-gray-100" />
              <div className="space-y-3 p-4">
                <div className="h-5 w-3/4 rounded-md bg-gray-200" />
                <div className="h-4 w-full rounded-md bg-gray-100" />
                <div className="flex items-center justify-between border-t border-gray-100 pt-3">
                  <div className="h-6 w-28 rounded-md bg-gray-200" />
                  <div className="h-7 w-20 rounded-lg bg-gray-100" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-white p-12 text-center">
          <EmptyState
            title="Không tìm thấy dịch vụ nào"
            description={
              hasActiveFilters
                ? 'Không có dịch vụ nào phù hợp với bộ lọc hiện tại. Bạn có thể chọn danh mục hoặc trạng thái khác.'
                : 'Cơ sở homestay này hiện chưa có dịch vụ nào trong danh mục.'
            }
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-primary-hover)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Xóa bộ lọc</span>
                </button>
              ) : (
                <Link
                  to="/manager/services/create"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-primary-hover)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Khai báo dịch vụ đầu tiên</span>
                </Link>
              )
            }
          />
        </div>
      ) : viewMode === 'grid' ? (
        /* ── Grid View (Thẻ dịch vụ kèm ảnh bìa + bật/tắt 1-click) ── */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((service) => {
            const isActive = service.status === 'ACTIVE';
            const isToggling = Boolean(togglingMap[service.id]);
            const mediaCount = service.media?.length || 0;
            const ServiceIcon = getServiceIcon(service.name);

            return (
              <article
                key={service.id}
                className={`group flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition-all duration-200 hover:shadow-md ${
                  isActive
                    ? 'border-[var(--color-border)] hover:border-[var(--color-primary)]/40'
                    : 'border-[var(--color-border)] opacity-90'
                }`}
              >
                {/* Cover Media Banner */}
                <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--color-surface-soft)]">
                  {service.coverImageUrl ? (
                    <button
                      type="button"
                      onClick={() => setMediaModalService(service)}
                      className="block h-full w-full text-left focus:outline-none"
                      title="Bấm để quản lý hình ảnh dịch vụ"
                    >
                      <img
                        src={fileUrl(service.coverImageUrl)}
                        alt={service.name}
                        className={`h-full w-full object-cover transition-transform duration-300 group-hover:scale-105 ${
                          isActive ? '' : 'grayscale-[35%]'
                        }`}
                      />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMediaModalService(service)}
                      className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[var(--color-surface)] to-[var(--color-surface-soft)] px-4 text-center transition-colors hover:from-[var(--color-primary-soft)]/50 hover:to-[var(--color-surface-soft)]"
                      title="Thêm ảnh minh họa cho dịch vụ này"
                    >
                      <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white text-[var(--color-muted)] shadow-xs ring-1 ring-[var(--color-border)] transition-colors group-hover:text-[var(--color-primary)]">
                        <ServiceIcon className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-body)] shadow-xs ring-1 ring-[var(--color-border)]">
                        <ImagePlus className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                        <span>Thêm ảnh dịch vụ</span>
                      </span>
                    </button>
                  )}

                  {/* Top-left Category Badge */}
                  <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-xs">
                    <Tag className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                    <span>{service.categoryName || 'Khác'}</span>
                  </span>

                  {/* Top-right Status Badge */}
                  <div className="pointer-events-none absolute right-3 top-3">
                    <StatusBadge type="service" status={service.status} />
                  </div>

                  {/* Bottom-right Photo Manager Button */}
                  <button
                    type="button"
                    onClick={() => setMediaModalService(service)}
                    className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-lg bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs transition hover:bg-black/80"
                    title="Quản lý hình ảnh dịch vụ"
                  >
                    <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{mediaCount > 0 ? `${mediaCount} ảnh` : 'Ảnh'}</span>
                  </button>
                </div>

                {/* Card Body */}
                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <h3 className="text-base font-bold text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-primary)]">
                      {service.name}
                    </h3>
                    {service.description ? (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--color-muted)]">
                        {service.description}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs italic text-gray-400">
                        Chưa có mô tả chi tiết cho dịch vụ này
                      </p>
                    )}
                  </div>

                  {/* Price + Quick Toggle + Edit */}
                  <div className="mt-4 space-y-3 border-t border-[var(--color-border)] pt-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                          Đơn giá
                        </span>
                        <div className="mt-0.5 flex items-baseline gap-1">
                          <span className="text-lg font-extrabold text-[var(--color-primary)]">
                            {formatVnd(service.unitPrice)}
                          </span>
                          <span className="text-xs font-medium text-[var(--color-muted)]">
                            / {service.unit}
                          </span>
                        </div>
                      </div>

                      <Link
                        to={`/manager/services/${service.id}/edit`}
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] shadow-xs transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa</span>
                      </Link>
                    </div>

                    {/* Quick 1-click Active/Inactive Switch */}
                    <div className="flex items-center justify-between rounded-xl bg-[var(--color-surface)] px-3 py-2">
                      <span className="text-xs font-medium text-[var(--color-body)]">
                        {isActive ? 'Đang mở phục vụ' : 'Đang tạm ngừng'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        aria-label={`${isActive ? 'Tạm ngừng' : 'Mở phục vụ'} dịch vụ ${service.name}`}
                        disabled={isToggling}
                        onClick={() => handleQuickToggleStatus(service)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 disabled:cursor-wait disabled:opacity-60 ${
                          isActive ? 'bg-emerald-500' : 'bg-gray-300'
                        }`}
                        title={isActive ? 'Bấm để tạm ngừng dịch vụ' : 'Bấm để mở phục vụ lại'}
                      >
                        <span
                          className={`inline-flex h-4.5 w-4.5 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
                            isActive ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        >
                          {isToggling && (
                            <LoaderCircle className="h-3 w-3 animate-spin text-[var(--color-muted)]" />
                          )}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* ── Table View (Có thumbnail ảnh + công tắc bật/tắt 1-click) ── */
        <div className="overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-[var(--color-ink)]">
              <thead className="border-b border-[var(--color-border)] bg-[var(--color-surface)] text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-3.5">Dịch vụ</th>
                  <th className="px-4 py-3.5">Danh mục</th>
                  <th className="px-4 py-3.5">Đơn vị</th>
                  <th className="px-4 py-3.5 text-right">Đơn giá</th>
                  <th className="px-4 py-3.5 text-center">Mở phục vụ</th>
                  <th className="px-4 py-3.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {services.map((service) => {
                  const isActive = service.status === 'ACTIVE';
                  const isToggling = Boolean(togglingMap[service.id]);
                  const mediaCount = service.media?.length || 0;
                  const ServiceIcon = getServiceIcon(service.name);

                  return (
                    <tr
                      key={service.id}
                      className="transition-colors hover:bg-[var(--color-surface)]/70"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setMediaModalService(service)}
                            title={mediaCount > 0 ? `Quản lý ${mediaCount} ảnh` : 'Thêm ảnh dịch vụ'}
                            className="group/thumb relative h-11 w-14 shrink-0 overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] transition hover:border-[var(--color-primary)]"
                          >
                            {service.coverImageUrl ? (
                              <>
                                <img
                                  src={fileUrl(service.coverImageUrl)}
                                  alt={service.name}
                                  className="h-full w-full object-cover"
                                />
                                {mediaCount > 1 && (
                                  <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 text-[9px] font-bold text-white">
                                    {mediaCount}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span className="grid h-full w-full place-items-center text-[var(--color-muted)] group-hover/thumb:text-[var(--color-primary)]">
                                <ServiceIcon className="h-4.5 w-4.5" strokeWidth={1.6} aria-hidden="true" />
                              </span>
                            )}
                          </button>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-sm text-[var(--color-ink)]">
                                {service.name}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--color-muted)]">
                                #{service.id}
                              </span>
                            </div>
                            {service.description ? (
                              <div className="mt-0.5 line-clamp-1 text-xs text-[var(--color-muted)]">
                                {service.description}
                              </div>
                            ) : (
                              <div className="mt-0.5 text-[11px] italic text-gray-400">
                                Chưa có mô tả
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-surface)] px-2 py-0.5 text-xs text-[var(--color-body)]">
                          <Tag className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                          <span>{service.categoryName || 'Khác'}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 font-medium text-[var(--color-muted)]">
                        {service.unit}
                      </td>

                      <td className="px-4 py-3 text-right text-sm font-bold text-[var(--color-primary)]">
                        {formatVnd(service.unitPrice)}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isActive}
                            aria-label={`${isActive ? 'Tạm ngừng' : 'Mở phục vụ'} dịch vụ ${service.name}`}
                            disabled={isToggling}
                            onClick={() => handleQuickToggleStatus(service)}
                            className={`relative inline-flex h-5.5 w-10 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/40 disabled:cursor-wait disabled:opacity-60 ${
                              isActive ? 'bg-emerald-500' : 'bg-gray-300'
                            }`}
                            title={isActive ? 'Bấm để tạm ngừng' : 'Bấm để mở phục vụ'}
                          >
                            <span
                              className={`inline-flex h-4 w-4 transform items-center justify-center rounded-full bg-white shadow-xs transition-transform ${
                                isActive ? 'translate-x-5' : 'translate-x-1'
                              }`}
                            >
                              {isToggling && (
                                <LoaderCircle className="h-2.5 w-2.5 animate-spin text-[var(--color-muted)]" />
                              )}
                            </span>
                          </button>
                          <StatusBadge type="service" status={service.status} />
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMediaModalService(service)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-body)] shadow-xs transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                            title="Quản lý ảnh dịch vụ"
                          >
                            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{mediaCount}</span>
                          </button>
                          <Link
                            to={`/manager/services/${service.id}/edit`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] shadow-xs transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)]"
                          >
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            <span>Sửa</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── Pagination Controls ─────────────────────────────────── */}
      {pagination.totalPages > 1 && (
        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--color-border)] bg-white px-5 py-3.5 text-xs text-[var(--color-muted)] shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            Hiển thị{' '}
            <strong className="font-semibold text-[var(--color-ink)]">
              {pagination.page * pagination.size + 1}
            </strong>{' '}
            -{' '}
            <strong className="font-semibold text-[var(--color-ink)]">
              {Math.min((pagination.page + 1) * pagination.size, pagination.totalElements)}
            </strong>{' '}
            trong tổng số{' '}
            <strong className="font-semibold text-[var(--color-ink)]">
              {pagination.totalElements}
            </strong>{' '}
            dịch vụ phù hợp
          </div>

          <div className="flex items-center gap-1.5 self-center sm:self-auto">
            <button
              type="button"
              disabled={pagination.first || page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] px-2.5 font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Trước</span>
            </button>

            <div className="flex items-center gap-1">
              {Array.from({ length: pagination.totalPages }).map((_, i) => {
                if (
                  i === 0 ||
                  i === pagination.totalPages - 1 ||
                  (i >= page - 1 && i <= page + 1)
                ) {
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setPage(i)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                        page === i
                          ? 'bg-[var(--color-primary)] text-white shadow-xs'
                          : 'border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface)]'
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                }
                if (i === page - 2 || i === page + 2) {
                  return (
                    <span key={i} className="px-1 text-gray-400">
                      ...
                    </span>
                  );
                }
                return null;
              })}
            </div>

            <button
              type="button"
              disabled={pagination.last || page >= pagination.totalPages - 1}
              onClick={() => setPage((p) => p + 1)}
              className="flex h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] px-2.5 font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>Sau</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* ── Quick Photo Manager Modal (Quản lý ảnh trực tiếp từ danh sách) ── */}
      {mediaModalService && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-media-modal-title"
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
        >
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMediaModalService(null)}
          />
          <div className="relative z-10 flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Camera className="h-5 w-5 text-[var(--color-primary)]" aria-hidden="true" />
                  <h2
                    id="service-media-modal-title"
                    className="truncate text-lg font-bold text-[var(--color-ink)]"
                  >
                    Hình ảnh dịch vụ — {mediaModalService.name}
                  </h2>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  Ảnh đầu tiên làm ảnh đại diện trên trang homestay và mục đặt dịch vụ của khách (tối đa 10 tệp).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMediaModalService(null)}
                className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="overflow-y-auto p-6">
              <MediaManager
                ownerType="SERVICE"
                ownerId={mediaModalService.id}
                media={mediaModalService.media || []}
                onChange={(nextMedia) => handleServiceMediaChange(mediaModalService.id, nextMedia)}
              />
            </div>

            <div className="flex items-center justify-end border-t border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-3">
              <button
                type="button"
                onClick={() => setMediaModalService(null)}
                className="min-h-10 rounded-xl bg-[var(--color-ink)] px-4 text-xs font-semibold text-white hover:opacity-90"
              >
                Hoàn tất
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
