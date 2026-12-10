import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  CreditCard,
  Headphones,
  Home,
  MapPin,
  Minus,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trees,
  Users,
} from 'lucide-react';
import { fetchHomestays } from '../api';
import EmptyState from '../../../components/ui/EmptyState';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import SkeletonGrid from '../../../components/ui/Skeleton';
import { useAuth } from '../../auth/context/useAuth';
import { fileUrl } from '../../../lib/api/client';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE, PROVINCE_DESCRIPTIONS } from '../../../lib/constants';
import { getErrorMessage } from '../../../lib/errors';

function toLocalDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDefaultDates() {
  const today = new Date();
  const checkIn = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  const checkOut = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 3);
  return {
    todayStr: toLocalDateStr(today),
    defaultCheckIn: toLocalDateStr(checkIn),
    defaultCheckOut: toLocalDateStr(checkOut),
  };
}

const VALUE_PILLARS = [
  {
    icon: ShieldCheck,
    title: 'Đặt trực tiếp, minh bạch giá từng đêm',
    description:
      'Xem rõ bảng giá chi tiết theo ngày thường, cuối tuần và mùa cao điểm ngay trước khi xác nhận — không qua trung gian, không phụ phí ẩn.',
    accent: 'bg-rose-50 text-[var(--color-primary)]',
  },
  {
    icon: CreditCard,
    title: 'Giữ chỗ tức thì & Cọc an toàn',
    description:
      'Hỗ trợ thanh toán đặt cọc trực tuyến qua VNPay tự động xác nhận trong vài giây hoặc chuyển khoản ngân hàng minh bạch có đối soát.',
    accent: 'bg-emerald-50 text-emerald-700',
  },
  {
    icon: Sparkles,
    title: 'Bản sắc địa phương, chuẩn mực đồng bộ',
    description:
      'Mỗi cơ sở mang kiến trúc và câu chuyện vùng miền riêng nhưng đồng nhất tiện nghi phòng, quy chuẩn nhận/trả phòng và vệ sinh.',
    accent: 'bg-amber-50 text-amber-700',
  },
  {
    icon: Headphones,
    title: 'Dịch vụ bản địa & Hỗ trợ trực tiếp',
    description:
      'Đặt kèm bữa sáng, tiệc BBQ, thuê xe ngay trên đơn lưu trú và liên hệ trực tiếp quản lý cơ sở qua hotline công khai.',
    accent: 'bg-sky-50 text-sky-700',
  },
];

const BOOKING_STEPS = [
  {
    step: '01',
    title: 'Chọn điểm đến & lịch trình',
    description: 'Tìm kiếm theo cơ sở, ngày nhận – trả phòng và số khách để xem chính xác các phòng còn trống.',
  },
  {
    step: '02',
    title: 'Chọn phòng & dịch vụ kèm theo',
    description: 'So sánh không gian, tiện nghi theo loại phòng và thêm các dịch vụ trải nghiệm tại cơ sở.',
  },
  {
    step: '03',
    title: 'Đặt cọc giữ chỗ & tận hưởng',
    description: 'Thanh toán đặt cọc qua VNPay hoặc chuyển khoản, nhận mã đơn tức thì và sẵn sàng cho chuyến đi.',
  },
];

