import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  LoaderCircle,
  Pencil,
  PlusCircle,
  Receipt,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { getDirectorExpenseHistoryApi } from '../api';
import { fileUrl } from '../../../lib/api/client';
import { formatDate, formatDateTime, formatVnd } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';

const DOCUMENT_TYPE_LABELS = {
  INVOICE: 'Hóa đơn VAT',
  RECEIPT: 'Biên nhận / Phiếu thu',
  BANK_TRANSFER_CONFIRMATION: 'Ủy nhiệm chi / Sao kê',
  OTHER: 'Chứng từ khác',
};

const PAYMENT_METHOD_LABELS = {
  CASH: 'Tiền mặt',
  BANK_TRANSFER: 'Chuyển khoản',
  CARD: 'Thẻ ngân hàng',
  OTHER: 'Khác',
};

const AUDIT_ACTION_META = {
  CREATED: {
    label: 'Tạo khoản chi',
    icon: PlusCircle,
    dotClass: 'bg-emerald-500',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  UPDATED: {
    label: 'Chỉnh sửa khoản chi',
    icon: Pencil,
    dotClass: 'bg-amber-500',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  CANCELLED: {
    label: 'Hủy khoản chi',
    icon: Ban,
    dotClass: 'bg-rose-500',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  APPROVED: {
    label: 'Phê duyệt',
    icon: CheckCircle2,
    dotClass: 'bg-indigo-500',
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
  },
  REJECTED: {
    label: 'Từ chối',
    icon: AlertCircle,
    dotClass: 'bg-rose-500',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
};

const AUDIT_FIELD_LABELS = {
  amount: 'Số tiền',
  expenseDate: 'Ngày chi',
  categoryId: 'Mã danh mục',
  description: 'Mô tả',
  supplierName: 'Nhà cung cấp',
  documentType: 'Loại chứng từ',
  documentNumber: 'Số chứng từ',
  documentDate: 'Ngày chứng từ',
  transactionReference: 'Mã giao dịch',
  paymentMethod: 'Phương thức thanh toán',
  proofUrl: 'Tệp chứng từ',
  cancellationReason: 'Lý do hủy',
};

const DIFF_TRACKED_KEYS = Object.keys(AUDIT_FIELD_LABELS);

function parseSnapshot(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function formatAuditValue(key, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'amount') return formatVnd(Number(value));
  if (key === 'expenseDate' || key === 'documentDate') {
    if (Array.isArray(value) && value.length >= 3) {
      const y = value[0];
      const m = String(value[1]).padStart(2, '0');
      const d = String(value[2]).padStart(2, '0');
      return formatDate(`${y}-${m}-${d}`);
    }
    return formatDate(String(value));
  }
  if (key === 'documentType') return DOCUMENT_TYPE_LABELS[value] || String(value);
  if (key === 'paymentMethod') return PAYMENT_METHOD_LABELS[value] || String(value);
  if (key === 'proofUrl') {
    const str = String(value);
    const parts = str.split('/');
    return parts[parts.length - 1] || str;
  }
  return String(value);
}

function computeFieldChanges(beforeRaw, afterRaw) {
  const before = parseSnapshot(beforeRaw) || {};
  const after = parseSnapshot(afterRaw) || {};
  const changes = [];

  for (const key of DIFF_TRACKED_KEYS) {
    const oldVal = before[key] ?? null;
    const newVal = after[key] ?? null;
    if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
      changes.push({
        key,
        label: AUDIT_FIELD_LABELS[key],
        oldText: formatAuditValue(key, oldVal),
        newText: formatAuditValue(key, newVal),
      });
    }
  }
  return changes;
}

function isImageProof(url) {
  if (!url) return false;
  return /\.(png|jpe?g|webp|gif)$/i.test(url);
}

/**
 * Ngăn kéo kiểm toán chi tiết một khoản chi + lịch sử audit log append-only (API-DIR-EXP-AUDIT-01).
 */
export default function ExpenseAuditDrawer({ expense, onClose }) {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!expense?.id) return undefined;
    const controller = new AbortController();

    getDirectorExpenseHistoryApi(expense.id, { signal: controller.signal })
      .then((logs) => {
        if (!controller.signal.aborted) {
          setHistory(logs || []);
          setError('');
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải lịch sử kiểm toán của khoản chi này.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [expense?.id, reloadKey]);

  useEffect(() => {
    if (!expense) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expense, onClose]);

  if (!expense) return null;

  const isCancelled = expense.status === 'CANCELLED' || Boolean(expense.cancelledAt);
  const proofHref = expense.proofUrl ? fileUrl(expense.proofUrl) : null;

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
      className="fixed inset-0 z-[70] flex justify-end bg-black/45 backdrop-blur-xs"
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-audit-drawer-title"
        className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--color-border)] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-[var(--color-muted)]">
                PHIẾU CHI #{expense.id}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  isCancelled
                    ? 'border-rose-200 bg-rose-50 text-rose-700'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                }`}
              >
                {isCancelled ? <Ban className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                <span>{isCancelled ? 'Đã hủy' : 'Hiệu lực'}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-body)]">
                <ShieldCheck className="h-3 w-3 text-[var(--color-primary)]" />
                <span>Chế độ chỉ đọc</span>
              </span>
            </div>
            <h2
              id="expense-audit-drawer-title"
              className="mt-1.5 truncate text-lg font-bold text-[var(--color-ink)]"
            >
              {expense.description || expense.categoryName || `Khoản chi #${expense.id}`}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-muted)]">
              <span className="inline-flex items-center gap-1 font-medium text-[var(--color-body)]">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                {expense.homestayName}
              </span>
              <span>·</span>
              <span>{expense.categoryName}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng ngăn kéo kiểm toán"
            className="rounded-lg p-1.5 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Amount & Cancelled Banner */}
          <div
            className={`rounded-2xl border p-4 ${
              isCancelled
                ? 'border-rose-200 bg-rose-50/60'
                : 'border-[var(--color-border)] bg-[var(--color-surface)]'
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  Giá trị khoản chi
                </span>
                <p
                  className={`mt-0.5 text-2xl font-extrabold tabular-nums ${
                    isCancelled ? 'text-rose-700 line-through' : 'text-[var(--color-ink)]'
                  }`}
                >
                  {formatVnd(expense.amount)}
                </p>
              </div>
              <div className="text-right text-xs text-[var(--color-muted)]">
                <div className="inline-flex items-center gap-1 font-semibold text-[var(--color-body)]">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ngày chi: {formatDate(expense.expenseDate)}</span>
                </div>
                <p className="mt-0.5">
                  {PAYMENT_METHOD_LABELS[expense.paymentMethod] || 'Chưa rõ phương thức'}
                </p>
              </div>
            </div>

            {isCancelled && (
              <div className="mt-3 border-t border-rose-200 pt-3 text-xs text-rose-800 space-y-1">
                <p className="font-semibold">
                  Đã hủy bởi {expense.cancelledByName || `Tài khoản #${expense.cancelledBy}`} vào{' '}
                  {formatDateTime(expense.cancelledAt)}
                </p>
                {expense.cancellationReason && (
                  <p>
                    <span className="font-medium">Lý do hủy:</span> {expense.cancellationReason}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Chứng từ & Thông tin hạch toán */}
          <section className="rounded-2xl border border-[var(--color-border)] bg-white p-4 space-y-3">
            <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
              <Receipt className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              <span>Thông tin chứng từ &amp; người lập</span>
            </h3>

            <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 text-xs sm:grid-cols-2">
              <div>
                <dt className="text-[var(--color-muted)]">Nhà cung cấp / Đơn vị nhận</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                  {expense.supplierName || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Loại chứng từ</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                  {DOCUMENT_TYPE_LABELS[expense.documentType] || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Số chứng từ / Hóa đơn</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[var(--color-ink)]">
                  {expense.documentNumber || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Ngày trên chứng từ</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                  {expense.documentDate ? formatDate(expense.documentDate) : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Mã tham chiếu giao dịch</dt>
                <dd className="mt-0.5 font-mono font-semibold text-[var(--color-ink)]">
                  {expense.transactionReference || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--color-muted)]">Người lập phiếu</dt>
                <dd className="mt-0.5 font-semibold text-[var(--color-ink)]">
                  {expense.createdByName || `Tài khoản #${expense.createdBy}`}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[var(--color-muted)]">Ghi chú / Nội dung chi</dt>
                <dd className="mt-0.5 text-[var(--color-body)] leading-relaxed">
                  {expense.description || 'Không có ghi chú thêm.'}
                </dd>
              </div>
            </dl>

            {proofHref && (
              <div className="border-t border-[var(--color-border)] pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink)]">
                    <FileText className="h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
                    <span>Tệp chứng từ đính kèm</span>
                  </span>
                  <a
                    href={proofHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary-soft)]"
                  >
                    <span>Mở chứng từ</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
                {isImageProof(expense.proofUrl) && (
                  <a
                    href={proofHref}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2.5 block overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]"
                  >
                    <img
                      src={proofHref}
                      alt={`Chứng từ phiếu chi #${expense.id}`}
                      className="max-h-56 w-full object-contain"
                    />
                  </a>
                )}
              </div>
            )}
          </section>

          {/* Nhật ký kiểm toán (Append-only Audit Log — API-DIR-EXP-AUDIT-01) */}
          <section className="rounded-2xl border border-[var(--color-border)] bg-white p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-muted)]">
                <History className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
                <span>Nhật ký kiểm toán (không thể chỉnh sửa)</span>
              </h3>
              {!loading && !error && (
                <span className="rounded-full bg-[var(--color-surface-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--color-body)]">
                  {history.length} sự kiện
                </span>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--color-muted)]">
                <LoaderCircle className="h-4 w-4 animate-spin text-[var(--color-primary)]" />
                <span>Đang tải nhật ký kiểm toán…</span>
              </div>
            ) : error ? (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setReloadKey((k) => k + 1);
                  }}
                  className="mt-1.5 font-semibold underline"
                >
                  Thử lại
                </button>
              </div>
            ) : history.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--color-muted)]">
                Chưa có bản ghi nhật ký kiểm toán nào cho khoản chi này (dữ liệu tạo trước khi bật audit log).
              </p>
            ) : (
              <ol className="relative ml-2.5 space-y-4 border-l-2 border-[var(--color-border)] pl-5">
                {history.map((entry, idx) => {
                  const meta = AUDIT_ACTION_META[entry.action] || {
                    label: entry.action,
                    icon: History,
                    dotClass: 'bg-slate-400',
                    badgeClass: 'border-slate-200 bg-slate-50 text-slate-700',
                  };
                  const ActionIcon = meta.icon;
                  const changes =
                    entry.action === 'CREATED'
                      ? []
                      : computeFieldChanges(entry.beforeData, entry.afterData);
                  const createdSnapshot =
                    entry.action === 'CREATED' ? parseSnapshot(entry.afterData) : null;

                  return (
                    <li key={entry.id || idx} className="relative">
                      <span
                        className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${meta.dotClass}`}
                        aria-hidden="true"
                      />

                      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                          >
                            <ActionIcon className="h-3 w-3" aria-hidden="true" />
                            <span>{meta.label}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-muted)]">
                            <Clock className="h-3 w-3" aria-hidden="true" />
                            <span>{formatDateTime(entry.createdAt)}</span>
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-[var(--color-body)]">
                          <UserIcon className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                          <span>
                            Thực hiện bởi:{' '}
                            <strong className="text-[var(--color-ink)]">
                              {entry.actorName || `Tài khoản #${entry.actorId}`}
                            </strong>
                          </span>
                        </div>

                        {entry.reason && (
                          <div className="rounded-lg bg-white px-3 py-2 text-xs text-[var(--color-body)] border border-[var(--color-border)]">
                            <span className="font-semibold text-[var(--color-ink)]">Lý do: </span>
                            {entry.reason}
                          </div>
                        )}

                        {createdSnapshot && (
                          <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                            {createdSnapshot.amount != null && (
                              <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-[var(--color-ink)] border border-[var(--color-border)]">
                                Số tiền: {formatAuditValue('amount', createdSnapshot.amount)}
                              </span>
                            )}
                            {createdSnapshot.expenseDate && (
                              <span className="rounded-md bg-white px-2 py-0.5 text-[var(--color-body)] border border-[var(--color-border)]">
                                Ngày chi: {formatAuditValue('expenseDate', createdSnapshot.expenseDate)}
                              </span>
                            )}
                            {createdSnapshot.paymentMethod && (
                              <span className="rounded-md bg-white px-2 py-0.5 text-[var(--color-body)] border border-[var(--color-border)]">
                                {formatAuditValue('paymentMethod', createdSnapshot.paymentMethod)}
                              </span>
                            )}
                          </div>
                        )}

                        {changes.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                              Các trường thay đổi:
                            </p>
                            <div className="space-y-1">
                              {changes.map((diff) => (
                                <div
                                  key={diff.key}
                                  className="flex flex-wrap items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs border border-[var(--color-border)]"
                                >
                                  <span className="font-semibold text-[var(--color-ink)]">
                                    {diff.label}:
                                  </span>
                                  <span className="text-[var(--color-muted)] line-through">
                                    {diff.oldText}
                                  </span>
                                  <ArrowRight className="h-3 w-3 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
                                  <span className="font-semibold text-[var(--color-primary)]">
                                    {diff.newText}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between border-t border-[var(--color-border)] bg-[var(--color-surface)] px-6 py-3.5 text-xs text-[var(--color-muted)]">
          <span>Bản ghi kiểm toán lưu vết bất biến (append-only).</span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-9 rounded-xl bg-[var(--color-ink)] px-4 font-semibold text-white hover:opacity-90"
          >
            Đóng
          </button>
        </div>
      </aside>
    </div>
  );
}
