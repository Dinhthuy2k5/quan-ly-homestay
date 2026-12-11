import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  BedDouble,
  CalendarDays,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { fetchHomestays, searchAvailableRooms } from '../api';
import PropertyCard from '../../../components/ui/PropertyCard';
import EmptyState from '../../../components/ui/EmptyState';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import SkeletonGrid from '../../../components/ui/Skeleton';
import Button from '../../../components/ui/Button';
import { getErrorMessage } from '../../../lib/errors';
import { fileUrl } from '../../../lib/api/client';
import { formatDate, formatVnd, getNextDate } from '../../../lib/format';

const PAGE_SIZE = 12;

function getTodayStr() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function AvailableRoomCard({ room, checkIn, checkOut, guests }) {
  const nights = room.quotedNights || [];
  const detailQuery = new URLSearchParams({ checkIn, checkOut, guests: String(guests) });
  return (
    <Link
      to={`/rooms/${room.roomId}?${detailQuery}`}
      className="group block rounded-[var(--radius-md)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:outline-offset-2"
    >
      <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-soft)]">
        {room.coverImageUrl ? (
          <img
            src={fileUrl(room.coverImageUrl)}
            alt={room.roomName}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
          />
        ) : (
          <div className="grid h-full place-items-center text-[var(--color-muted)]">
            <BedDouble className="h-12 w-12 stroke-[1.2]" />
          </div>
        )}
      </div>
      <div className="mt-3 space-y-1">
        <div className="flex items-start justify-between gap-3">
          <h2 className="truncate font-semibold text-[var(--color-ink)] group-hover:text-[var(--color-primary)]">
            {room.roomName}
          </h2>
          <span className="shrink-0 text-sm font-semibold tabular-nums">
            {formatVnd(room.roomTotalPrice)}
          </span>
        </div>
        <p className="flex items-center gap-1 text-sm text-[var(--color-muted)]">
          <MapPin className="h-3.5 w-3.5 shrink-0" />
          {room.homestayName} · {room.roomTypeName}
        </p>
        <p className="flex items-center gap-1 text-sm text-[var(--color-muted)]">
          <Users className="h-3.5 w-3.5" />
          Tối đa {room.maxGuests} khách <span aria-hidden="true">·</span> {nights.length} đêm
        </p>
        {room.amenities?.length > 0 && (
          <p className="truncate pt-1 text-xs text-[var(--color-body)]">
            {room.amenities.slice(0, 3).join(' · ')}
            {room.amenities.length > 3 ? ` · +${room.amenities.length - 3}` : ''}
          </p>
        )}
        <p className="pt-1 text-xs text-[var(--color-muted)]">
          {nights.length
            ? `${formatVnd(room.roomTotalPrice)} tổng cộng · ${formatVnd(Math.round(room.roomTotalPrice / nights.length))} trung bình/đêm`
            : 'Giá theo ngày lưu trú'}
        </p>
      </div>
    </Link>
  );
}

