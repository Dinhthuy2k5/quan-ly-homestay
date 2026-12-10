import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Lock,
  Mail,
  Unlock,
  X,
} from 'lucide-react';
import { updateAdminUserStatusApi } from '../api';
import { getErrorMessage } from '../../../lib/errors';

const ROLE_LABELS = {
  ADMIN: 'Quản trị viên',
  DIRECTOR: 'Giám đốc',
  MANAGER: 'Quản lý cơ sở',
  CUSTOMER: 'Khách hàng',
};

/**
 * Hộp thoại xác nhận khóa hoặc mở khóa tài khoản cho Quản trị viên (API-ADM-04).
 * Cảnh báo rõ nếu tài khoản MANAGER đang phụ trách cơ sở homestay.
 */
export function AdminUserStatusModal({ user, onClose, onUpdated }) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, onClose]);

  if (!user) return null;

  const isLocking = user.status === 'ACTIVE';
  const targetStatus = isLocking ? 'LOCKED' : 'ACTIVE';
  const hasAssignedHomestay = user.role === 'MANAGER' && Boolean(user.homestayId);

  const handleConfirm = async () => {
    if (submitting) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      const updated = await updateAdminUserStatusApi(user.id, targetStatus);
      onUpdated?.(updated, targetStatus);
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,60)] flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-status-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${
                isLocking
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {isLocking ? (
                <Lock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Unlock className="h-5 w-5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 id="admin-user-status-modal-title" className="truncate text-lg font-bold text-[var(--color-ink)]">
                {isLocking ? 'Khóa tài khoản người dùng' : 'Mở khóa tài khoản người dùng'}
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Tài khoản #{user.id} · {ROLE_LABELS[user.role] || user.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Đóng hộp thoại"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {/* Thông tin tài khoản mục tiêu */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--color-ink)]">{user.fullName}</span>
              <span className="rounded-full border border-[var(--color-border)] bg-white px-2.5 py-0.5 font-semibold text-[var(--color-body)]">
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--color-muted)]">
              <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{user.email}</span>
            </div>
            {hasAssignedHomestay && (
              <div className="flex items-center gap-1.5 text-sky-900">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
                <span>
                  Đang phụ trách cơ sở:{' '}
                  <strong>{user.homestayName || `Cơ sở #${user.homestayId}`}</strong>
                </span>
              </div>
            )}
          </div>

          {isLocking ? (
            <div className="space-y-3">
              <p className="text-sm leading-relaxed text-[var(--color-body)]">
                Khi khóa tài khoản này, người dùng sẽ <strong>bị đăng xuất ngay lập tức</strong>, toàn bộ phiên đăng nhập (refresh token) bị thu hồi và không thể đăng nhập lại cho đến khi được mở khóa.
              </p>

              {hasAssignedHomestay && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-amber-900">Lưu ý: Quản lý đang phụ trách cơ sở</p>
                    <p className="mt-0.5">
                      Tài khoản này đang được phân công phụ trách{' '}
                      <strong>{user.homestayName || `Cơ sở #${user.homestayId}`}</strong>. Hệ thống giữ nguyên liên kết cơ sở để Giám đốc nhận biết và phân công người thay thế — vui lòng thông báo cho Giám đốc sau khi khóa.
                    </p>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm leading-relaxed text-[var(--color-body)]">
              Tài khoản <strong>{user.fullName}</strong> sẽ được khôi phục trạng thái{' '}
              <strong className="text-emerald-700">Hoạt động (ACTIVE)</strong> và có thể đăng nhập lại vào hệ thống ngay lập tức.
            </p>
          )}

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] p-3.5 text-sm text-[var(--color-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[var(--color-border)] pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-4 text-sm font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
            >
              <span>Hủy</span>
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={submitting}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-5 text-sm font-semibold text-white shadow-xs transition disabled:opacity-50 cursor-pointer ${
                isLocking
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isLocking ? (
                <Lock className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Unlock className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Đang xử lý...'
                  : isLocking
                    ? 'Xác nhận khóa'
                    : 'Xác nhận mở khóa'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminUserStatusModal;
