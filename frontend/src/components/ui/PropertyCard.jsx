import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Home, MapPin, Phone } from 'lucide-react';
import { fileUrl } from '../../lib/api/client';

/**
 * Thẻ cơ sở Homestay phong cách Airbnb hiện đại:
 * Ảnh tỉ lệ 4:3 bo tròn lớn, zoom mượt khi hover, nhãn tỉnh/thành tinh tế và thông tin gọn rõ.
 */
export function PropertyCard({ homestay }) {
  const { id, name, province, hotlinePhone, coverImageUrl } = homestay;
  const fullCoverUrl = fileUrl(coverImageUrl);

  return (
    <Link
      to={`/homestays/${id}`}
      className="group block rounded-[var(--radius-lg)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--color-ink)] focus-visible:outline-offset-4"
    >
      {/* 4:3 Aspect Image */}
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[var(--radius-lg)] bg-[var(--color-surface-soft)]">
        {fullCoverUrl ? (
          <img
            src={fullCoverUrl}
            alt={name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              const fallback = e.currentTarget.nextElementSibling;
              if (fallback) fallback.style.display = 'flex';
            }}
          />
        ) : null}
        <div
          style={{ display: fullCoverUrl ? 'none' : 'flex' }}
          className="h-full w-full items-center justify-center bg-[var(--color-surface-soft)] text-[var(--color-muted)]"
        >
          <Home className="h-12 w-12 stroke-[1.2]" />
        </div>

        {/* Gradient nhẹ chân ảnh & nhãn khu vực góc trên */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
          aria-hidden="true"
        />

        {province && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] shadow-xs backdrop-blur-md">
            <MapPin className="h-3 w-3 text-[var(--color-primary)]" aria-hidden="true" />
            <span>{province}</span>
          </span>
        )}

        <span className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] opacity-0 shadow-sm backdrop-blur-md transition-all duration-300 translate-y-1 group-hover:translate-y-0 group-hover:opacity-100">
          <span>Xem phòng</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </span>
      </div>

      {/* Thông tin bên dưới ảnh */}
      <div className="mt-3 flex flex-col gap-1">
        <h3 className="truncate text-base font-semibold text-[var(--color-ink)] transition-colors group-hover:text-[var(--color-primary)]">
          {name}
        </h3>

        <div className="flex items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{province || 'Việt Nam'}</span>
          </span>

          {hotlinePhone && (
            <span className="inline-flex shrink-0 items-center gap-1 font-mono font-medium text-[var(--color-body)]">
              <Phone className="h-3 w-3 text-[var(--color-muted)]" aria-hidden="true" />
              <span>{hotlinePhone}</span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default PropertyCard;
