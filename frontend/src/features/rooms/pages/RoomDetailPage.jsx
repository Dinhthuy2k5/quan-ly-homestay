import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Clock, Home,
  Phone, Sparkles, Users,
} from 'lucide-react';
import { fetchRoomDetail } from '../api';
import { fetchHomestayPolicies } from '../../homestays/api';
import { formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../../../lib/constants';
import Button from '../../../components/ui/Button';
import ErrorBanner from '../../../components/ui/ErrorBanner';
import PhotoGallery from '../../../components/ui/PhotoGallery';
import StatusBadge from '../../../components/ui/StatusBadge';
import HomestayLocationMap from '../../homestays/components/HomestayLocationMap';
import HomestayPolicySection from '../../homestays/components/HomestayPolicySection';
import { AmenitySection } from '../../../components/ui/AmenitySection';
import RoomAvailabilityCalendar from '../components/RoomAvailabilityCalendar';

function RoomSkeleton() {
  return (
    <div aria-label="Đang tải thông tin phòng" className="mx-auto max-w-7xl animate-pulse space-y-6">
      <div className="h-8 w-1/2 rounded bg-[var(--color-surface-soft)]" />
      <div className="aspect-[16/7] rounded-[var(--radius-lg)] bg-[var(--color-surface-soft)]" />
      <div className="h-40 rounded bg-[var(--color-surface-soft)]" />
    </div>
  );
}

export function RoomDetailPage() {
  const { roomId } = useParams();
  const [room, setRoom] = useState(null);
  const [policies, setPolicies] = useState(null);
  const [policiesLoading, setPoliciesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [roomId]);

  useEffect(() => {
    if (!roomId) return undefined;
    let active = true;
    const loadRoomAndPolicies = async () => {
      try {
        const data = await fetchRoomDetail(roomId);
        if (!active) return;
        setRoom(data);
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

        const targetHomestayId = data?.homestay?.id || data?.homestayId;
        if (targetHomestayId) {
          setPoliciesLoading(true);
          try {
            const policyData = await fetchHomestayPolicies(targetHomestayId);
            if (active) setPolicies(policyData);
          } catch {
            if (active) setPolicies(null);
          } finally {
            if (active) setPoliciesLoading(false);
          }
        }
      } catch (err) {
        if (active) setError(getErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadRoomAndPolicies();
    return () => { active = false; };
  }, [roomId, reloadKey]);

  const retry = () => {
    setLoading(true);
    setError('');
    setReloadKey((key) => key + 1);
  };

  if (loading) return <RoomSkeleton />;
  if (error || !room) {
    return (
      <div className="mx-auto max-w-2xl py-12">
        <ErrorBanner message={error || 'Không tìm thấy thông tin phòng.'} onRetry={retry} />
        <div className="mt-4 text-center"><Link to="/search"><Button variant="secondary">Quay lại tìm homestay</Button></Link></div>
      </div>
    );
  }

  const homestay = room.homestay || {};
  const roomType = room.roomType || {};
  const media = room.media || [];
  const amenities = room.amenities || [];
  const description = [room.description, roomType.description].filter(Boolean).join('\n\n');
  const checkInTime = policies?.stayPolicy?.checkInTime || CHECK_IN_TIME;
  const checkOutDeadline = policies?.stayPolicy?.checkOutDeadline || CHECK_OUT_DEADLINE;

  return (
    <article className="mx-auto max-w-7xl space-y-7 pb-24 sm:space-y-9 lg:pb-0">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-[var(--color-muted)]">
        <Link to="/" className="hover:text-[var(--color-ink)]">Khám phá</Link><span aria-hidden="true">›</span>
        {homestay.id ? <Link to={`/homestays/${homestay.id}`} className="max-w-[50vw] truncate hover:text-[var(--color-ink)]">{homestay.name}</Link> : <span>Homestay</span>}
        <span aria-hidden="true">›</span><span className="truncate font-medium text-[var(--color-ink)]">{room.name}</span>
      </nav>

      <PhotoGallery
        title={room.name}
        media={media}
        emptyLabel="Phòng chưa có ảnh giới thiệu."
        sectionLabel="Thư viện ảnh phòng"
        dialogLabel="Xem ảnh phòng"
      />

      <nav aria-label="Mục trên trang phòng" className="sticky top-16 z-[var(--z-sticky)] -mx-4 flex gap-6 overflow-x-auto border-b border-[var(--color-border)] bg-white/95 px-4 py-3 text-sm font-medium text-[var(--color-body)] backdrop-blur sm:top-20 sm:mx-0 sm:px-0">
        <a href="#overview" className="shrink-0 hover:text-[var(--color-ink)]">Tổng quan</a>
        <a href="#amenities" className="shrink-0 hover:text-[var(--color-ink)]">Tiện nghi</a>
        <a href="#availability" className="shrink-0 hover:text-[var(--color-ink)]">Lịch trống</a>
        <a href="#location" className="shrink-0 hover:text-[var(--color-ink)]">Vị trí</a>
        <a href="#rules" className="shrink-0 hover:text-[var(--color-ink)]">Quy định</a>
      </nav>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-10">
          <section id="overview" className="scroll-mt-36 border-b border-[var(--color-border)] pb-8">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-3xl">{room.name}</h1>
              <StatusBadge type="room" status="ACTIVE" />
            </div>
            <p className="mt-2 text-base text-[var(--color-body)]">
              {roomType.name ? `Phòng ${roomType.name}` : 'Phòng lưu trú'}{homestay.name ? ` tại ${homestay.name}` : ''}{homestay.province ? `, ${homestay.province}` : ''}
            </p>
            <div className="mt-4 flex items-center gap-2 text-sm text-[var(--color-body)]">
              <Users aria-hidden="true" className="h-4 w-4 text-[var(--color-muted)]" />
              Tối đa {room.maxGuests ?? '—'} khách
            </div>
          </section>

          <section className="flex flex-col gap-4 border-b border-[var(--color-border)] pb-8 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--color-surface-soft)] text-[var(--color-body)]"><Home aria-hidden="true" className="h-5 w-5" /></span>
              <div>
                <h2 className="font-semibold text-[var(--color-ink)]">{homestay.name || 'Homestay'}</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">{[homestay.address, homestay.province].filter(Boolean).join(', ')}</p>
                {homestay.hotlinePhone && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--color-muted)]">
                    <Phone aria-hidden="true" className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                    <span>Hotline: <a href={`tel:${homestay.hotlinePhone}`} className="font-medium text-[var(--color-ink)] hover:text-[var(--color-primary)]">{homestay.hotlinePhone}</a></span>
                  </p>
                )}
              </div>
            </div>
            {homestay.id && <Link to={`/homestays/${homestay.id}`} className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--color-ink)] px-4 text-sm font-semibold hover:bg-[var(--color-surface-soft)]">Xem homestay</Link>}
          </section>

          <section className="border-b border-[var(--color-border)] pb-8">
            <h2 className="text-xl font-semibold text-[var(--color-ink)]">Giới thiệu phòng</h2>
            <p className={`mt-4 whitespace-pre-line leading-relaxed text-[var(--color-body)] ${descriptionExpanded ? '' : 'line-clamp-5'}`}>
              {description || 'Homestay chưa cập nhật mô tả cho phòng này.'}
            </p>
            {description.length > 360 && <button type="button" onClick={() => setDescriptionExpanded((expanded) => !expanded)} className="mt-3 min-h-11 font-semibold text-[var(--color-ink)] underline underline-offset-4">{descriptionExpanded ? 'Thu gọn' : 'Xem thêm'}</button>}
          </section>

          <section id="amenities" className="scroll-mt-36">
            <div className="flex items-center gap-3 mb-6">
              <Sparkles aria-hidden="true" className="h-5 w-5 text-[var(--color-muted)]" />
              <h2 className="text-xl font-semibold text-[var(--color-ink)]">Nơi này có những gì</h2>
            </div>
            <AmenitySection amenities={amenities} />
          </section>
        </div>

        <aside className="hidden h-fit rounded-[var(--radius-lg)] border border-[var(--color-border)] bg-white p-6 lg:sticky lg:top-32 lg:block">
          <p className="flex items-baseline gap-2"><span className="text-2xl font-semibold tabular-nums text-[var(--color-ink)]">{room.nightlyPrice == null ? 'Chưa thiết lập giá' : formatVnd(room.nightlyPrice)}</span>{room.nightlyPrice != null && <span className="text-sm text-[var(--color-muted)]">/ đêm</span>}</p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">{room.nightlyPrice == null ? 'Vui lòng liên hệ homestay để hỏi giá.' : 'Giá cơ bản, giá thực tế được tính tự động theo ngày lưu trú.'}</p>
          <div className="mt-5 rounded-[var(--radius-md)] border border-[var(--color-border)] p-4 text-sm">
            <p className="font-semibold text-[var(--color-ink)]">Thông tin lưu trú nhanh</p>
            <p className="mt-2 text-[var(--color-body)]">Phòng tối đa {room.maxGuests ?? '—'} khách</p>
            <p className="mt-1 text-[var(--color-body)]">Nhận từ {checkInTime} · Trả đến {checkOutDeadline}</p>
            {policies?.paymentPolicy?.depositPercent != null && (
              <p className="mt-1 text-[var(--color-body)]">Đặt cọc: <strong>{policies.paymentPolicy.depositPercent}%</strong> tổng tiền phòng</p>
            )}
            {homestay.hotlinePhone && (
              <p className="mt-2 border-t border-[var(--color-border)] pt-2 text-[var(--color-body)]">
                Hotline: <a href={`tel:${homestay.hotlinePhone}`} className="font-semibold text-[var(--color-primary)] hover:underline">{homestay.hotlinePhone}</a>
              </p>
            )}
          </div>
          <a href="#availability" className="mt-4 flex min-h-12 w-full items-center justify-center rounded-[var(--radius-sm)] bg-[var(--color-primary)] px-4 font-semibold text-white hover:bg-[var(--color-primary-hover)]">Chọn ngày & đặt phòng</a>
          {homestay.hotlinePhone ? (
            <a
              href={`tel:${homestay.hotlinePhone}`}
              className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-ink)] px-4 font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
            >
              <Phone aria-hidden="true" className="h-4 w-4" />
              Gọi homestay: {homestay.hotlinePhone}
            </a>
          ) : (
            <p className="mt-4 text-sm text-[var(--color-muted)]">Homestay chưa cập nhật hotline.</p>
          )}
          <p className="mt-3 text-center text-xs text-[var(--color-muted)]">Kiểm tra ngày trống và giá thực tế tự động ngay trên lịch.</p>
        </aside>
      </div>

      <RoomAvailabilityCalendar key={room.id} room={room} policies={policies} />

      <HomestayLocationMap
        address={homestay.address}
        province={homestay.province}
        homestayName={homestay.name}
        hotlinePhone={homestay.hotlinePhone}
        className="border-t border-[var(--color-border)] pt-8"
      />

      <section id="rules" className="scroll-mt-36 border-t border-[var(--color-border)] pt-8">
        {policies || policiesLoading ? (
          <HomestayPolicySection policies={policies} loading={policiesLoading} title="Chính sách & Quy định lưu trú" />
        ) : (
          <>
            <div className="flex items-center gap-3"><Clock aria-hidden="true" className="h-5 w-5 text-[var(--color-muted)]" /><h2 className="text-xl font-semibold text-[var(--color-ink)]">Quy định lưu trú</h2></div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-soft)] p-4"><p className="text-sm text-[var(--color-muted)]">Nhận phòng</p><p className="mt-1 font-semibold text-[var(--color-ink)]">Từ {checkInTime}</p></div>
              <div className="rounded-[var(--radius-md)] bg-[var(--color-surface-soft)] p-4"><p className="text-sm text-[var(--color-muted)]">Trả phòng</p><p className="mt-1 font-semibold text-[var(--color-ink)]">Đến hết {checkOutDeadline}</p></div>
            </div>
          </>
        )}
      </section>

      {homestay.hotlinePhone && (
        <div className="fixed inset-x-0 bottom-0 z-[var(--z-sticky)] flex items-center justify-between gap-3 border-t border-[var(--color-border)] bg-white/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden">
          <div className="min-w-0"><p className="truncate font-semibold tabular-nums text-[var(--color-ink)]">{room.nightlyPrice == null ? 'Chưa thiết lập giá' : <>{formatVnd(room.nightlyPrice)} <span className="text-sm font-normal text-[var(--color-muted)]">/ đêm</span></>}</p><p className="text-xs text-[var(--color-muted)]">{room.nightlyPrice == null ? 'Liên hệ homestay để hỏi giá' : 'Giá cơ bản'}</p></div>
          <div className="flex shrink-0 gap-2">
            <a href={`tel:${homestay.hotlinePhone}`} aria-label={`Gọi homestay: ${homestay.hotlinePhone}`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-border)] px-3 text-sm font-semibold text-[var(--color-ink)]"><Phone aria-hidden="true" className="h-4 w-4 text-[var(--color-primary)]" /><span>{homestay.hotlinePhone}</span></a>
            <a href="#availability" className="inline-flex min-h-11 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--color-primary)] px-4 text-sm font-semibold text-white">Chọn ngày</a>
          </div>
        </div>
      )}
    </article>
  );
}

export default RoomDetailPage;
