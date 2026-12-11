import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { QrCode, Smartphone, X, ZoomIn } from 'lucide-react';
import { buildVietQrUrl, FALLBACK_BANKS, fetchSupportedBanks } from '../../../lib/banks';
import { formatVnd } from '../../../lib/format';

/**
 * Hiển thị mã QR VietQR động (chuẩn NAPAS) điền sẵn STK, số tiền cọc và nội dung chuyển khoản.
 * Bấm trực tiếp vào ảnh QR để phóng to giữa màn hình.
 */
export default function VietQrCard({
  bankName,
  accountNumber,
  accountHolder,
  amount,
  transferContent,
  compact = false,
}) {
  const [banks, setBanks] = useState(FALLBACK_BANKS);
  const [imgFailed, setImgFailed] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetchSupportedBanks().then((list) => {
      if (active && Array.isArray(list) && list.length > 0) {
        setBanks(list);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!zoomOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [zoomOpen]);

  const qrUrl = useMemo(
    () =>
      buildVietQrUrl({
        bankName,
        accountNumber,
        accountHolder,
        amount,
        addInfo: transferContent,
        banks,
      }),
    [bankName, accountNumber, accountHolder, amount, transferContent, banks]
  );

  if (!qrUrl) {
    return null;
  }

  return (
    <>
      <div
        className={`flex flex-col items-center rounded-xl border border-[var(--color-border)] bg-white text-center shadow-xs ${compact ? 'p-3.5' : 'p-4 sm:p-5'
          }`}
      >
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-primary-soft)] px-3 py-1 text-[11px] font-bold text-[var(--color-primary)]">
          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Quét mã VietQR tự động điền</span>
        </div>

        {imgFailed ? (
          <div className="mt-3 rounded-xl bg-[var(--color-surface-soft)] px-4 py-6 text-xs text-[var(--color-muted)]">
            Không tải được ảnh mã VietQR lúc này. Quý khách vui lòng sao chép thông tin tài khoản bên cạnh để chuyển khoản.
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            aria-label="Phóng to ảnh mã VietQR"
            className="group relative mt-3 overflow-hidden rounded-xl border border-[var(--color-border)] bg-white p-2 transition hover:border-[var(--color-primary)]/60 hover:shadow-sm cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-ink)]"
          >
            <img
              src={qrUrl}
              alt={`Mã VietQR chuyển khoản ${bankName} ${accountNumber}`}
              onError={() => setImgFailed(true)}
              className={`${compact ? 'h-48 w-48' : 'h-56 w-56 sm:h-60 sm:w-60'} object-contain transition-transform duration-200 group-hover:scale-[1.02]`}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white opacity-90 backdrop-blur-xs transition group-hover:bg-black/80 group-hover:opacity-100"
            >
              <ZoomIn className="h-3 w-3" />
              <span>Phóng to</span>
            </span>
          </button>
        )}

        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] leading-relaxed text-[var(--color-muted)]">
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink)]" aria-hidden="true" />
          <span>Bấm vào mã QR để xem lớn ·</span>
        </p>
      </div>

      {zoomOpen &&
        !imgFailed &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xem mã VietQR phóng to"
            onClick={() => setZoomOpen(false)}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          >
            <button
              type="button"
              onClick={() => setZoomOpen(false)}
              aria-label="Đóng ảnh mã QR"
              className="absolute right-4 top-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-sm font-semibold text-white transition hover:bg-white/25 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              <span>Đóng</span>
            </button>

            <div
              onClick={(event) => event.stopPropagation()}
              className="flex max-h-[90vh] w-full max-w-md flex-col items-center rounded-2xl bg-white p-5 text-center shadow-2xl"
            >
              <img
                src={qrUrl}
                alt={`Mã VietQR chuyển khoản ${bankName} ${accountNumber}`}
                className="max-h-[65vh] w-full object-contain"
              />
              <div className="mt-3 w-full space-y-1 border-t border-[var(--color-border)] pt-3 text-xs text-[var(--color-body)]">
                <p className="font-bold text-[var(--color-ink)]">
                  {bankName} · <span className="font-mono">{accountNumber}</span>
                </p>
                {accountHolder && (
                  <p className="font-semibold uppercase text-[var(--color-muted)]">{accountHolder}</p>
                )}
                {Number(amount) > 0 && (
                  <p className="text-sm font-bold text-[var(--color-primary)]">
                    {formatVnd(amount)}
                  </p>
                )}
                {transferContent && (
                  <p className="font-mono text-xs font-semibold text-emerald-800">
                    Nội dung: {transferContent}
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
