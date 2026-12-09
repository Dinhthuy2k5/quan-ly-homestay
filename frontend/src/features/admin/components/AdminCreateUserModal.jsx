import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Info,
  KeyRound,
  UserPlus,
  X,
} from 'lucide-react';
import { createAdminUserApi } from '../api';
import PasswordInput from '../../../components/ui/PasswordInput';
import { getErrorMessage } from '../../../lib/errors';
import { validateEmail, validatePhone } from '../../../lib/validation';

const INTERNAL_ROLES = [
  {
    value: 'MANAGER',
    label: 'Quản lý cơ sở',
    code: 'MANAGER',
    description: 'Vận hành phòng, booking, dịch vụ & chi phí tại 1 cơ sở do Giám đốc phân công.',
  },
  {
    value: 'DIRECTOR',
    label: 'Giám đốc',
    code: 'DIRECTOR',
    description: 'Quản lý cơ sở, phân công quản lý, duyệt giá, chính sách & báo cáo toàn công ty.',
  },
  {
    value: 'ADMIN',
    label: 'Quản trị viên',
    code: 'ADMIN',
    description: 'Quản lý tài khoản và định danh người dùng toàn hệ thống.',
  },
];

const INITIAL_FORM = {
  role: 'MANAGER',
  fullName: '',
  email: '',
  phone: '',
  password: '',
  confirmPassword: '',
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
 * Modal tạo tài khoản nội bộ (MANAGER, DIRECTOR, ADMIN) cho Quản trị viên (API-ADM-02).
 */
export function AdminCreateUserModal({ onClose, onCreated }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const [copiedGenerated, setCopiedGenerated] = useState(false);

  const isManagerRole = form.role === 'MANAGER';

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !submitting) {
        onClose?.();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [submitting, onClose]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name === 'password' || name === 'confirmPassword') {
      setGeneratedPassword('');
      setCopiedGenerated(false);
    }
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (submitError) setSubmitError('');
  };

  const handleSelectRole = (nextRole) => {
    if (submitting) return;
    setForm((prev) => ({ ...prev, role: nextRole }));
    setFieldErrors((prev) => ({ ...prev, role: '', phone: '' }));
    if (submitError) setSubmitError('');
  };

  const handleGeneratePassword = () => {
    if (submitting) return;
    const pwd = generateTemporaryPassword();
    setForm((prev) => ({ ...prev, password: pwd, confirmPassword: pwd }));
    setGeneratedPassword(pwd);
    setCopiedGenerated(false);
    setFieldErrors((prev) => ({ ...prev, password: '', confirmPassword: '' }));
    if (submitError) setSubmitError('');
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
    const trimmedName = form.fullName.trim();
    const trimmedEmail = form.email.trim();
    const trimmedPhone = form.phone.trim();

    if (!trimmedName) {
      errors.fullName = 'Họ và tên không được để trống.';
    } else if (trimmedName.length > 100) {
      errors.fullName = 'Họ và tên không được vượt quá 100 ký tự.';
    }

    const emailError = validateEmail(trimmedEmail);
    if (emailError) {
      errors.email = emailError;
    } else if (trimmedEmail.length > 150) {
      errors.email = 'Email không được vượt quá 150 ký tự.';
    }

    if (isManagerRole || trimmedPhone) {
      const phoneError = validatePhone(trimmedPhone);
      if (phoneError) {
        errors.phone = isManagerRole && !trimmedPhone
          ? 'Số điện thoại là bắt buộc đối với tài khoản Quản lý cơ sở.'
          : phoneError;
      }
    }

    if (!form.password) {
      errors.password = 'Mật khẩu không được để trống.';
    } else if (form.password.length < 8) {
      errors.password = 'Mật khẩu phải chứa ít nhất 8 ký tự.';
    } else if (form.password.length > 100) {
      errors.password = 'Mật khẩu không được vượt quá 100 ký tự.';
    }

    if (!form.confirmPassword) {
      errors.confirmPassword = 'Vui lòng nhập lại mật khẩu để xác nhận.';
    } else if (form.confirmPassword !== form.password) {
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
      const created = await createAdminUserApi({
        role: form.role,
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        password: form.password,
      });
      onCreated?.(created);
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
      aria-labelledby="admin-create-user-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <UserPlus className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="admin-create-user-modal-title" className="truncate text-lg font-bold text-[var(--color-ink)]">
                Tạo tài khoản nội bộ mới
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Cấp tài khoản Quản lý cơ sở, Giám đốc hoặc Quản trị viên (trạng thái mặc định Hoạt động).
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
        <form onSubmit={handleSubmit} className="max-h-[82vh] overflow-y-auto px-6 py-5 space-y-4">
          {submitError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--color-danger)]/30 bg-[var(--color-danger-soft)] p-3.5 text-sm text-[var(--color-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Chọn vai trò nội bộ */}
          <div>
            <span className="mb-2 block text-xs font-semibold text-[var(--color-ink)]">
              Vai trò nội bộ <span className="text-[var(--color-primary)]">*</span>
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Chọn vai trò nội bộ">
              {INTERNAL_ROLES.map((item) => {
                const selected = form.role === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={submitting}
                    onClick={() => handleSelectRole(item.value)}
                    className={`flex flex-col items-start rounded-xl border p-3 text-left transition cursor-pointer disabled:opacity-60 ${
                      selected
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/70 shadow-xs'
                        : 'border-[var(--color-border)] bg-white hover:bg-[var(--color-surface-soft)]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--color-ink)]">{item.label}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          selected
                            ? 'bg-[var(--color-primary)] text-white'
                            : 'bg-[var(--color-surface-soft)] text-[var(--color-muted)]'
                        }`}
                      >
                        {item.code}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-muted)]">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {isManagerRole && (
            <div className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5 text-xs text-sky-900">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
              <span>
                Tài khoản Quản lý sau khi tạo sẽ ở trạng thái <strong>Chưa phân công cơ sở</strong>. Giám đốc sẽ phân công cơ sở phụ trách tại mục Quản lý cơ sở.
              </span>
            </div>
          )}

          {/* Thông tin cá nhân */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="adm-user-fullname" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Họ và tên <span className="text-[var(--color-primary)]">*</span>
              </label>
              <input
                id="adm-user-fullname"
                name="fullName"
                type="text"
                maxLength={100}
                value={form.fullName}
                onChange={handleChange}
                disabled={submitting}
                placeholder="Ví dụ: Nguyễn Minh Anh"
                className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[var(--color-ink)] outline-none transition ${
                  fieldErrors.fullName
                    ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]'
                    : 'border-[var(--color-border)] focus:border-[var(--color-ink)]'
                }`}
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.fullName}</p>
              )}
            </div>

            <div>
              <label htmlFor="adm-user-email" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Email đăng nhập <span className="text-[var(--color-primary)]">*</span>
              </label>
              <input
                id="adm-user-email"
                name="email"
                type="email"
                autoComplete="off"
                maxLength={150}
                value={form.email}
                onChange={handleChange}
                disabled={submitting}
                placeholder="Ví dụ: manager.dalat@homestay.vn"
                className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[var(--color-ink)] outline-none transition ${
                  fieldErrors.email
                    ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]'
                    : 'border-[var(--color-border)] focus:border-[var(--color-ink)]'
                }`}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.email}</p>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="adm-user-phone" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Số điện thoại{' '}
              {isManagerRole ? (
                <span className="text-[var(--color-primary)]">*</span>
              ) : (
                <span className="font-normal text-[var(--color-muted)]">(tùy chọn)</span>
              )}
            </label>
            <input
              id="adm-user-phone"
              name="phone"
              type="tel"
              maxLength={20}
              value={form.phone}
              onChange={handleChange}
              disabled={submitting}
              placeholder="Ví dụ: 0912345678"
              className={`h-11 w-full rounded-xl border px-3.5 text-sm text-[var(--color-ink)] outline-none transition ${
                fieldErrors.phone
                  ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]'
                  : 'border-[var(--color-border)] focus:border-[var(--color-ink)]'
              }`}
            />
            {fieldErrors.phone ? (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.phone}</p>
            ) : (
              <p className="mt-1 text-[11px] text-[var(--color-muted)]">
                Số di động Việt Nam gồm 10 chữ số bắt đầu bằng số 0. Bắt buộc với vai trò Quản lý cơ sở.
              </p>
            )}
          </div>

          {/* Mật khẩu ban đầu */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
                <KeyRound className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Mật khẩu ban đầu</span>
              </span>
              <button
                type="button"
                onClick={handleGeneratePassword}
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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="adm-user-password" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                  Mật khẩu <span className="text-[var(--color-primary)]">*</span>
                </label>
                <PasswordInput
                  id="adm-user-password"
                  name="password"
                  autoComplete="new-password"
                  value={form.password}
                  onChange={handleChange}
                  disabled={submitting}
                  placeholder="Tối thiểu 8 ký tự"
                  className={`h-11 rounded-xl bg-white ${
                    fieldErrors.password ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]' : ''
                  }`}
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="adm-user-confirm-password"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink)]"
                >
                  Xác nhận mật khẩu <span className="text-[var(--color-primary)]">*</span>
                </label>
                <PasswordInput
                  id="adm-user-confirm-password"
                  name="confirmPassword"
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  disabled={submitting}
                  placeholder="Nhập lại mật khẩu"
                  className={`h-11 rounded-xl bg-white ${
                    fieldErrors.confirmPassword ? 'border-[var(--color-danger)] focus:border-[var(--color-danger)]' : ''
                  }`}
                />
                {fieldErrors.confirmPassword && (
                  <p className="mt-1 text-xs text-[var(--color-danger)]">{fieldErrors.confirmPassword}</p>
                )}
              </div>
            </div>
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
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Đang tạo...' : 'Tạo tài khoản'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AdminCreateUserModal;