function SearchFilterPanel({
  initialHomestayId,
  initialProvince,
  initialKeyword,
  initialCheckIn,
  initialCheckOut,
  initialGuests,
  homestayGroups,
  allHomestayCount,
  onApply,
  onReset,
}) {
  const [todayStr] = useState(() => getTodayStr());
  const [selectedTarget, setSelectedTarget] = useState(() => {
    if (initialHomestayId) return `homestay:${initialHomestayId}`;
    if (initialProvince) return `province:${initialProvince}`;
    return '';
  });
  const [keywordInput, setKeywordInput] = useState(initialKeyword);
  const [checkInInput, setCheckInInput] = useState(initialCheckIn);
  const [checkOutInput, setCheckOutInput] = useState(initialCheckOut);
  const [guestsInput, setGuestsInput] = useState(initialGuests);
  const [validationError, setValidationError] = useState('');

  const hasAnyFilter = Boolean(
    selectedTarget || keywordInput.trim() || checkInInput || checkOutInput || guestsInput !== 2
  );

  const handleCheckInChange = (nextCheckIn) => {
    setCheckInInput(nextCheckIn);
    setValidationError('');
    if (nextCheckIn && checkOutInput && checkOutInput <= nextCheckIn) {
      setCheckOutInput(getNextDate(nextCheckIn));
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    setValidationError('');

    if (Boolean(checkInInput) !== Boolean(checkOutInput)) {
      setValidationError('Vui lòng chọn cả ngày nhận phòng và ngày trả phòng (hoặc bỏ trống cả hai để xem tất cả cơ sở).');
      return;
    }
    if (checkInInput && checkOutInput && checkOutInput <= checkInInput) {
      setValidationError('Ngày trả phòng phải sau ngày nhận phòng ít nhất 1 đêm.');
      return;
    }

    let nextHomestayId = '';
    let nextProvince = '';
    if (selectedTarget.startsWith('homestay:')) {
      nextHomestayId = selectedTarget.slice('homestay:'.length);
    } else if (selectedTarget.startsWith('province:')) {
      nextProvince = selectedTarget.slice('province:'.length);
    }

    onApply({
      homestayId: nextHomestayId,
      province: nextProvince,
      keyword: keywordInput.trim(),
      checkIn: checkInInput,
      checkOut: checkOutInput,
      guests: guestsInput,
    });
  };

  return (
    <section
      aria-label="Tìm kiếm và lọc phòng trống"
      className="rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-[var(--shadow-1)] sm:p-4"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1fr_0.85fr_auto] lg:items-end">
          {/* 1. Cơ sở / Khu vực */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--color-body)]">
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
              <MapPin className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              Khu vực / Cơ sở
            </span>
            <select
              value={selectedTarget}
              onChange={(e) => setSelectedTarget(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-3 text-sm font-medium text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] focus:bg-white cursor-pointer"
            >
              <option value="">
                Tất cả cơ sở {allHomestayCount > 0 ? `(${allHomestayCount})` : ''}
              </option>
              {homestayGroups.length > 0 && (
                <optgroup label="Theo tỉnh / thành phố">
                  {homestayGroups.map(({ province, items }) => (
                    <option key={`prov-${province}`} value={`province:${province}`}>
                      Tất cả tại {province} ({items.length})
                    </option>
                  ))}
                </optgroup>
              )}
              {homestayGroups.map(({ province, items }) => (
                <optgroup key={`grp-${province}`} label={province}>
                  {items.map((hs) => (
                    <option key={hs.id} value={`homestay:${hs.id}`}>
                      {hs.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {/* 2. Từ khóa (hữu ích khi duyệt homestay) */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--color-body)]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
              Từ khóa
            </span>
            <input
              type="search"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Tên homestay, địa danh..."
              className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-3 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-muted)] outline-none transition focus:border-[var(--color-ink)] focus:bg-white"
            />
          </label>

          {/* 3. Ngày nhận phòng */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--color-body)]">
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
              <CalendarDays className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              Nhận phòng
            </span>
            <input
              type="date"
              min={todayStr}
              value={checkInInput}
              onChange={(e) => handleCheckInChange(e.target.value)}
              className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-3 text-sm font-medium tabular-nums text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] focus:bg-white"
            />
          </label>

          {/* 4. Ngày trả phòng */}
          <label className="flex flex-col gap-1 text-xs font-semibold text-[var(--color-body)]">
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
              <CalendarDays className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              Trả phòng
            </span>
            <input
              type="date"
              min={checkInInput ? getNextDate(checkInInput) : todayStr}
              value={checkOutInput}
              onChange={(e) => {
                setCheckOutInput(e.target.value);
                setValidationError('');
              }}
              className="min-h-11 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-3 text-sm font-medium tabular-nums text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] focus:bg-white"
            />
          </label>

          {/* 5. Số khách */}
          <div className="flex flex-col gap-1">
            <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
              <Users className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
              Khách
            </span>
            <div className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/60 px-2.5">
              <button
                type="button"
                onClick={() => setGuestsInput((g) => Math.max(1, g - 1))}
                disabled={guestsInput <= 1}
                aria-label="Giảm số khách"
                className="grid h-7 w-7 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-ink)] transition hover:border-[var(--color-ink)] disabled:opacity-35 cursor-pointer"
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span className="text-sm font-semibold tabular-nums text-[var(--color-ink)]">
                {guestsInput}
              </span>
              <button
                type="button"
                onClick={() => setGuestsInput((g) => Math.min(20, g + 1))}
                disabled={guestsInput >= 20}
                aria-label="Tăng số khách"
                className="grid h-7 w-7 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-ink)] transition hover:border-[var(--color-ink)] disabled:opacity-35 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* 6. Nút tìm & đặt lại */}
          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-1">
            <button
              type="submit"
              className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-bold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] lg:flex-none cursor-pointer"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>Tìm kiếm</span>
            </button>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={onReset}
                title="Đặt lại bộ lọc"
                aria-label="Đặt lại bộ lọc"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-muted)] transition hover:border-[var(--color-border-strong)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {validationError && (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            {validationError}
          </p>
        )}
      </form>
    </section>
  );
}

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const province = searchParams.get('province')?.trim() || '';
  const keyword = searchParams.get('keyword')?.trim() || '';
  const checkIn = searchParams.get('checkIn') || '';
  const checkOut = searchParams.get('checkOut') || '';
  const guests = Math.max(1, Number(searchParams.get('guests') || 2));
  const homestayId = searchParams.get('homestayId') || '';
  const hasDates = Boolean(checkIn && checkOut);
  const incompleteDates = Boolean(checkIn) !== Boolean(checkOut);

  const [allHomestays, setAllHomestays] = useState([]);
  const [items, setItems] = useState([]);
  const [totalElements, setTotalElements] = useState(0);
  const [nextPage, setNextPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [priceSort, setPriceSort] = useState('');

  // Tải danh mục tất cả cơ sở đang hoạt động 1 lần để bộ lọc Cơ sở/Tỉnh luôn đầy đủ
  useEffect(() => {
    let active = true;
    fetchHomestays({ page: 0, size: 100 })
      .then((res) => {
        if (active) setAllHomestays(res.items || []);
      })
      .catch(() => {
        // Không chặn trang tìm kiếm nếu danh mục phụ lỗi
      });
    return () => {
      active = false;
    };
  }, []);

  const homestayGroups = useMemo(() => {
    const byProvince = new Map();
    for (const hs of allHomestays) {
      const p = hs.province?.trim() || 'Khu vực khác';
      if (!byProvince.has(p)) byProvince.set(p, []);
      byProvince.get(p).push(hs);
    }
    return [...byProvince.entries()].map(([p, list]) => ({ province: p, items: list }));
  }, [allHomestays]);

  const homestayById = useMemo(() => {
    const map = new Map();
    for (const hs of allHomestays) {
      map.set(String(hs.id), hs);
    }
    return map;
  }, [allHomestays]);

  const needsClientRoomFiltering = hasDates && !homestayId && Boolean(province || keyword);

  const search = useCallback(
    (page = 0) =>
      hasDates
        ? searchAvailableRooms({
            homestayId: homestayId || undefined,
            checkInDate: checkIn,
            checkOutDate: checkOut,
            guestCount: guests,
            page,
            size: needsClientRoomFiltering ? 100 : PAGE_SIZE,
          })
        : fetchHomestays({
            province,
            keyword,
            page,
            size: homestayId ? 100 : PAGE_SIZE,
          }),
    [hasDates, province, keyword, homestayId, checkIn, checkOut, guests, needsClientRoomFiltering]
  );

  useEffect(() => {
    let active = true;
    if (incompleteDates) {
      return () => {
        active = false;
      };
    }
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const result = await search(0);
        if (!active) return;
        setItems(result.items || []);
        setTotalElements(result.totalElements || 0);
        setNextPage(1);
        setHasMore((result.totalPages || 0) > 1);
      } catch (err) {
        if (!active) return;
        setItems([]);
        setTotalElements(0);
        setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [search, incompleteDates, reloadKey]);

  const loadMore = async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError('');
    try {
      const result = await search(nextPage);
      setItems((current) => [...current, ...(result.items || [])]);
      setNextPage((page) => page + 1);
      setHasMore(nextPage + 1 < (result.totalPages || 0));
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const displayedItems = useMemo(() => {
    let list = items;

    if (!hasDates && homestayId) {
      list = list.filter((hs) => String(hs.id) === homestayId);
    }

    if (hasDates && (province || keyword)) {
      const normalizedKeyword = keyword.toLowerCase();
      list = list.filter((room) => {
        const hs = homestayById.get(String(room.homestayId));
        if (province) {
          const roomProvince = hs?.province?.trim() || '';
          if (roomProvince && roomProvince.toLowerCase() !== province.toLowerCase()) {
            return false;
          }
        }
        if (normalizedKeyword) {
          const haystack = [room.roomName, room.homestayName, room.roomTypeName, hs?.province]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(normalizedKeyword)) return false;
        }
        return true;
      });
    }

    if (hasDates && priceSort) {
      return [...list].sort((a, b) =>
        priceSort === 'asc'
          ? (a.roomTotalPrice ?? Number.MAX_SAFE_INTEGER) - (b.roomTotalPrice ?? Number.MAX_SAFE_INTEGER)
          : (b.roomTotalPrice ?? -1) - (a.roomTotalPrice ?? -1)
      );
    }

    return list;
  }, [items, hasDates, homestayId, province, keyword, homestayById, priceSort]);

  const visibleCount = needsClientRoomFiltering || (!hasDates && homestayId)
    ? displayedItems.length
    : totalElements;

  const selectedHomestayName = homestayId
    ? homestayById.get(homestayId)?.name ||
      items.find((item) => String(item.homestayId ?? item.id) === homestayId)?.homestayName ||
      `Cơ sở #${homestayId}`
    : '';

  const applyFilters = ({ homestayId: nextHs, province: nextProv, keyword: nextKw, checkIn: nextIn, checkOut: nextOut, guests: nextGuests }) => {
    const next = new URLSearchParams();
    if (nextHs) next.set('homestayId', nextHs);
    if (nextProv) next.set('province', nextProv);
    if (nextKw) next.set('keyword', nextKw);
    if (nextIn && nextOut) {
      next.set('checkIn', nextIn);
      next.set('checkOut', nextOut);
      next.set('guests', String(nextGuests || 2));
    }
    setSearchParams(next);
  };

  const removeParam = (keys) => {
    const next = new URLSearchParams(searchParams);
    keys.forEach((k) => next.delete(k));
    setSearchParams(next);
  };

  const resetAll = () => {
    setPriceSort('');
    setSearchParams({}, { replace: true });
  };

  const headingTitle = selectedHomestayName || [province, keyword].filter(Boolean).join(' · ') || (hasDates ? 'Phòng còn trống trên toàn hệ thống' : 'Tất cả homestay');
  const filterKey = `${homestayId}|${province}|${keyword}|${checkIn}|${checkOut}|${guests}`;

  const activeChips = [
    selectedHomestayName && {
      key: 'homestayId',
      label: `Cơ sở: ${selectedHomestayName}`,
      onRemove: () => removeParam(['homestayId']),
    },
    province && {
      key: 'province',
      label: `Khu vực: ${province}`,
      onRemove: () => removeParam(['province']),
    },
    keyword && {
      key: 'keyword',
      label: `Từ khóa: "${keyword}"`,
      onRemove: () => removeParam(['keyword']),
    },
    hasDates && {
      key: 'dates',
      label: `${formatDate(checkIn)} – ${formatDate(checkOut)} · ${guests} khách`,
      onRemove: () => removeParam(['checkIn', 'checkOut', 'guests']),
    },
  ].filter(Boolean);

  return (
    <main className="space-y-6 pb-8">
      <header className="space-y-1.5">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--color-primary)]">
          <Search aria-hidden="true" className="h-3.5 w-3.5" />
          <span>{hasDates ? 'Tìm phòng trống theo ngày' : 'Khám phá hệ thống homestay'}</span>
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
          {headingTitle}
        </h1>
      </header>

      <SearchFilterPanel
        key={filterKey}
        initialHomestayId={homestayId}
        initialProvince={province}
        initialKeyword={keyword}
        initialCheckIn={checkIn}
        initialCheckOut={checkOut}
        initialGuests={guests}
        homestayGroups={homestayGroups}
        allHomestayCount={allHomestays.length}
        onApply={applyFilters}
        onReset={resetAll}
      />

      {/* Thanh trạng thái kết quả, chip bộ lọc đang áp dụng & sắp xếp giá */}
      {!incompleteDates && (
        <div className="flex flex-col gap-3 border-b border-[var(--color-border)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            {!loading && !error && (
              <span className="text-sm font-medium text-[var(--color-body)]">
                Tìm thấy <strong className="text-[var(--color-ink)] tabular-nums">{visibleCount}</strong>{' '}
                {hasDates ? 'phòng còn trống' : 'cơ sở homestay'}
              </span>
            )}

            {activeChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-ink)]"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Xóa bộ lọc ${chip.label}`}
                  className="grid h-4 w-4 place-items-center rounded-full text-[var(--color-muted)] hover:bg-black/10 hover:text-[var(--color-ink)] cursor-pointer"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>

          {hasDates && displayedItems.length > 1 && (
            <label className="inline-flex items-center gap-2 self-start text-xs font-semibold text-[var(--color-body)] sm:self-auto">
              <ArrowUpDown className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
              <span>Sắp xếp:</span>
              <select
                value={priceSort}
                onChange={(e) => setPriceSort(e.target.value)}
                className="min-h-9 rounded-full border border-[var(--color-border)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] outline-none focus:border-[var(--color-ink)] cursor-pointer"
              >
                <option value="">Mặc định</option>
                <option value="asc">Giá thấp đến cao</option>
                <option value="desc">Giá cao đến thấp</option>
              </select>
            </label>
          )}
        </div>
      )}

      {incompleteDates && (
        <ErrorBanner
          message="Vui lòng chọn cả ngày nhận phòng và ngày trả phòng để tìm phòng trống."
          onRetry={() => removeParam(['checkIn', 'checkOut', 'guests'])}
        />
      )}

      {loading && !incompleteDates && <SkeletonGrid count={8} />}

      {!loading && error && (
        <ErrorBanner
          message={error}
          onRetry={() => {
            setLoading(true);
            setError('');
            setReloadKey((key) => key + 1);
          }}
        />
      )}

      {!loading && !error && !incompleteDates && displayedItems.length === 0 && (
        <EmptyState
          title={hasDates ? 'Không có phòng trống trong khoảng ngày này' : 'Không tìm thấy homestay phù hợp'}
          description={
            hasDates
              ? 'Hãy thử đổi ngày nhận – trả phòng, giảm số khách hoặc chuyển sang tất cả cơ sở ngay trên thanh tìm kiếm phía trên.'
              : 'Thử chọn tỉnh/thành khác hoặc xóa từ khóa để xem toàn bộ cơ sở đang mở đón khách.'
          }
          actionLabel="Đặt lại bộ lọc"
          onAction={resetAll}
        />
      )}

      {!loading && !error && !incompleteDates && displayedItems.length > 0 && (
        <>
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {displayedItems.map((item) =>
              hasDates ? (
                <AvailableRoomCard
                  key={item.roomId}
                  room={item}
                  checkIn={checkIn}
                  checkOut={checkOut}
                  guests={guests}
                />
              ) : (
                <PropertyCard key={item.id} homestay={item} />
              )
            )}
          </div>
          {error && <ErrorBanner message={error} onRetry={loadMore} />}
          {hasMore && !needsClientRoomFiltering && !( !hasDates && homestayId ) && (
            <div className="flex justify-center py-4">
              <Button variant="secondary" size="md" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Đang tải…' : 'Xem thêm'}
              </Button>
            </div>
          )}
        </>
      )}
    </main>
  );
}

export default SearchResultsPage;
