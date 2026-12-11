import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { ToastContext } from './toastContext';

const TONE_STYLES = {
  success: {
    icon: CheckCircle2,
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-200',
    bar: 'bg-emerald-500',
    role: 'status',
  },
  info: {
    icon: Info,
    iconWrap: 'bg-sky-50 text-sky-600 border-sky-200',
    bar: 'bg-sky-500',
    role: 'status',
  },
  warning: {
    icon: AlertTriangle,
    iconWrap: 'bg-amber-50 text-amber-600 border-amber-200',
    bar: 'bg-amber-500',
    role: 'status',
  },
  error: {
    icon: AlertCircle,
    iconWrap: 'bg-rose-50 text-rose-600 border-rose-200',
    bar: 'bg-rose-500',
    role: 'alert',
  },
};

function ToastItem({ item, onDismiss }) {
  const style = TONE_STYLES[item.tone] || TONE_STYLES.info;
  const Icon = style.icon;
  const duration = item.duration ?? (item.tone === 'error' || item.tone === 'warning' ? 6000 : 4500);

  const [paused, setPaused] = useState(false);
  const [closing, setClosing] = useState(false);
  const remainingRef = useRef(duration);
  const startedAtRef = useRef(0);
  const timerRef = useRef(null);

  const triggerClose = useCallback(() => {
    setClosing(true);
    window.setTimeout(() => {
      onDismiss(item.id);
    }, 180);
  }, [item.id, onDismiss]);

  useEffect(() => {
    if (duration <= 0 || paused || closing) return undefined;
    startedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => {
      triggerClose();
    }, remainingRef.current);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(250, remainingRef.current - elapsed);
    };
  }, [duration, paused, closing, triggerClose]);

  return (
    <div
      role={style.role}
      aria-live={style.role === 'alert' ? 'assertive' : 'polite'}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white/95 p-3.5 pr-10 shadow-[0_12px_32px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all duration-200 ${
        closing ? 'translate-x-4 opacity-0 scale-95' : 'translate-x-0 opacity-100 scale-100'
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${style.iconWrap}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>

        <div className="min-w-0 flex-1 pt-0.5">
          {item.title && (
            <p className="text-sm font-bold leading-snug text-[var(--color-ink)]">{item.title}</p>
          )}
          {item.description && (
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-body)]">
              {item.description}
            </p>
          )}
          {item.action?.label && item.action?.onClick && (
            <button
              type="button"
              onClick={() => {
                item.action.onClick();
                triggerClose();
              }}
              className="mt-2 inline-flex items-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-white cursor-pointer"
            >
              {item.action.label}
            </button>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={triggerClose}
        aria-label="Đóng thông báo"
        className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-lg text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>

      {duration > 0 && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--color-surface-soft)]"
        >
          <div
            className={`h-full origin-left ${style.bar}`}
            style={{
              animation: `homestay-toast-progress ${duration}ms linear forwards`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}
    </div>
  );
}

let nextToastId = 1;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const show = useCallback((payload) => {
    const normalized =
      typeof payload === 'string'
        ? { title: payload, tone: 'info' }
        : { tone: 'info', ...payload };
    const id = nextToastId++;
    setToasts((prev) => [...prev.slice(-3), { ...normalized, id }]);
    return id;
  }, []);

  const api = useMemo(
    () => ({
      show,
      dismiss,
      success: (input) =>
        show(typeof input === 'string' ? { title: input, tone: 'success' } : { ...input, tone: 'success' }),
      info: (input) =>
        show(typeof input === 'string' ? { title: input, tone: 'info' } : { ...input, tone: 'info' }),
      warning: (input) =>
        show(typeof input === 'string' ? { title: input, tone: 'warning' } : { ...input, tone: 'warning' }),
      error: (input) =>
        show(typeof input === 'string' ? { title: input, tone: 'error' } : { ...input, tone: 'error' }),
    }),
    [show, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <>
            <style>{`
              @keyframes homestay-toast-progress {
                from { transform: scaleX(1); }
                to { transform: scaleX(0); }
              }
            `}</style>
            <div
              aria-label="Thông báo hệ thống"
              className="pointer-events-none fixed right-3 top-20 z-[9998] flex w-[calc(100vw-1.5rem)] max-w-sm flex-col gap-2.5 sm:right-6 sm:top-24"
            >
              {toasts.map((item) => (
                <ToastItem key={item.id} item={item} onDismiss={dismiss} />
              ))}
            </div>
          </>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export default ToastProvider;
