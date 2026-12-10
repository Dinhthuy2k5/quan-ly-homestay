import React, { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Home, Images, X } from 'lucide-react';
import { fileUrl } from '../../lib/api/client';

export function PhotoGallery({
  title,
  media = [],
  emptyLabel = 'Chưa có ảnh giới thiệu.',
  sectionLabel = 'Thư viện ảnh',
  dialogLabel = 'Xem ảnh toàn màn hình',
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const count = media.length;
  const safeIndex = count > 0 ? ((activeIndex % count) + count) % count : 0;

  const move = useCallback(
    (direction) => {
      if (count <= 1) return;
      setActiveIndex((index) => (index + direction + count) % count);
    },
    [count]
  );

  const openAt = (index) => {
    setActiveIndex(index);
    setLightboxOpen(true);
  };

  useEffect(() => {
    if (!lightboxOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setLightboxOpen(false);
      if (event.key === 'ArrowRight') move(1);
      if (event.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [lightboxOpen, move]);

  if (!count) {
    return (
      <div
        id="photos"
        className="flex aspect-[16/7] flex-col items-center justify-center rounded-[var(--radius-lg)] bg-[var(--color-surface-soft)] text-[var(--color-muted)]"
      >
        <Home aria-hidden="true" className="mb-3 h-12 w-12" />
        <p>{emptyLabel}</p>
      </div>
    );
  }

  const sidePhotos = media.slice(1, 5);

  return (
    <section id="photos" aria-label={sectionLabel}>
      {/* Mobile carousel */}
      <div className="relative md:hidden">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label="Mở ảnh toàn màn hình"
          className="block w-full overflow-hidden rounded-[var(--radius-lg)] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
        >
          <img
            src={fileUrl(media[safeIndex].url)}
            alt={media[safeIndex].caption || title}
            fetchPriority="high"
            className="aspect-[4/3] w-full object-cover"
          />
        </button>
        {count > 1 && (
          <>
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="Ảnh trước"
              className="absolute left-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[var(--color-ink)] shadow-[var(--shadow-1)] cursor-pointer"
            >
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="Ảnh tiếp theo"
              className="absolute right-3 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[var(--color-ink)] shadow-[var(--shadow-1)] cursor-pointer"
            >
              <ChevronRight aria-hidden="true" className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="absolute bottom-3 right-3 rounded-full bg-black/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs cursor-pointer"
            >
              {safeIndex + 1}/{count}
            </button>
          </>
        )}
      </div>

      {/* Desktop mosaic grid */}
      <div className="relative hidden h-[420px] grid-cols-4 grid-rows-[minmax(0,1fr)] gap-2 overflow-hidden rounded-[var(--radius-lg)] md:grid">
        <button
          type="button"
          onClick={() => openAt(0)}
          aria-label="Mở ảnh chính toàn màn hình"
          className={`group relative h-full min-h-0 w-full overflow-hidden bg-[var(--color-surface-soft)] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-ink)] ${
            count > 1 ? 'col-span-2' : 'col-span-4'
          }`}
        >
          <img
            src={fileUrl(media[0].url)}
            alt={media[0].caption || title}
            fetchPriority="high"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02] group-hover:brightness-95"
          />
        </button>

        {sidePhotos.length > 0 && (
          <div
            className={`col-span-2 grid h-full min-h-0 gap-2 ${
              sidePhotos.length === 1
                ? 'grid-cols-1 grid-rows-[minmax(0,1fr)]'
                : sidePhotos.length === 2
                  ? 'grid-cols-1 grid-rows-[repeat(2,minmax(0,1fr))]'
                  : 'grid-cols-2 grid-rows-[repeat(2,minmax(0,1fr))]'
            }`}
          >
            {sidePhotos.map((photo, index) => {
              const spanFullRow = sidePhotos.length === 3 && index === 2;
              return (
                <button
                  key={photo.id || photo.url || index}
                  type="button"
                  onClick={() => openAt(index + 1)}
                  aria-label={`Mở ảnh ${index + 2}`}
                  className={`group relative h-full min-h-0 w-full overflow-hidden bg-[var(--color-surface-soft)] cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[var(--color-ink)] ${
                    spanFullRow ? 'col-span-2' : ''
                  }`}
                >
                  <img
                    src={fileUrl(photo.url)}
                    alt={photo.caption || `${title}, ảnh ${index + 2}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03] group-hover:brightness-95"
                  />
                </button>
              );
            })}
          </div>
        )}

        {count > 1 && (
          <button
            type="button"
            onClick={() => openAt(0)}
            className="absolute bottom-4 right-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--color-ink)]/80 bg-white/95 px-4 text-sm font-semibold text-[var(--color-ink)] shadow-sm backdrop-blur-xs transition hover:bg-white cursor-pointer"
          >
            <Images aria-hidden="true" className="h-4 w-4" />
            <span>Hiện tất cả {count} ảnh</span>
          </button>
        )}
      </div>

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={dialogLabel}
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[var(--z-modal)] flex flex-col items-center justify-between bg-black/95 p-4 text-white sm:p-6"
        >
          {/* Top bar */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-6xl items-center justify-between gap-4"
          >
            <span className="text-sm font-medium tabular-nums text-white/85">
              {safeIndex + 1} / {count}
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Đóng thư viện ảnh"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-sm font-medium text-white transition hover:bg-white/20 cursor-pointer"
            >
              <X aria-hidden="true" className="h-4 w-4" />
              <span>Đóng</span>
            </button>
          </div>

          {/* Main image + Prev/Next */}
          <div className="relative flex w-full max-w-6xl flex-1 items-center justify-center py-4">
            {count > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  move(-1);
                }}
                aria-label="Ảnh trước"
                className="absolute left-0 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/25 cursor-pointer sm:left-2"
              >
                <ChevronLeft aria-hidden="true" className="h-7 w-7" />
              </button>
            )}

            <figure
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-full max-w-full flex-col items-center gap-3 px-12 sm:px-16"
            >
              <img
                src={fileUrl(media[safeIndex].url)}
                alt={media[safeIndex].caption || title}
                className="max-h-[70vh] max-w-full rounded-lg object-contain"
              />
              <figcaption className="text-center text-sm text-white/85">
                {media[safeIndex].caption || title}
              </figcaption>
            </figure>

            {count > 1 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  move(1);
                }}
                aria-label="Ảnh tiếp theo"
                className="absolute right-0 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white transition hover:bg-white/25 cursor-pointer sm:right-2"
              >
                <ChevronRight aria-hidden="true" className="h-7 w-7" />
              </button>
            )}
          </div>

          {/* Thumbnail strip */}
          {count > 1 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-w-full items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {media.map((photo, index) => {
                const isActive = index === safeIndex;
                return (
                  <button
                    key={photo.id || photo.url || index}
                    type="button"
                    onClick={() => setActiveIndex(index)}
                    aria-label={`Xem ảnh ${index + 1}`}
                    aria-current={isActive ? 'true' : undefined}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 transition cursor-pointer ${
                      isActive
                        ? 'border-white opacity-100'
                        : 'border-transparent opacity-55 hover:opacity-90'
                    }`}
                  >
                    <img
                      src={fileUrl(photo.url)}
                      alt={photo.caption || `${title}, ảnh ${index + 1}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export default PhotoGallery;
