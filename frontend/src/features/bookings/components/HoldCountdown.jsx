import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

function parseExpiresMs(expiresAt) {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime();
  return Number.isNaN(ms) ? null : ms;
}

function formatRemainingDuration(remainingMs) {
  if (remainingMs <= 0) return 'Đã hết hạn giữ phòng';
  const totalSeconds = Math.floor(remainingMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n) => String(n).padStart(2, '0');

  if (days > 0) {
    return `Còn ${days} ngày ${hours} giờ ${pad(minutes)} phút`;
  }
  if (hours > 0) {
    return `Còn ${hours} giờ ${pad(minutes)} phút ${pad(seconds)} giây`;
  }
  return `Còn ${minutes} phút ${pad(seconds)} giây`;
}

/**
 * Hiển thị bộ đếm ngược trực tiếp thời hạn giữ cọc (PENDING_DEPOSIT).
 * Tự đổi sang tông đỏ nổi bật khi còn dưới 2 giờ hoặc đã hết hạn.
 */
export default function HoldCountdown({ expiresAt, variant = 'pill', className = '' }) {
  const targetMs = parseExpiresMs(expiresAt);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!targetMs) return undefined;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [targetMs]);

  if (!targetMs) return null;

  const remainingMs = targetMs - nowMs;
  const expired = remainingMs <= 0;
  const urgent = !expired && remainingMs < 2 * 60 * 60 * 1000;
  const text = formatRemainingDuration(remainingMs);

  if (variant === 'inline') {
    return (
      <span
        className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
          expired || urgent ? 'text-rose-700' : 'text-amber-900'
        } ${className}`}
      >
        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold tabular-nums ${
        expired
          ? 'border-rose-300 bg-rose-100 text-rose-800'
          : urgent
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : 'border-amber-300 bg-amber-100/80 text-amber-950'
      } ${className}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}
