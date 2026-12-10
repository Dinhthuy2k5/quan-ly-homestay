import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Info,
  KeyRound,
  Mail,
  X,
} from 'lucide-react';
import { resetAdminUserPasswordApi } from '../api';
import PasswordInput from '../../../components/ui/PasswordInput';
import { getErrorMessage } from '../../../lib/errors';

const ROLE_LABELS = {
  ADMIN: 'Quản trị viên',
  DIRECTOR: 'Giám đốc',
  MANAGER: 'Quản lý cơ sở',
  CUSTOMER: 'Khách hàng',
};

function generateTemporaryPassword() {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%*';
  const all = upper + lower + digits + symbols;
  const pick = (pool) => pool[Math.floor(Math.random() * pool.length)];

  const chars = [
    pick(upper),
    pick(upper),
    pick(lower),
    pick(lower),
    pick(digits),
    pick(digits),
    pick(symbols),
  ];
  while (chars.length < 12) {
    chars.push(pick(all));
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/**
 * Modal đặt lại mật khẩu tạm thời cho tài khoản người dùng bởi Admin (API-ADM-05).
 */
export function AdminResetPasswordModal({ user, onClose, onReset }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copiedGenerated, setCopiedGenerated] = useState(false);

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

  const handleGenerate = () => {
    if (submitting) return;
    const pwd = generateTemporaryPassword();
    setNewPassword(pwd);
    setConfirmPassword(pwd);
    setGeneratedPassword(pwd);
    setCopiedGenerated(false);
    setFieldErrors({});
    setSubmitError('');
  };

  const handleCopyGenerated = async () => {
    if (!generatedPassword) return;
    try {
      await navigator.clipboard.writeText(generatedPassword);
      setCopiedGenerated(true);
      window.setTimeout(() => setCopiedGenerated(false), 2500);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  const validate = () => {
    const errors = {};
    if (!newPassword) {
      errors.newPassword = 'Mật khẩu mới không được để trống.';
    } else if (newPassword.length < 8) {
      errors.newPassword = 'Mật khẩu mới phải chứa ít nhất 8 ký tự.';
    } else if (newPassword.length > 100) {
      errors.newPassword = 'Mật khẩu mới không được vượt quá 100 ký tự.';
    }

    if (!confirmPassword) {
      errors.confirmPassword = 'Vui lòng nhập lại mật khẩu mới để xác nhận.';
    } else if (confirmPassword !== newPassword) {
      errors.confirmPassword = 'Mật khẩu xác nhận chưa khớp.';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    setSubmitting(true);
    setSubmitError('');

    try {
      const result = await resetAdminUserPasswordApi(user.id, newPassword);
      onReset?.(result, user);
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
      aria-labelledby="admin-reset-password-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="admin-reset-password-modal-title" className="truncate text-lg font-bold text-[var(--color-ink)]">
                Đặt lại mật khẩu tài khoản
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Cấp mật khẩu mới tạm thời cho tài khoản #{user.id}.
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
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          {/* Tóm tắt tài khoản mục tiêu */}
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
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs leading-relaxed text-sky-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
            <span>
              Sau khi xác nhận, toàn bộ phiên đăng nhập cũ (refresh token) và liên kết quên mật khẩu trước đó của tài khoản này sẽ bị thu hồi. Hãy sao chép mật khẩu mới trước khi bấm xác nhận để bàn giao cho người dùng.
            </span>
          </div>

          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] p-3.5 text-sm text-[var(--color-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[var(--color-ink)]">Mật khẩu mới</span>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={submitting}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-3 w-3" aria-hidden="true" />
              <span>Tạo mật khẩu ngẫu nhiên</span>
            </button>
          </div>

          {generatedPassword && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <div className="min-w-0">
                <span className="text-emerald-700">Mật khẩu vừa tạo: </span>
                <code className="font-mono font-bold select-all">{generatedPassword}</code>
              </div>
              <button
                type="button"
                onClick={handleCopyGenerated}
                className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
              >
                {copiedGenerated ? (
                  <>
                    <Check className="h-3 w-3" aria-hidden="true" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Sao chép</span>
                  </>
                )}
              </button>
            </div>
          )}

          <div>
            <label htmlFor="adm-reset-new-password" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Nhập mật khẩu mới <span className="text-[var(--color-primary)]">*</span>
            </label>
            <PasswordInput
              id="adm-reset-new-password"
              name="newPassword"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setGeneratedPassword('');
                setCopiedGenerated(false);
                if (fieldErrors.newPassword) setFieldErrors((prev) => ({ ...prev, newPassword: '' }));
                if (submitError) setSubmitError('');
              }}
              disabled={submitting}
              placeholder="Tối thiểu 8 ký tự"
              className={`h-11 rounded-xl ${
                fieldErrors.newPassword ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]' : ''
              }`}
            />
            {fieldErrors.newPassword && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.newPassword}</p>
            )}
          </div>

          <div>
            <label htmlFor="adm-reset-confirm-password" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Xác nhận mật khẩu mới <span className="text-[var(--color-primary)]">*</span>
            </label>
            <PasswordInput
              id="adm-reset-confirm-password"
              name="confirmPassword"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setGeneratedPassword('');
                setCopiedGenerated(false);
                if (fieldErrors.confirmPassword) setFieldErrors((prev) => ({ ...prev, confirmPassword: '' }));
                if (submitError) setSubmitError('');
              }}
              disabled={submitting}
              placeholder="Nhập lại mật khẩu mới"
              className={`h-11 rounded-xl ${
                fieldErrors.confirmPassword ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]' : ''
              }`}
            />
            {fieldErrors.confirmPassword && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.confirmPassword}</p>
            )}
          </div>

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
              type="submit"
              disabled={submitting}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Đang đặt lại...' : 'Xác nhận đặt lại'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AdminResetPasswordModal;