export function HomePage() {
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  const [homestays, setHomestays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [heroIndex, setHeroIndex] = useState(0);

  // Thanh tìm kiếm nổi trong Hero
  const [{ todayStr, defaultCheckIn, defaultCheckOut }] = useState(() => getDefaultDates());
  const [searchHomestayId, setSearchHomestayId] = useState('');
  const [checkIn, setCheckIn] = useState(defaultCheckIn);
  const [checkOut, setCheckOut] = useState(defaultCheckOut);
  const [guests, setGuests] = useState(2);
  const [searchError, setSearchError] = useState('');

  useEffect(() => {
    let active = true;
    fetchHomestays({ page: 0, size: 100 })
      .then((result) => {
        if (!active) return;
        setHomestays(result.items || []);
        setError('');
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const groups = useMemo(() => {
    const byProvince = new Map();
    for (const homestay of homestays) {
      const province = homestay.province?.trim() || 'Các địa điểm khác';
      if (!byProvince.has(province)) byProvince.set(province, []);
      if (byProvince.get(province).length < 8) byProvince.get(province).push(homestay);
    }
    return [...byProvince.entries()].map(([province, items]) => ({ province, items }));
  }, [homestays]);

  // Danh sách slide Hero lấy từ ảnh thật của các cơ sở homestay
  const heroSlides = useMemo(
    () => homestays.filter((item) => Boolean(item.coverImageUrl)).slice(0, 5),
    [homestays]
  );

  // Tự chuyển ảnh Hero mượt mỗi 6.5 giây
  useEffect(() => {
    if (heroSlides.length <= 1) return undefined;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const activeHeroSlide = heroSlides.length > 0 ? heroSlides[heroIndex % heroSlides.length] : null;

  const handleCheckInChange = (nextCheckIn) => {
    setCheckIn(nextCheckIn);
    setSearchError('');
    if (nextCheckIn && checkOut && checkOut <= nextCheckIn) {
      const base = new Date(`${nextCheckIn}T00:00:00`);
      if (!Number.isNaN(base.getTime())) {
        base.setDate(base.getDate() + 1);
        setCheckOut(toLocalDateStr(base));
      }
    }
  };

  const handleHeroSearchSubmit = (event) => {
    event.preventDefault();
    setSearchError('');

    if (checkIn && checkOut && checkOut <= checkIn) {
      setSearchError('Ngày trả phòng phải sau ngày nhận phòng.');
      return;
    }

    const params = new URLSearchParams();
    if (checkIn && checkOut) {
      params.set('checkIn', checkIn);
      params.set('checkOut', checkOut);
      params.set('guests', String(guests));
      if (searchHomestayId) {
        params.set('homestayId', searchHomestayId);
      }
    } else if (searchHomestayId) {
      navigate(`/homestays/${searchHomestayId}`);
      return;
    }

    navigate(`/search?${params.toString()}`);
  };

  const provinceCount = groups.length;
  const homestayCount = homestays.length;

  return (
    <div className="space-y-14 sm:space-y-20 pb-8">
      {/* ── 1. CINEMATIC HERO + THANH TÌM KIẾM NỔI KIỂU AIRBNB ── */}
      <section aria-label="Giới thiệu hệ thống Homestay" className="relative">
        <div className="relative overflow-hidden rounded-[28px] bg-[#18181B] shadow-[var(--shadow-2)]">
          {/* Ảnh nền chuyển mượt từ ảnh thật của hệ thống */}
          <div className="absolute inset-0">
            {heroSlides.length > 0 ? (
              heroSlides.map((slide, idx) => {
                const active = idx === heroIndex % heroSlides.length;
                return (
                  <img
                    key={slide.id}
                    src={fileUrl(slide.coverImageUrl)}
                    alt={slide.name}
                    className={`absolute inset-0 h-full w-full object-cover transition-all duration-1000 ease-out ${
                      active ? 'scale-100 opacity-100' : 'scale-105 opacity-0'
                    }`}
                  />
                );
              })
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-[#27272A] via-[#1F2937] to-[#111827]" />
            )}

            {/* Lớp phủ tối ấm giúp chữ & form tìm kiếm nổi bật tuyệt đối */}
            <div
              className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/45 to-black/25"
              aria-hidden="true"
            />
          </div>

          {/* Nội dung Hero */}
          <div className="relative z-10 flex min-h-[470px] flex-col justify-between px-5 py-8 sm:min-h-[540px] sm:px-10 sm:py-10 lg:px-14 lg:py-12">
            {/* Dòng nhãn thương hiệu + bộ chọn ảnh nền */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                <Trees className="h-3.5 w-3.5 text-[#FF8DA1]" aria-hidden="true" />
                <span>Chuỗi Homestay Nghỉ Dưỡng Bản Địa · Đặt phòng trực tiếp</span>
              </div>

              {activeHeroSlide && (
                <Link
                  to={`/homestays/${activeHeroSlide.id}`}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-white/95 backdrop-blur-md transition hover:bg-black/55"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#FF8DA1]" aria-hidden="true" />
                  <span>
                    {activeHeroSlide.name} · {activeHeroSlide.province}
                  </span>
                  <ArrowRight className="h-3 w-3 opacity-80" aria-hidden="true" />
                </Link>
              )}
            </div>

            {/* Tiêu đề marketing trung tâm */}
            <div className="my-7 max-w-3xl space-y-4">
              <h1 className="text-3xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-[54px]">
                Chạm vào thiên nhiên,
                <br className="hidden sm:inline" /> nghỉ dưỡng trọn vẹn như nhà
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-white/85 sm:text-base lg:text-lg">
                Khám phá bộ sưu tập homestay bản địa tại những điểm đến đẹp nhất vùng cao — xem phòng trống theo ngày thực tế, giá từng đêm rõ ràng và xác nhận đặt cọc nhanh chóng.
              </p>

              {/* Chỉ số thật từ hệ thống */}
              {!loading && homestayCount > 0 && (
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1 text-xs font-medium text-white/90 sm:text-sm">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    <strong>{homestayCount}</strong> cơ sở đang đón khách
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="h-4 w-4 text-amber-300" aria-hidden="true" />
                    <strong>{provinceCount}</strong> điểm đến đặc sắc
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-sky-300" aria-hidden="true" />
                    Nhận phòng {CHECK_IN_TIME} · Trả phòng {CHECK_OUT_DEADLINE}
                  </span>
                </div>
              )}
            </div>

            {/* Thanh tìm kiếm phòng nổi đa phân đoạn kiểu Airbnb */}
            <div className="space-y-3">
              <form
                onSubmit={handleHeroSearchSubmit}
                aria-label="Tìm phòng trống trên toàn hệ thống"
                className="rounded-2xl bg-white p-2.5 shadow-xl lg:rounded-full lg:p-2"
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_0.95fr_auto] lg:items-center lg:gap-0 lg:divide-x lg:divide-[var(--color-border)]">
                  {/* 1. Cơ sở / Điểm đến */}
                  <label className="flex flex-col rounded-xl px-3.5 py-2 transition hover:bg-[var(--color-surface-soft)] lg:rounded-l-full lg:pl-5 cursor-pointer">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
                      Điểm đến / Cơ sở
                    </span>
                    <select
                      value={searchHomestayId}
                      onChange={(e) => setSearchHomestayId(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-sm font-medium text-[var(--color-body)] outline-none cursor-pointer"
                    >
                      <option value="">Tất cả cơ sở ({homestayCount || 'toàn hệ thống'})</option>
                      {groups.map(({ province, items }) => (
                        <optgroup key={province} label={province}>
                          {items.map((hs) => (
                            <option key={hs.id} value={String(hs.id)}>
                              {hs.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </label>

                  {/* 2. Ngày nhận phòng */}
                  <label className="flex flex-col rounded-xl px-3.5 py-2 transition hover:bg-[var(--color-surface-soft)] cursor-pointer">
                    <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
                      <CalendarDays className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                      Nhận phòng
                    </span>
                    <input
                      type="date"
                      min={todayStr}
                      value={checkIn}
                      onChange={(e) => handleCheckInChange(e.target.value)}
                      className="mt-0.5 w-full bg-transparent text-sm font-medium text-[var(--color-body)] outline-none tabular-nums"
                    />
                  </label>

                  {/* 3. Ngày trả phòng */}
                  <label className="flex flex-col rounded-xl px-3.5 py-2 transition hover:bg-[var(--color-surface-soft)] cursor-pointer">
                    <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
                      <CalendarDays className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                      Trả phòng
                    </span>
                    <input
                      type="date"
                      min={checkIn || todayStr}
                      value={checkOut}
                      onChange={(e) => {
                        setCheckOut(e.target.value);
                        setSearchError('');
                      }}
                      className="mt-0.5 w-full bg-transparent text-sm font-medium text-[var(--color-body)] outline-none tabular-nums"
                    />
                  </label>

                  {/* 4. Số khách */}
                  <div className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 transition hover:bg-[var(--color-surface-soft)]">
                    <div className="min-w-0">
                      <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--color-ink)]">
                        <Users className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
                        Khách
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold tabular-nums text-[var(--color-body)]">
                        {guests} khách
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.max(1, g - 1))}
                        disabled={guests <= 1}
                        aria-label="Giảm số khách"
                        className="grid h-7 w-7 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-ink)] transition hover:border-[var(--color-ink)] disabled:opacity-35 cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGuests((g) => Math.min(20, g + 1))}
                        disabled={guests >= 20}
                        aria-label="Tăng số khách"
                        className="grid h-7 w-7 place-items-center rounded-full border border-[var(--color-border-strong)] bg-white text-[var(--color-ink)] transition hover:border-[var(--color-ink)] disabled:opacity-35 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* 5. Nút tìm kiếm */}
                  <div className="sm:col-span-2 lg:col-span-1 lg:pl-2">
                    <button
                      type="submit"
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--color-primary-hover)] lg:rounded-full cursor-pointer"
                    >
                      <Search className="h-4 w-4" aria-hidden="true" />
                      <span>Tìm phòng</span>
                    </button>
                  </div>
                </div>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                {searchError ? (
                  <p role="alert" className="text-xs font-semibold text-rose-200">
                    {searchError}
                  </p>
                ) : (
                  <p className="text-xs text-white/75">
                    Chọn ngày lưu trú để kiểm tra phòng trống tức thì và xem tổng giá từng đêm.
                  </p>
                )}

                {heroSlides.length > 1 && (
                  <div className="flex items-center gap-1.5" aria-label="Chuyển ảnh nổi bật">
                    {heroSlides.map((slide, idx) => {
                      const active = idx === heroIndex % heroSlides.length;
                      return (
                        <button
                          key={slide.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Xem ảnh ${slide.name}`}
                          aria-pressed={active}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            active ? 'w-6 bg-white' : 'w-2 bg-white/45 hover:bg-white/75'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 2. KHÁM PHÁ ĐIỂM ĐẾN NỔI BẬT (BENTO PHOTO SHOWCASE) ── */}
      <section aria-labelledby="destinations-showcase-heading" className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
              Điểm đến nổi bật
            </p>
            <h2
              id="destinations-showcase-heading"
              className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl"
            >
              Những miền nghỉ dưỡng được yêu thích
            </h2>
          </div>
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)] underline-offset-4 hover:text-[var(--color-primary)] hover:underline"
          >
            <span>Xem toàn bộ cơ sở</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        {loading && <SkeletonGrid count={3} />}

        {!loading && error && (
          <ErrorBanner
            message={error}
            onRetry={() => {
              setLoading(true);
              setReloadKey((key) => key + 1);
            }}
          />
        )}

        {!loading && !error && groups.length === 0 && (
          <EmptyState
            title="Chưa có homestay để khám phá"
            description="Danh sách homestay đang được cập nhật. Vui lòng quay lại sau."
          />
        )}

        {!loading && !error && groups.length > 0 && (
          <div
            className={`grid gap-4 sm:gap-5 ${
              groups.length === 1
                ? 'grid-cols-1'
                : groups.length === 2
                  ? 'grid-cols-1 md:grid-cols-2'
                  : 'grid-cols-1 md:grid-cols-3'
            }`}
          >
            {groups.map(({ province, items }) => {
              const cover = items.find((item) => item.coverImageUrl)?.coverImageUrl;
              const fullCover = fileUrl(cover);
              const singleHomestay = items.length === 1 ? items[0] : null;
              const targetUrl = singleHomestay
                ? `/homestays/${singleHomestay.id}`
                : `/search?province=${encodeURIComponent(province)}`;

              return (
                <Link
                  key={province}
                  to={targetUrl}
                  className="group relative flex min-h-[260px] flex-col justify-end overflow-hidden rounded-2xl bg-[#1F2937] p-5 shadow-[var(--shadow-1)] transition-all hover:shadow-[var(--shadow-2)] sm:min-h-[300px]"
                >
                  {fullCover ? (
                    <img
                      src={fullCover}
                      alt={singleHomestay ? singleHomestay.name : `Homestay tại ${province}`}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-slate-800 to-slate-900 text-white/30">
                      <Home className="h-14 w-14 stroke-[1.2]" />
                    </div>
                  )}
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent"
                    aria-hidden="true"
                  />

                  <div className="relative z-10 space-y-1.5 text-white">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur-md">
                      {singleHomestay ? singleHomestay.name : `${items.length} cơ sở homestay`}
                    </span>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xl font-bold tracking-tight sm:text-2xl">{province}</h3>
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20 backdrop-blur-md transition-transform duration-300 group-hover:translate-x-1 group-hover:bg-[var(--color-primary)]">
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                    {PROVINCE_DESCRIPTIONS[province] && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-white/85 sm:text-sm">
                        {PROVINCE_DESCRIPTIONS[province]}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      {/* ── 5. LÝ DO CHỌN HỆ THỐNG HOMESTAY (BRAND VALUE PROPOSITION) ── */}
      <section
        aria-labelledby="why-us-heading"
        className="rounded-[28px] border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-6 py-10 sm:px-10 sm:py-12"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
            Trải nghiệm chuẩn chuỗi
          </p>
          <h2
            id="why-us-heading"
            className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl"
          >
            Vì sao khách hàng chọn đặt phòng trực tiếp cùng chúng tôi?
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)] sm:text-base">
            Kết hợp sự ấm cúng của homestay bản địa với quy trình đặt phòng, thanh toán và chăm sóc khách minh bạch như khách sạn chuyên nghiệp.
          </p>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 sm:gap-5">
          {VALUE_PILLARS.map((item) => (
            <article
              key={item.title}
              className="flex flex-col rounded-2xl border border-[var(--color-border)] bg-white p-5 shadow-[var(--shadow-1)] transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-2)]"
            >
              <span className={`grid h-11 w-11 place-items-center rounded-xl ${item.accent}`}>
                <item.icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-base font-bold text-[var(--color-ink)]">{item.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--color-muted)] sm:text-sm">
                {item.description}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* ── 6. QUY TRÌNH ĐẶT PHÒNG 3 BƯỚC ĐƠN GIẢN ── */}
      <section aria-labelledby="booking-steps-heading" className="space-y-7">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-primary)]">
            Đặt phòng dễ dàng
          </p>
          <h2
            id="booking-steps-heading"
            className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl"
          >
            Chỉ 3 bước để giữ phòng cho kỳ nghỉ của bạn
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {BOOKING_STEPS.map((item) => (
            <div
              key={item.step}
              className="relative rounded-2xl border border-[var(--color-border)] bg-white p-6 shadow-[var(--shadow-1)]"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-primary-soft)] font-mono text-sm font-extrabold text-[var(--color-primary)]">
                {item.step}
              </span>
              <h3 className="mt-4 text-base font-bold text-[var(--color-ink)]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted)]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ── 7. BANNER CHUYỂN ĐỔI CUỐI TRANG (EDITORIAL DARK CTA) ── */}
      <section
        aria-label="Kêu gọi đặt phòng"
        className="relative overflow-hidden rounded-[28px] bg-[#18181B] px-6 py-10 text-white shadow-[var(--shadow-2)] sm:px-10 sm:py-12 lg:px-14"
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[var(--color-primary)]/25 blur-3xl"
          aria-hidden="true"
        />

        <div className="relative z-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.25fr_0.95fr]">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-white/90">
              <Sparkles className="h-3.5 w-3.5 text-[#FF8DA1]" aria-hidden="true" />
              <span>Chính sách minh bạch · Hỗ trợ tận tâm</span>
            </span>
            <h2 className="text-2xl font-bold leading-tight tracking-tight sm:text-4xl">
              Sẵn sàng cho kỳ nghỉ tiếp theo cùng gia đình và bạn bè?
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-white/75 sm:text-base">
              Khám phá toàn bộ cơ sở homestay đang mở đón khách, kiểm tra lịch phòng trống theo thời gian thực và chủ động quản lý chuyến đi ngay trên tài khoản của bạn.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/search"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[var(--color-primary-hover)]"
              >
                <span>Khám phá tất cả homestay</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              {isAuthenticated && user?.role === 'CUSTOMER' ? (
                <Link
                  to="/customer/bookings"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                >
                  <span>Chuyến đi của tôi</span>
                </Link>
              ) : !isAuthenticated ? (
                <Link
                  to="/register"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-6 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-white/20"
                >
                  <span>Đăng ký tài khoản</span>
                </Link>
              ) : null}
            </div>
          </div>

          {/* Ảnh ghép 2 cơ sở thực tế tạo điểm nhấn thị giác */}
          {heroSlides.length >= 2 && (
            <div className="hidden lg:grid grid-cols-2 gap-3.5">
              {heroSlides.slice(0, 2).map((slide, index) => (
                <Link
                  key={slide.id}
                  to={`/homestays/${slide.id}`}
                  className={`group relative overflow-hidden rounded-2xl border border-white/15 bg-white/5 ${
                    index === 1 ? 'mt-6' : 'mb-6'
                  }`}
                >
                  <div className="aspect-[4/5] w-full overflow-hidden">
                    <img
                      src={fileUrl(slide.coverImageUrl)}
                      alt={slide.name}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3.5">
                    <p className="truncate text-sm font-bold text-white">{slide.name}</p>
                    <p className="text-xs text-white/80">{slide.province}</p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

export default HomePage;
