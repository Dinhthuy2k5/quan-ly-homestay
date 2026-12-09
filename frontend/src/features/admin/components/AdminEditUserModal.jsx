import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Edit3,
  Mail,
  Save,
  X,
} from 'lucide-react';
import { updateAdminUserApi } from '../api';
import { getErrorMessage } from '../../../lib/errors';
import { validatePhone } from '../../../lib/validation';

const ROLE_LABELS = {
  ADMIN: 'Quản trị viên (ADMIN)',
  DIRECTOR: 'Giám đốc (DIRECTOR)',
  MANAGER: 'Quản lý cơ sở (MANAGER)',
  CUSTOMER: 'Khách hàng (CUSTOMER)',
};

/**
 * Modal cập nhật thông tin cơ bản (họ tên, số điện thoại) của tài khoản cho Admin (API-ADM-03).
 * Không chỉnh sửa email, vai trò, trạng thái hay cơ sở phụ trách.
 */
export function AdminEditUserModal({ user, onClose, onUpdated }) {
  const [form, setForm] = useState(() => ({
    fullName: user?.fullName || '',
    phone: user?.phone || '',
  }));
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const phoneRequired = user?.role === 'MANAGER' || user?.role === 'CUSTOMER';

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

  const trimmedName = form.fullName.trim();
  const trimmedPhone = form.phone.trim();
  const initialName = user.fullName || '';
  const initialPhone = user.phone || '';

  const hasChanges = trimmedName !== initialName || trimmedPhone !== initialPhone;

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (submitError) setSubmitError('');
  };

  const validate = () => {
    const errors = {};
    if (!trimmedName) {
      errors.fullName = 'Họ và tên không được để trống.';
    } else if (trimmedName.length > 100) {
      errors.fullName = 'Họ và tên không được vượt quá 100 ký tự.';
    }

    if (phoneRequired || trimmedPhone) {
      const phoneError = validatePhone(trimmedPhone);
      if (phoneError) {
        errors.phone = phoneRequired && !trimmedPhone
          ? 'Số điện thoại là bắt buộc đối với tài khoản Quản lý cơ sở và Khách hàng.'
          : phoneError;
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;
    if (!validate()) return;

    if (!hasChanges) {
      setSubmitError('Bạn chưa thay đổi thông tin nào.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');

    try {
      const patch = {};
      if (trimmedName !== initialName) {
        patch.fullName = trimmedName;
      }
      if (trimmedPhone !== initialPhone) {
        // Gửi chuỗi rỗng "" khi Admin xóa SĐT của tài khoản ADMIN/DIRECTOR
        patch.phone = trimmedPhone;
      }
      const updated = await updateAdminUserApi(user.id, patch);
      onUpdated?.(updated);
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
      aria-labelledby="admin-edit-user-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose?.();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
              <Edit3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 id="admin-edit-user-modal-title" className="truncate text-lg font-bold text-[var(--color-ink)]">
                Cập nhật thông tin tài khoản
              </h2>
              <p className="text-xs text-[var(--color-muted)]">
                Chỉnh sửa họ tên và số điện thoại cho tài khoản #{user.id}.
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
          {/* Tóm tắt định danh chỉ đọc */}
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5 space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
                <Mail className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                <span>{user.email}</span>
              </span>
              <span className="rounded-full border border-[var(--color-border)] bg-white px-2.5 py-0.5 font-semibold text-[var(--color-body)]">
                {ROLE_LABELS[user.role] || user.role}
              </span>
            </div>

            {user.role === 'MANAGER' && (
              <div className="flex items-center gap-1.5 text-[var(--color-muted)]">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-sky-700" aria-hidden="true" />
                <span>
                  Cơ sở phụ trách:{' '}
                  <strong className="text-[var(--color-ink)]">
                    {user.homestayName || 'Chưa phân công'}
                  </strong>
                </span>
              </div>
            )}
            <p className="text-[11px] text-[var(--color-muted)]">
              Email đăng nhập, vai trò và phân công cơ sở không thay đổi tại hộp thoại này.
            </p>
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

          <div>
            <label htmlFor="adm-edit-fullname" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Họ và tên <span className="text-[var(--color-primary)]">*</span>
            </label>
            <input
              id="adm-edit-fullname"
              name="fullName"
              type="text"
              maxLength={100}
              value={form.fullName}
              onChange={handleChange}
              disabled={submitting}
              placeholder="Nhập họ và tên"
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
            <label htmlFor="adm-edit-phone" className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Số điện thoại{' '}
              {phoneRequired ? (
                <span className="text-[var(--color-primary)]">*</span>
              ) : (
                <span className="font-normal text-[var(--color-muted)]">(tùy chọn, có thể để trống)</span>
              )}
            </label>
            <input
              id="adm-edit-phone"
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
                Số di động Việt Nam gồm 10 chữ số bắt đầu bằng số 0.
              </p>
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
              disabled={submitting || !hasChanges}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default AdminEditUserModal;
