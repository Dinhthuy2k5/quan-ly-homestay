import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  CreditCard,
  Globe2,
  Info,
  Landmark,
  Pencil,
  RefreshCw,
  RotateCcw,
  ScrollText,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { getDirectorPoliciesApi } from '../api';
import { PolicyEditModal } from '../components/PolicyEditModal';
import { getErrorMessage } from '../../../lib/errors';
import { formatDateTime } from '../../../lib/format';

const CARD_CLASS =
  'rounded-2xl border border-[var(--color-border)] bg-white shadow-[var(--shadow-1)]';

const GROUP_ORDER = ['BOOKING', 'PAYMENT', 'STAY', 'CANCELLATION'];

/** Metadata tiếng Việt cho 4 nhóm chính sách chuẩn */
const POLICY_GROUP_META = {
  BOOKING: {
    label: 'Đặt phòng & điều chỉnh',
    shortLabel: 'Đặt phòng',
    subtitle: 'Giới hạn số đêm lưu trú, thời gian đặt trước và hạn cho phép điều chỉnh đơn.',
    icon: CalendarRange,
    accentBg: 'bg-sky-50 text-sky-700',
    activeCardClass: 'border-sky-300 bg-sky-50/30 ring-1 ring-sky-300',
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
  },
  PAYMENT: {
    label: 'Đặt cọc & thanh toán',
    shortLabel: 'Thanh toán & Cọc',
    subtitle: 'Tỷ lệ đặt cọc bắt buộc, thời hạn giữ chỗ và tài khoản nhận chuyển khoản cọc.',
    icon: CreditCard,
    accentBg: 'bg-emerald-50 text-emerald-700',
    activeCardClass: 'border-emerald-300 bg-emerald-50/30 ring-1 ring-emerald-300',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  STAY: {
    label: 'Lưu trú & nội quy',
    shortLabel: 'Lưu trú & Nội quy',
    subtitle: 'Giờ nhận/trả phòng tiêu chuẩn, khoảng dọn phòng giao ca và nội quy lưu trú.',
    icon: Clock,
    accentBg: 'bg-violet-50 text-violet-700',
    activeCardClass: 'border-violet-300 bg-violet-50/30 ring-1 ring-violet-300',
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
  },
  CANCELLATION: {
    label: 'Hủy phòng & hoàn tiền',
    shortLabel: 'Hủy & Hoàn tiền',
    subtitle: 'Biểu bậc hoàn cọc theo số ngày hủy trước nhận phòng (tính theo giờ Việt Nam GMT+7).',
    icon: RotateCcw,
    accentBg: 'bg-amber-50 text-amber-700',
    activeCardClass: 'border-amber-300 bg-amber-50/30 ring-1 ring-amber-300',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
};

/** Nhãn tiếng Việt, đơn vị hiển thị và trợ giúp nghiệp vụ cho từng khóa chính sách */
const POLICY_KEY_META = {
  'BOOKING.min_nights': {
    label: 'Số đêm lưu trú tối thiểu',
    helper: 'Áp dụng cho mọi đơn đặt phòng mới (khách đặt trực tuyến và đặt hộ).',
    formatValue: (val) => `${val} đêm`,
    emphasis: true,
  },
  'BOOKING.max_nights': {
    label: 'Số đêm lưu trú tối đa',
    helper: 'Giới hạn độ dài một lần lưu trú liên tục trên mỗi đơn đặt phòng.',
    formatValue: (val) => `${val} đêm`,
    emphasis: true,
  },
  'BOOKING.max_advance_days': {
    label: 'Thời gian đặt trước tối đa',
    helper: 'Khách có thể đặt lịch nhận phòng cách ngày hiện tại tối đa bao nhiêu ngày.',
    formatValue: (val) => `${val} ngày`,
  },
  'BOOKING.adjust_min_days_before': {
    label: 'Hạn điều chỉnh đơn đã xác nhận',
    helper: 'Đơn đã xác nhận chỉ được phép đổi ngày/phòng khi còn đủ số ngày tối thiểu trước check-in.',
    formatValue: (val) => `Trước tối thiểu ${val} ngày`,
  },
  'BOOKING.max_pending_deposit_bookings': {
    label: 'Số đơn chờ đặt cọc tối đa mỗi khách',
    helper: 'Chặn khách tự đặt quá N đơn đang chờ đặt cọc (PENDING_DEPOSIT) cùng lúc để tránh chiếm phòng ảo; không áp dụng khi Quản lý đặt hộ.',
    formatValue: (val) => `Tối đa ${val} đơn`,
    emphasis: true,
  },
  'PAYMENT.deposit_percent': {
    label: 'Tỷ lệ đặt cọc bắt buộc',
    helper: 'Tính trên tổng tiền phòng của đơn; số tiền cọc được chốt cố định lúc tạo booking.',
    formatValue: (val) => `${val}% tổng tiền phòng`,
    emphasis: true,
  },
  'PAYMENT.hold_hours': {
    label: 'Thời hạn giữ chỗ chờ nộp cọc',
    helper: 'Quá hạn này mà khách chưa thanh toán cọc (hoặc chưa gửi chứng từ), đơn tự động hết hạn để nhả phòng.',
    formatValue: (val) => `${val} giờ`,
    emphasis: true,
  },
  'PAYMENT.final_payment_timing': {
    label: 'Thời điểm thanh toán phần còn lại',
    helper: 'Áp dụng cho phần tiền phòng còn lại và các dịch vụ đã sử dụng (USED).',
    formatValue: (val) => val || '—',
  },
  'PAYMENT.bank_name': {
    label: 'Ngân hàng nhận đặt cọc',
    formatValue: (val) => val || '—',
  },
  'PAYMENT.bank_account_number': {
    label: 'Số tài khoản nhận cọc',
    formatValue: (val) => val || '—',
    mono: true,
  },
  'PAYMENT.bank_account_holder': {
    label: 'Chủ tài khoản nhận cọc',
    formatValue: (val) => val || '—',
    mono: true,
  },
  'STAY.check_in_time': {
    label: 'Giờ nhận phòng tiêu chuẩn',
    helper: 'Quản lý chỉ thực hiện check-in từ mốc giờ này trở đi vào ngày nhận phòng.',
    formatValue: (val) => `Từ ${val}`,
    emphasis: true,
  },
  'STAY.check_out_deadline': {
    label: 'Hạn trả phòng tiêu chuẩn',
    helper: 'Mốc giờ tối đa hoàn tất trả phòng vào sáng ngày check-out.',
    formatValue: (val) => `Trước ${val}`,
    emphasis: true,
  },
  'STAY.late_checkout_rules': {
    label: 'Biểu gợi ý phụ thu trả phòng muộn',
    helper: 'Tỷ lệ gợi ý (% giá đêm cuối) theo số phút trễ sau hạn trả phòng; Quản lý có thể miễn/điều chỉnh kèm lý do.',
    formatValue: (val) => val,
  },
  'STAY.house_rules': {
    label: 'Nội quy lưu trú',
    formatValue: (val) => val,
  },
  'CANCELLATION.refund_rules': {
    label: 'Biểu tỷ lệ hoàn tiền cọc theo mốc hủy',
    formatValue: (val) => val,
  },
  'CANCELLATION.refund_processing_days': {
    label: 'Thời hạn xử lý hoàn tiền cọc',
    helper: 'Cam kết thời gian hoàn lại tiền cọc vào tài khoản khách sau khi đơn được xác nhận hủy.',
    formatValue: (val) => `${val} ngày làm việc`,
    emphasis: true,
  },
};

/** 6 nội quy mặc định khớp với HomestayPolicyService khi STAY.house_rules để trống */
const DEFAULT_HOUSE_RULES = [
  'Xuất trình CCCD hoặc hộ chiếu hợp lệ khi nhận phòng để làm thủ tục đăng ký tạm trú.',
  'Giữ gìn yên tĩnh chung, hạn chế làm ồn sau 22:00 để không ảnh hưởng các phòng xung quanh.',
  'Không hút thuốc lá trong phòng ngủ; vui lòng sử dụng khu vực ngoài trời được chỉ định.',
  'Không mang chất dễ cháy nổ, vũ khí, chất cấm hoặc tổ chức đánh bạc trong khuôn viên.',
  'Giữ gìn vệ sinh chung và bảo quản các trang thiết bị tiện nghi của homestay.',
  'Vui lòng liên hệ trước với hotline homestay nếu có nhu cầu nhận phòng sớm hoặc trả phòng muộn.',
];

const VALUE_TYPE_BADGE_CLASS = {
  INT: 'border-sky-200 bg-sky-50 text-sky-800',
  TIME: 'border-violet-200 bg-violet-50 text-violet-800',
  JSON: 'border-amber-200 bg-amber-50 text-amber-800',
  TEXT: 'border-gray-200 bg-gray-100 text-gray-700',
  STRING: 'border-gray-200 bg-gray-100 text-gray-700',
  BOOL: 'border-emerald-200 bg-emerald-50 text-emerald-800',
};

const GROUP_TABS = [
  { value: '', label: 'Tất cả' },
  { value: 'BOOKING', label: POLICY_GROUP_META.BOOKING.shortLabel },
  { value: 'PAYMENT', label: POLICY_GROUP_META.PAYMENT.shortLabel },
  { value: 'STAY', label: POLICY_GROUP_META.STAY.shortLabel },
  { value: 'CANCELLATION', label: POLICY_GROUP_META.CANCELLATION.shortLabel },
];

const BANK_POLICY_KEYS = new Set(['bank_name', 'bank_account_number', 'bank_account_holder']);

/** Phân tích JSON refund_rules và tạo danh sách bậc hoàn cọc kèm câu diễn giải */
function parseRefundRulesForDisplay(rawJson) {
  if (!rawJson || !rawJson.trim()) {
    return { valid: false, rules: [] };
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { valid: false, rules: [] };
    }
    const normalized = parsed
      .map((item) => ({
        days: Number(item?.days_before_checkin),
        percent: Number(item?.refund_percent),
      }))
      .filter(
        (item) =>
          Number.isInteger(item.days) &&
          item.days >= 0 &&
          Number.isInteger(item.percent) &&
          item.percent >= 0
      )
      .sort((a, b) => b.days - a.days);

    if (normalized.length === 0) {
      return { valid: false, rules: [] };
    }

    const rules = normalized.map((current, index) => {
      let rangeLabel = '';
      let summary = '';
      if (index === 0) {
        rangeLabel = `≥ ${current.days} ngày`;
        summary = `Hủy trước ngày nhận phòng từ ${current.days} ngày trở lên`;
      } else {
        const prev = normalized[index - 1];
        if (current.days > 0) {
          rangeLabel = `${current.days}–${prev.days - 1} ngày`;
          summary = `Hủy trước ngày nhận phòng từ ${current.days} đến ${prev.days - 1} ngày`;
        } else {
          rangeLabel = `< ${prev.days} ngày`;
          summary = `Hủy trong vòng ${prev.days} ngày trước ngày nhận phòng`;
        }
      }
      return {
        days: current.days,
        percent: current.percent,
        rangeLabel,
        summary,
      };
    });
    return { valid: true, rules };
  } catch {
    return { valid: false, rules: [] };
  }
}

/** Tách nội quy lưu trú theo xuống dòng hoặc dấu chấm phẩy; rỗng dùng 6 nội quy mặc định */
function parseHouseRulesForDisplay(rawText) {
  if (!rawText || !rawText.trim()) {
    return { isDefault: true, items: DEFAULT_HOUSE_RULES };
  }
  const items = rawText
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (items.length === 0) {
    return { isDefault: true, items: DEFAULT_HOUSE_RULES };
  }
  return { isDefault: false, items };
}

/** Chuyển chuỗi HH:mm sang tổng số phút từ 00:00 để tính khoảng dọn phòng giữa trả và nhận phòng */
function parseTimeToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function formatDurationMinutes(totalMinutes) {
  if (totalMinutes == null || totalMinutes <= 0) return null;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0 && mins > 0) return `${hours} giờ ${mins} phút`;
  if (hours > 0) return `${hours} giờ`;
  return `${mins} phút`;
}

/** Gom mảng chính sách theo nhóm đúng thứ tự nghiệp vụ */
function groupPoliciesForView(items) {
  const map = new Map();
  for (const item of items) {
    const group = item.policyGroup || 'OTHER';
    if (!map.has(group)) {
      map.set(group, []);
    }
    map.get(group).push(item);
  }
  const groups = Array.from(map.keys()).sort((a, b) => {
    const idxA = GROUP_ORDER.indexOf(a);
    const idxB = GROUP_ORDER.indexOf(b);
    if (idxA === -1 && idxB === -1) return a.localeCompare(b);
    if (idxA === -1) return 1;
    if (idxB === -1) return -1;
    return idxA - idxB;
  });
  return groups.map((group) => ({ group, items: map.get(group) || [] }));
}

/** Tìm bản ghi có mốc cập nhật gần nhất trong một tập chính sách (hiển thị audit cấp nhóm) */
function findLatestAudit(items) {
  let latest = null;
  for (const item of items) {
    if (!item?.updatedAt) continue;
    if (!latest || new Date(item.updatedAt) > new Date(latest.updatedAt)) {
      latest = item;
    }
  }
  return latest;
}

/** Tạo map tra cứu nhanh "GROUP.key" -> policyValue phục vụ 4 thẻ tóm tắt điều hành */
function buildPolicyValueMap(allItems) {
  const map = {};
  for (const item of allItems) {
    map[`${item.policyGroup}.${item.policyKey}`] = item.policyValue;
  }
  return map;
}

/** Lấy tóm tắt giá trị thực tế cho 4 thẻ tổng quan đầu trang (kiểu Cloudbeds / Stripe) */
function buildExecutiveHighlights(allItems) {
  const valMap = buildPolicyValueMap(allItems);
  const minNights = valMap['BOOKING.min_nights'];
  const maxNights = valMap['BOOKING.max_nights'];
  const maxAdvance = valMap['BOOKING.max_advance_days'];
  const adjustDays = valMap['BOOKING.adjust_min_days_before'];

  const depositPercent = valMap['PAYMENT.deposit_percent'];
  const holdHours = valMap['PAYMENT.hold_hours'];

  const checkInTime = valMap['STAY.check_in_time'];
  const checkOutDeadline = valMap['STAY.check_out_deadline'];

  const { valid: refundValid, rules: refundRules } = parseRefundRulesForDisplay(
    valMap['CANCELLATION.refund_rules']
  );
  const refundProcessingDays = valMap['CANCELLATION.refund_processing_days'];
  const fullRefundRule = refundValid ? refundRules.find((r) => r.percent >= 100) : null;
  const topRefundRule = refundValid ? refundRules[0] : null;

  return {
    BOOKING: {
      headline: minNights && maxNights ? `${minNights} – ${maxNights} đêm` : 'Chưa cấu hình',
      detail:
        maxAdvance && adjustDays != null
          ? `Đặt trước ≤ ${maxAdvance} ngày · Đổi trước ${adjustDays} ngày`
          : 'Quy định đặt phòng & điều chỉnh',
    },
    PAYMENT: {
      headline: depositPercent ? `Đặt cọc ${depositPercent}%` : 'Chưa cấu hình',
      detail: holdHours ? `Giữ chỗ chờ cọc trong ${holdHours} giờ` : 'Chính sách cọc & thanh toán',
    },
    STAY: {
      headline:
        checkInTime && checkOutDeadline ? `${checkInTime} / ${checkOutDeadline}` : 'Chưa cấu hình',
      detail:
        checkInTime && checkOutDeadline
          ? `Nhận từ ${checkInTime} · Trả trước ${checkOutDeadline}`
          : 'Khung giờ nhận & trả phòng',
    },
    CANCELLATION: {
      headline: fullRefundRule
        ? `Hoàn 100% (≥${fullRefundRule.days} ngày)`
        : topRefundRule
          ? `Tối đa ${topRefundRule.percent}%`
          : 'Chưa cấu hình',
      detail: refundValid
        ? refundProcessingDays
          ? `${refundRules.length} mốc hoàn tiền · Xử lý trong ${refundProcessingDays} ngày làm việc`
          : `${refundRules.length} mốc hoàn tiền trước ngày nhận phòng`
        : 'Chưa có mốc hoàn cọc hợp lệ',
    },
  };
}

/** Kiểm tra một chính sách có khớp từ khóa tìm kiếm tức thì hay không */
function matchesSearchQuery(policy, rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const compositeKey = `${policy.policyGroup}.${policy.policyKey}`;
  const label = POLICY_KEY_META[compositeKey]?.label || '';
  const groupLabel = POLICY_GROUP_META[policy.policyGroup]?.label || '';
  const haystack = [
    compositeKey,
    policy.policyGroup,
    policy.policyKey,
    policy.policyValue,
    policy.description,
    label,
    groupLabel,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

/** Thẻ metadata kỹ thuật chỉ hiện khi người dùng bật chế độ "Thông số kỹ thuật" */
function TechnicalKeyBadge({ policy }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
      <span className="rounded bg-[var(--color-surface-soft)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-body)]">
        {policy.policyGroup}.{policy.policyKey}
      </span>
      <span
        className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
          VALUE_TYPE_BADGE_CLASS[policy.valueType] || 'border-gray-200 bg-gray-100 text-gray-700'
        }`}
      >
        {policy.valueType}
      </span>
      {policy.updatedAt && (
        <span className="tabular-nums">
          · Cập nhật {formatDateTime(policy.updatedAt)}
        </span>
      )}
    </div>
  );
}

/** Hàng Key–Value chuẩn Stripe / Linear Settings (trái: tên + mô tả, phải: giá trị + nút chỉnh sửa) */
function PolicySettingRow({ policy, showTechnical, onEdit }) {
  const compositeKey = `${policy.policyGroup}.${policy.policyKey}`;
  const keyMeta = POLICY_KEY_META[compositeKey];
  const displayLabel = keyMeta?.label || policy.policyKey;
  const formattedValue = keyMeta?.formatValue
    ? keyMeta.formatValue(policy.policyValue)
    : policy.policyValue || '—';
  const descriptionText = policy.description || keyMeta?.helper || '';

  return (
    <div className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--color-ink)]">{displayLabel}</p>
        {descriptionText && (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-muted)]">
            {descriptionText}
          </p>
        )}
        {showTechnical && <TechnicalKeyBadge policy={policy} />}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
        <span
          className={`inline-flex items-center rounded-xl px-3 py-1.5 text-sm font-bold tabular-nums ${
            keyMeta?.emphasis
              ? 'border border-[var(--color-primary-disabled)] bg-[var(--color-primary-soft)]/70 text-[var(--color-primary)]'
              : 'border border-[var(--color-border)] bg-[var(--color-surface-soft)]/75 text-[var(--color-ink)]'
          } ${keyMeta?.mono ? 'font-mono text-xs tracking-wide' : ''}`}
        >
          {formattedValue}
        </span>
        {onEdit && (
          <button
            type="button"
            onClick={() => onEdit({ mode: 'single', policy })}
            aria-label={`Chỉnh sửa ${displayLabel}`}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-xs font-semibold text-[var(--color-body)] transition hover:border-[var(--color-ink)] hover:text-[var(--color-ink)] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sửa</span>
          </button>
        )}
      </div>
    </div>
  );
}

/** Khối xem trước Tài khoản ngân hàng nhận cọc trong nhóm PAYMENT (có nút sao chép số TK và chỉnh sửa) */
function PaymentBankPreviewCard({ bankItems, showTechnical, onEdit }) {
  const [copiedKey, setCopiedKey] = useState('');

  const byKey = {};
  for (const item of bankItems) {
    byKey[item.policyKey] = item;
  }
  const bankName = byKey.bank_name?.policyValue || 'Chưa cấu hình';
  const accountNumber = byKey.bank_account_number?.policyValue || 'Chưa cấu hình';
  const accountHolder = byKey.bank_account_holder?.policyValue || 'Chưa cấu hình';

  const handleCopy = async (key, text) => {
    if (!text || text === 'Chưa cấu hình') return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // Bỏ qua nếu trình duyệt chặn clipboard
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/55 via-white to-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-100">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-900">
          <Landmark className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          <span>Tài khoản ngân hàng nhận chuyển khoản đặt cọc</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-emerald-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
            Hiển thị cho khách khi chuyển khoản thủ công
          </span>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-50 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa</span>
            </button>
          )}
        </div>
      </div>

      <dl className="mt-3.5 grid gap-3.5 sm:grid-cols-3">
        <div className="space-y-1">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            Ngân hàng
          </dt>
          <dd className="text-sm font-bold text-[var(--color-ink)] leading-snug">{bankName}</dd>
          {showTechnical && byKey.bank_name && <TechnicalKeyBadge policy={byKey.bank_name} />}
        </div>

        <div className="space-y-1">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            Số tài khoản
          </dt>
          <dd className="flex items-center gap-2">
            <span className="font-mono text-base font-extrabold tracking-wider text-[var(--color-ink)] tabular-nums">
              {accountNumber}
            </span>
            {byKey.bank_account_number?.policyValue && (
              <button
                type="button"
                onClick={() => handleCopy('account', accountNumber)}
                aria-label="Sao chép số tài khoản nhận cọc"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2 text-[11px] font-semibold text-[var(--color-body)] transition hover:border-emerald-300 hover:text-emerald-800 cursor-pointer"
              >
                {copiedKey === 'account' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                    <span className="text-emerald-700">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>Chép</span>
                  </>
                )}
              </button>
            )}
          </dd>
          {showTechnical && byKey.bank_account_number && (
            <TechnicalKeyBadge policy={byKey.bank_account_number} />
          )}
        </div>

        <div className="space-y-1">
          <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            Chủ tài khoản
          </dt>
          <dd className="font-mono text-sm font-bold tracking-wide text-[var(--color-ink)]">
            {accountHolder}
          </dd>
          {showTechnical && byKey.bank_account_holder && (
            <TechnicalKeyBadge policy={byKey.bank_account_holder} />
          )}
        </div>
      </dl>
    </div>
  );
}

/** Thanh trực quan chu kỳ Trả phòng → Dọn phòng → Nhận phòng (chuẩn Booking.com / Mews PMS) */
function StayScheduleVisual({ checkInPolicy, checkOutPolicy, showTechnical, onEdit }) {
  const checkInTime = checkInPolicy?.policyValue || '11:00';
  const checkOutDeadline = checkOutPolicy?.policyValue || '08:00';
  const checkInMinutes = parseTimeToMinutes(checkInTime);
  const checkOutMinutes = parseTimeToMinutes(checkOutDeadline);
  const turnaroundMinutes =
    checkInMinutes != null && checkOutMinutes != null ? checkInMinutes - checkOutMinutes : null;
  const turnaroundLabel = formatDurationMinutes(turnaroundMinutes);
  const hasTurnaroundConflict = turnaroundMinutes != null && turnaroundMinutes <= 0;

  return (
    <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-ink)]">
            Khung giờ nhận / trả phòng &amp; khoảng dọn phòng
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Hạn trả phòng phải sớm hơn giờ nhận phòng để đảm bảo thời gian dọn dẹp giao ca.
          </p>
        </div>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] cursor-pointer"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Chỉnh sửa giờ</span>
          </button>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-3 md:items-stretch">
        {/* Mốc trả phòng */}
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            1. Trả phòng (sáng ngày D+1)
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-[var(--color-ink)] tabular-nums">
            Trước {checkOutDeadline}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {checkOutPolicy?.description || 'Khách hoàn tất trả phòng không muộn hơn mốc này.'}
          </p>
          {showTechnical && checkOutPolicy && <TechnicalKeyBadge policy={checkOutPolicy} />}
        </div>

        {/* Khoảng dọn phòng / chuyển giao */}
        <div
          className={`flex flex-col justify-center rounded-xl border p-3.5 text-center ${
            hasTurnaroundConflict
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-dashed border-violet-300 bg-violet-50/50 text-violet-900'
          }`}
        >
          <div className="inline-flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Khoảng dọn phòng</span>
          </div>
          <p className="mt-1 text-lg font-extrabold tabular-nums">
            {hasTurnaroundConflict
              ? 'Trùng giờ giao ca!'
              : turnaroundLabel || '—'}
          </p>
          <p className="mt-0.5 text-[11px] opacity-80 tabular-nums">
            {hasTurnaroundConflict
              ? 'Hạn trả phòng đang lớn hơn hoặc bằng giờ nhận phòng'
              : `${checkOutDeadline} → ${checkInTime} (giờ Việt Nam)`}
          </p>
        </div>

        {/* Mốc nhận phòng */}
        <div className="rounded-xl border border-[var(--color-border)] bg-white p-3.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
            2. Nhận phòng (từ trưa ngày D)
          </p>
          <p className="mt-1.5 text-xl font-extrabold text-[var(--color-primary)] tabular-nums">
            Từ {checkInTime}
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            {checkInPolicy?.description || 'Khách được nhận phòng từ mốc giờ này trở đi.'}
          </p>
          {showTechnical && checkInPolicy && <TechnicalKeyBadge policy={checkInPolicy} />}
        </div>
      </div>
    </div>
  );
}

/** Phân tích JSON STAY.late_checkout_rules để hiển thị bảng bậc phụ thu trả phòng muộn */
function parseLateCheckoutRulesForDisplay(rawJson) {
  if (!rawJson || !rawJson.trim()) {
    return { valid: false, rules: [] };
  }
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return { valid: false, rules: [] };
    }
    const finite = [];
    let catchAll = null;
    for (const item of parsed) {
      const pct = Number(item?.surcharge_percent);
      if (!Number.isInteger(pct) || pct < 0 || pct > 100) continue;
      if (item?.max_overdue_minutes == null) {
        catchAll = { minutes: null, percent: pct };
      } else {
        const mins = Number(item.max_overdue_minutes);
        if (Number.isInteger(mins) && mins > 0) {
          finite.push({ minutes: mins, percent: pct });
        }
      }
    }
    finite.sort((a, b) => a.minutes - b.minutes);
    const ordered = catchAll ? [...finite, catchAll] : finite;
    if (ordered.length === 0) {
      return { valid: false, rules: [] };
    }

    const rules = ordered.map((current, idx) => {
      let rangeLabel = '';
      if (current.minutes == null) {
        rangeLabel =
          idx === 0
            ? 'Quá hạn trả phòng'
            : `Trễ trên ${formatDurationMinutes(ordered[idx - 1].minutes)}`;
      } else if (idx === 0) {
        rangeLabel = `Trễ tối đa ${formatDurationMinutes(current.minutes)}`;
      } else {
        rangeLabel = `Trễ trên ${formatDurationMinutes(ordered[idx - 1].minutes)} đến ${formatDurationMinutes(current.minutes)}`;
      }
      return {
        minutes: current.minutes,
        percent: current.percent,
        rangeLabel,
      };
    });
    return { valid: true, rules };
  } catch {
    return { valid: false, rules: [] };
  }
}

/** Khối hiển thị Biểu gợi ý phụ thu trả phòng muộn (STAY.late_checkout_rules) */
function LateCheckoutRulesBlock({ policy, showTechnical, onEdit }) {
  const [showRawJson, setShowRawJson] = useState(false);
  const { valid, rules } = parseLateCheckoutRulesForDisplay(policy.policyValue);

  let prettyJson = policy.policyValue || '';
  try {
    prettyJson = JSON.stringify(JSON.parse(policy.policyValue), null, 2);
  } catch {
    // Giữ nguyên nếu JSON lỗi
  }

  return (
    <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-ink)]">
            Biểu gợi ý phụ thu trả phòng muộn
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {policy.description ||
              'Hệ thống tự tính mức gợi ý theo % giá đêm cuối khi khách trả phòng quá hạn; Quản lý có thể miễn hoặc điều chỉnh kèm lý do.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showTechnical && (
            <button
              type="button"
              onClick={() => setShowRawJson((prev) => !prev)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-2.5 text-[11px] font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showRawJson ? 'Ẩn JSON' : 'Xem JSON'}</span>
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit({ mode: 'late_checkout_rules', policy })}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-violet-300 bg-violet-50/70 px-3 text-xs font-semibold text-violet-950 transition hover:bg-violet-100/80 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa biểu phụ thu</span>
            </button>
          )}
        </div>
      </div>

      {valid ? (
        <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                <th className="py-2.5 pl-4 pr-3">Mức thời gian trễ sau hạn trả phòng</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Mức gợi ý phụ thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {rules.map((rule) => (
                <tr key={rule.minutes ?? 'catch-all'} className="bg-white">
                  <td className="py-2.5 pl-4 pr-3 font-medium text-[var(--color-ink)]">
                    {rule.rangeLabel}
                  </td>
                  <td className="py-2.5 pl-3 pr-4 text-right tabular-nums">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        rule.percent === 0
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : rule.percent >= 100
                            ? 'border-rose-200 bg-rose-50 text-rose-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {rule.percent === 0 ? 'Miễn phụ thu (0%)' : `${rule.percent}% giá đêm cuối`}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>Dữ liệu JSON biểu phụ thu trả phòng muộn hiện tại không hợp lệ.</span>
        </div>
      )}

      {showTechnical && showRawJson && (
        <pre className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3 font-mono text-[11px] leading-relaxed text-[var(--color-ink)]">
          {prettyJson}
        </pre>
      )}

      {showTechnical && <TechnicalKeyBadge policy={policy} />}
    </div>
  );
}

/** Khối Nội quy lưu trú đánh số gọn gàng */
function HouseRulesBlock({ policy, showTechnical, onEdit }) {
  const { isDefault, items } = parseHouseRulesForDisplay(policy.policyValue);
  return (
    <div className="pt-4 border-t border-[var(--color-border)] space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-ink)]">Nội quy lưu trú áp dụng chung</h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            Hiển thị công khai trên trang chi tiết homestay và xác nhận đơn đặt phòng của khách.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              isDefault
                ? 'border-gray-200 bg-gray-50 text-gray-700'
                : 'border-violet-200 bg-violet-50 text-violet-800'
            }`}
          >
            {isDefault ? 'Đang dùng 6 nội quy mặc định' : `${items.length} quy định tùy chỉnh`}
          </span>
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit({ mode: 'house_rules', policy })}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa</span>
            </button>
          )}
        </div>
      </div>

      <ol className="grid gap-2 sm:grid-cols-2">
        {items.map((rule, idx) => (
          <li
            key={idx}
            className="flex items-start gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-body)]"
          >
            <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white border border-[var(--color-border)] text-[10px] font-bold text-[var(--color-ink)] tabular-nums">
              {idx + 1}
            </span>
            <span>{rule}</span>
          </li>
        ))}
      </ol>

      {showTechnical && <TechnicalKeyBadge policy={policy} />}
    </div>
  );
}

/**
 * Trực quan hóa Chính sách hủy & hoàn tiền cọc theo chuẩn Airbnb / Booking.com Extranet / Cloudbeds:
 * Thanh Timeline phân vùng màu (Xanh -> Hổ phách -> Đỏ) + Bảng chi tiết bậc hoàn tiền.
 */
function CancellationRefundTimeline({ policy, showTechnical, onEdit }) {
  const [showRawJson, setShowRawJson] = useState(false);
  const { valid, rules } = parseRefundRulesForDisplay(policy.policyValue);

  let prettyJson = policy.policyValue || '';
  try {
    prettyJson = JSON.stringify(JSON.parse(policy.policyValue), null, 2);
  } catch {
    // Giữ nguyên văn bản gốc nếu JSON lỗi
  }

  const getTierTheme = (percent) => {
    if (percent >= 100) {
      return {
        barBg: 'bg-emerald-500',
        softBg: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
        pillClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        dotClass: 'bg-emerald-500',
      };
    }
    if (percent > 0) {
      return {
        barBg: 'bg-amber-400',
        softBg: 'border-amber-200 bg-amber-50/70 text-amber-900',
        pillClass: 'border-amber-200 bg-amber-50 text-amber-800',
        dotClass: 'bg-amber-400',
      };
    }
    return {
      barBg: 'bg-rose-500',
      softBg: 'border-rose-200 bg-rose-50/70 text-rose-900',
      pillClass: 'border-rose-200 bg-rose-50 text-rose-800',
      dotClass: 'bg-rose-500',
    };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-ink)]">
            Biểu bậc hoàn tiền cọc theo thời điểm hủy
          </h3>
          <p className="mt-0.5 text-xs text-[var(--color-muted)]">
            {policy.description ||
              'Hệ thống đối chiếu số ngày còn lại trước ngày nhận phòng (GMT+7) và chọn mốc lớn nhất không vượt quá số ngày đó.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showTechnical && (
            <button
              type="button"
              onClick={() => setShowRawJson((prev) => !prev)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 px-2.5 text-[11px] font-semibold text-[var(--color-body)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showRawJson ? 'Ẩn JSON' : 'Xem JSON'}</span>
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit({ mode: 'refund_rules', policy })}
              className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/70 px-3 text-xs font-semibold text-amber-950 transition hover:bg-amber-100/80 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa bậc hoàn</span>
            </button>
          )}
        </div>
      </div>

      {valid ? (
        <>
          {/* Thanh Timeline trực quan theo mốc từ lúc đặt → ngày nhận phòng */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 p-4 space-y-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-muted)]">
              <span>Thời điểm đặt phòng</span>
              <span>Ngày nhận phòng (Check-in · GMT+7)</span>
            </div>

            {/* Thanh tiến trình phân đoạn màu */}
            <div
              className="grid gap-1.5"
              style={{ gridTemplateColumns: `repeat(${rules.length}, minmax(0, 1fr))` }}
            >
              {rules.map((rule) => {
                const theme = getTierTheme(rule.percent);
                return (
                  <div key={rule.days} className="space-y-2">
                    <div className={`h-2.5 rounded-full ${theme.barBg}`} />
                    <div className={`rounded-xl border px-3 py-2 text-xs ${theme.softBg}`}>
                      <p className="font-bold tabular-nums">
                        {rule.percent > 0 ? `Hoàn ${rule.percent}% cọc` : 'Không hoàn cọc (0%)'}
                      </p>
                      <p className="mt-0.5 text-[11px] opacity-85 tabular-nums">
                        Hủy {rule.rangeLabel} trước nhận phòng
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bảng đối chiếu chi tiết từng bậc */}
          <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                  <th className="py-2.5 pl-4 pr-3">Mốc tối thiểu</th>
                  <th className="py-2.5 px-3">Diễn giải hiển thị cho khách</th>
                  <th className="py-2.5 pl-3 pr-4 text-right">Tỷ lệ hoàn cọc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {rules.map((rule) => {
                  const theme = getTierTheme(rule.percent);
                  return (
                    <tr key={rule.days} className="bg-white">
                      <td className="py-2.5 pl-4 pr-3 font-mono font-bold text-[var(--color-ink)] tabular-nums">
                        <span className="inline-flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${theme.dotClass}`} aria-hidden="true" />
                          <span>≥ {rule.days} ngày</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-[var(--color-body)]">{rule.summary}</td>
                      <td className="py-2.5 pl-3 pr-4 text-right tabular-nums">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${theme.pillClass}`}
                        >
                          {rule.percent > 0 ? `Hoàn ${rule.percent}%` : 'Không hoàn (0%)'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
          <span>Dữ liệu JSON quy tắc hoàn tiền hiện tại không đúng định dạng mảng bậc hoàn cọc.</span>
        </div>
      )}

      {showTechnical && showRawJson && (
        <pre className="overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3 font-mono text-[11px] leading-relaxed text-[var(--color-ink)]">
          {prettyJson}
        </pre>
      )}

      {showTechnical && <TechnicalKeyBadge policy={policy} />}
    </div>
  );
}

/**
 * Trang Xem & Chỉnh sửa chính sách toàn công ty dành cho Giám đốc (/director/policies).
 * Kết nối API-DIR-POL-01 (GET /api/v1/director/policies) và API-DIR-POL-02 (PUT /api/v1/director/policies/{group}/{key}).
 * Thiết kế theo chuẩn PMS ngành lưu trú (Booking.com Extranet / Cloudbeds / Mews) & Stripe Settings:
 * - 4 thẻ tóm tắt giá trị vận hành sống đầu trang
 * - Thanh lọc nhóm + tìm kiếm tức thì + bật/tắt thông số kỹ thuật (progressive disclosure)
 * - Danh sách hàng Key–Value sạch sẽ kết hợp trực quan hóa Timeline hoàn tiền, Chu kỳ nhận–trả phòng & Thẻ ngân hàng + hộp thoại chỉnh sửa trực quan.
 */
export function DirectorPoliciesPage() {
  const [allPolicies, setAllPolicies] = useState([]);
  const [policies, setPolicies] = useState([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [groupFilter, setGroupFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showTechnical, setShowTechnical] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [editTarget, setEditTarget] = useState(null);
  const [saveFeedback, setSaveFeedback] = useState('');

  // Tự ẩn banner thông báo lưu thành công sau 5.5 giây
  useEffect(() => {
    if (!saveFeedback) return undefined;
    const timer = window.setTimeout(() => setSaveFeedback(''), 5500);
    return () => window.clearTimeout(timer);
  }, [saveFeedback]);

  // 1. Nạp toàn bộ chính sách phục vụ 4 thẻ tóm tắt điều hành đầu trang
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchOverview() {
      setOverviewLoading(true);
      try {
        const data = await getDirectorPoliciesApi({ signal });
        if (!signal.aborted) {
          setAllPolicies(data);
        }
      } catch {
        // Lỗi tải chính được xử lý ở effect danh sách bên dưới
      } finally {
        if (!signal.aborted) {
          setOverviewLoading(false);
        }
      }
    }

    fetchOverview();
    return () => controller.abort();
  }, [reloadKey]);

  // 2. Nạp danh sách chính sách theo bộ lọc nhóm từ backend (API-DIR-POL-01)
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function fetchPolicies() {
      setLoading(true);
      setError('');
      try {
        const data = await getDirectorPoliciesApi({
          policyGroup: groupFilter || undefined,
          signal,
        });
        if (!signal.aborted) {
          setPolicies(data);
        }
      } catch (err) {
        if (!signal.aborted) {
          setError(getErrorMessage(err) || 'Không thể tải danh sách chính sách toàn công ty.');
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchPolicies();
    return () => controller.abort();
  }, [groupFilter, reloadKey]);

  const highlights = buildExecutiveHighlights(allPolicies);
  const filteredPolicies = policies.filter((item) => matchesSearchQuery(item, searchQuery));
  const groupedPolicies = groupPoliciesForView(filteredPolicies);

  // Map tra cứu đầy đủ theo "GROUP.key" để khi đang lọc từ khóa vẫn truyền đủ cặp chính sách cho modal
  const allPolicyByKey = {};
  for (const item of allPolicies) {
    allPolicyByKey[`${item.policyGroup}.${item.policyKey}`] = item;
  }

  const handlePolicySaved = (message) => {
    setEditTarget(null);
    setSaveFeedback(message || 'Đã cập nhật chính sách toàn công ty.');
    setReloadKey((v) => v + 1);
  };

  const editModalKey = editTarget
    ? `${editTarget.mode}-${editTarget.policy?.policyGroup || ''}-${editTarget.policy?.policyKey || ''}`
    : 'closed';

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 pb-10">
      {/* ── Header điều hành ── */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[var(--color-primary-soft)] text-[var(--color-primary)]">
            <ScrollText className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                Chính sách toàn công ty
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                <Globe2 className="h-3 w-3" aria-hidden="true" />
                <span>Áp dụng toàn chuỗi</span>
              </span>
            </div>
            <p className="mt-0.5 text-sm text-[var(--color-muted)]">
              Quy chuẩn vận hành chung về đặt phòng, đặt cọc, giờ nhận/trả phòng và hoàn hủy cho mọi cơ sở homestay.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowTechnical((prev) => !prev)}
            aria-pressed={showTechnical}
            className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition cursor-pointer ${
              showTechnical
                ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                : 'border-[var(--color-border-strong)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showTechnical ? 'Ẩn mã kỹ thuật' : 'Thông số kỹ thuật'}</span>
          </button>

          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            disabled={loading}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </header>

      {/* ── 4 thẻ tóm tắt giá trị chính sách sống (At-a-glance Executive Summary) ── */}
      <section aria-label="Tóm tắt chính sách đang hiệu lực" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {GROUP_ORDER.map((groupKey) => {
          const meta = POLICY_GROUP_META[groupKey];
          const summary = highlights[groupKey];
          const Icon = meta.icon;
          const active = groupFilter === groupKey;
          return (
            <button
              key={groupKey}
              type="button"
              onClick={() => setGroupFilter((prev) => (prev === groupKey ? '' : groupKey))}
              className={`${CARD_CLASS} flex flex-col justify-between gap-2.5 p-4 text-left transition cursor-pointer ${
                active ? meta.activeCardClass : 'hover:border-[var(--color-border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--color-muted)]">
                  {meta.shortLabel}
                </span>
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${meta.accentBg}`}>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>

              {overviewLoading ? (
                <div className="space-y-2">
                  <div className="h-6 w-28 animate-pulse rounded-md bg-[var(--color-surface-soft)]" />
                  <div className="h-3.5 w-36 animate-pulse rounded bg-[var(--color-surface-soft)]" />
                </div>
              ) : (
                <div>
                  <p className="text-lg font-extrabold tracking-tight text-[var(--color-ink)] tabular-nums">
                    {summary.headline}
                  </p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--color-muted)]">
                    {summary.detail}
                  </p>
                </div>
              )}
            </button>
          );
        })}
      </section>

      {/* ── Thanh điều hướng nhóm & Tìm kiếm tức thì (Stripe / Linear Settings Pattern) ── */}
      <section className={`${CARD_CLASS} p-3.5 sm:p-4 space-y-3`}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Lọc theo nhóm chính sách">
            {GROUP_TABS.map((tab) => {
              const active = groupFilter === tab.value;
              return (
                <button
                  key={tab.value || 'ALL'}
                  type="button"
                  onClick={() => setGroupFilter(tab.value)}
                  disabled={loading}
                  aria-pressed={active}
                  className={`min-h-9 rounded-full border px-3.5 text-xs font-semibold transition disabled:opacity-60 cursor-pointer ${
                    active
                      ? 'border-[var(--color-ink)] bg-[var(--color-ink)] text-white'
                      : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm chính sách (VD: đặt cọc, 11:00, hoàn)..."
              aria-label="Tìm nhanh chính sách"
              className="min-h-9 w-full rounded-xl border border-[var(--color-border)] bg-white pl-9 pr-8 text-xs text-[var(--color-ink)] placeholder:text-[var(--color-muted)] outline-none focus:border-[var(--color-ink)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5 text-[11px] text-[var(--color-muted)]">
          <p className="inline-flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Các quy định bên dưới được chụp vào từng đơn đặt phòng tại thời điểm tạo — thay đổi trong tương lai không hồi tố các booking đã chốt.
            </span>
          </p>
          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Đang đồng bộ trực tiếp từ hệ thống</span>
          </span>
        </div>
      </section>

      {/* ── Banner lưu chính sách thành công ── */}
      {saveFeedback && (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>{saveFeedback}</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveFeedback('')}
            aria-label="Đóng thông báo"
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* ── Banner lỗi API ── */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={() => setReloadKey((v) => v + 1)}
            className="font-semibold underline cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* ── Nội dung chi tiết các nhóm chính sách ── */}
      {loading ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-48 animate-pulse rounded-2xl bg-[var(--color-surface-soft)]" />
          ))}
        </div>
      ) : groupedPolicies.length === 0 ? (
        <div className={`${CARD_CLASS} px-6 py-14 text-center space-y-2`}>
          <ScrollText className="mx-auto h-10 w-10 text-[var(--color-muted)] opacity-50" aria-hidden="true" />
          <h2 className="text-base font-bold text-[var(--color-ink)]">
            Không tìm thấy chính sách phù hợp
          </h2>
          <p className="text-sm text-[var(--color-muted)]">
            {searchQuery
              ? `Không có tham số nào khớp với từ khóa "${searchQuery}".`
              : 'Nhóm chính sách này hiện chưa có cấu hình nào được lưu.'}
          </p>
          {(searchQuery || groupFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setGroupFilter('');
              }}
              className="mt-2 inline-flex min-h-9 items-center rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
            >
              Xem toàn bộ chính sách
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedPolicies.map(({ group, items }) => {
            const meta = POLICY_GROUP_META[group] || {
              label: `Nhóm ${group}`,
              subtitle: 'Các quy định hệ thống thuộc nhóm này.',
              icon: ScrollText,
              accentBg: 'bg-gray-100 text-gray-700',
              badgeClass: 'border-gray-200 bg-gray-100 text-gray-700',
            };
            const GroupIcon = meta.icon;
            const latestAudit = findLatestAudit(items);

            // Phân tách chuyên biệt cho từng nhóm nghiệp vụ
            const paymentMainItems =
              group === 'PAYMENT' ? items.filter((i) => !BANK_POLICY_KEYS.has(i.policyKey)) : items;
            const paymentBankItems =
              group === 'PAYMENT' ? items.filter((i) => BANK_POLICY_KEYS.has(i.policyKey)) : [];

            const checkInPolicy =
              group === 'STAY' ? items.find((i) => i.policyKey === 'check_in_time') : null;
            const checkOutPolicy =
              group === 'STAY' ? items.find((i) => i.policyKey === 'check_out_deadline') : null;
            const lateCheckoutRulesPolicy =
              group === 'STAY' ? items.find((i) => i.policyKey === 'late_checkout_rules') : null;
            const houseRulesPolicy =
              group === 'STAY' ? items.find((i) => i.policyKey === 'house_rules') : null;
            const otherStayItems =
              group === 'STAY'
                ? items.filter(
                    (i) =>
                      i.policyKey !== 'check_in_time' &&
                      i.policyKey !== 'check_out_deadline' &&
                      i.policyKey !== 'late_checkout_rules' &&
                      i.policyKey !== 'house_rules'
                  )
                : [];

            return (
              <section
                key={group}
                aria-labelledby={`policy-group-${group}`}
                className={`${CARD_CLASS} overflow-hidden`}
              >
                {/* Header nhóm kèm thông tin cập nhật gần nhất (Audit attribution cấp nhóm) */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/45 px-5 py-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl ${meta.accentBg}`}>
                      <GroupIcon className="h-4.5 w-4.5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 id={`policy-group-${group}`} className="text-base font-bold text-[var(--color-ink)]">
                          {meta.label}
                        </h2>
                        {showTechnical && (
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {group}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--color-muted)]">{meta.subtitle}</p>
                    </div>
                  </div>

                  {latestAudit?.updatedAt && (
                    <div className="text-left text-[11px] text-[var(--color-muted)] sm:text-right tabular-nums">
                      <p>Cập nhật gần nhất</p>
                      <p className="font-medium text-[var(--color-body)]">
                        {formatDateTime(latestAudit.updatedAt)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Nội dung chính sách của nhóm */}
                <div className="px-5 py-4 sm:py-5">
                  {group === 'CANCELLATION' ? (
                    <div className="space-y-4">
                      {items
                        .filter((policy) => policy.policyKey === 'refund_rules')
                        .map((policy) => (
                          <CancellationRefundTimeline
                            key={policy.id || policy.policyKey}
                            policy={policy}
                            showTechnical={showTechnical}
                            onEdit={setEditTarget}
                          />
                        ))}
                      {items.some((policy) => policy.policyKey !== 'refund_rules') && (
                        <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)] pt-1">
                          {items
                            .filter((policy) => policy.policyKey !== 'refund_rules')
                            .map((policy) => (
                              <PolicySettingRow
                                key={policy.id || policy.policyKey}
                                policy={policy}
                                showTechnical={showTechnical}
                                onEdit={setEditTarget}
                              />
                            ))}
                        </div>
                      )}
                    </div>
                  ) : group === 'STAY' ? (
                    <div className="space-y-4">
                      {(checkInPolicy || checkOutPolicy) && (
                        <StayScheduleVisual
                          checkInPolicy={checkInPolicy || allPolicyByKey['STAY.check_in_time']}
                          checkOutPolicy={checkOutPolicy || allPolicyByKey['STAY.check_out_deadline']}
                          showTechnical={showTechnical}
                          onEdit={() =>
                            setEditTarget({
                              mode: 'stay_schedule',
                              checkInPolicy: checkInPolicy || allPolicyByKey['STAY.check_in_time'],
                              checkOutPolicy:
                                checkOutPolicy || allPolicyByKey['STAY.check_out_deadline'],
                            })
                          }
                        />
                      )}

                      {otherStayItems.length > 0 && (
                        <div className="divide-y divide-[var(--color-border)]">
                          {otherStayItems.map((policy) => (
                            <PolicySettingRow
                              key={policy.id || policy.policyKey}
                              policy={policy}
                              showTechnical={showTechnical}
                              onEdit={setEditTarget}
                            />
                          ))}
                        </div>
                      )}

                      {lateCheckoutRulesPolicy && (
                        <LateCheckoutRulesBlock
                          policy={lateCheckoutRulesPolicy}
                          showTechnical={showTechnical}
                          onEdit={setEditTarget}
                        />
                      )}

                      {houseRulesPolicy && (
                        <HouseRulesBlock
                          policy={houseRulesPolicy}
                          showTechnical={showTechnical}
                          onEdit={setEditTarget}
                        />
                      )}
                    </div>
                  ) : group === 'PAYMENT' ? (
                    <div>
                      {paymentMainItems.length > 0 && (
                        <div className="divide-y divide-[var(--color-border)]">
                          {paymentMainItems.map((policy) => (
                            <PolicySettingRow
                              key={policy.id || policy.policyKey}
                              policy={policy}
                              showTechnical={showTechnical}
                              onEdit={setEditTarget}
                            />
                          ))}
                        </div>
                      )}
                      {paymentBankItems.length > 0 && (
                        <PaymentBankPreviewCard
                          bankItems={paymentBankItems}
                          showTechnical={showTechnical}
                          onEdit={() =>
                            setEditTarget({
                              mode: 'bank_account',
                              bankNamePolicy:
                                paymentBankItems.find((i) => i.policyKey === 'bank_name') ||
                                allPolicyByKey['PAYMENT.bank_name'],
                              bankAccountNumberPolicy:
                                paymentBankItems.find((i) => i.policyKey === 'bank_account_number') ||
                                allPolicyByKey['PAYMENT.bank_account_number'],
                              bankAccountHolderPolicy:
                                paymentBankItems.find((i) => i.policyKey === 'bank_account_holder') ||
                                allPolicyByKey['PAYMENT.bank_account_holder'],
                            })
                          }
                        />
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--color-border)]">
                      {items.map((policy) => (
                        <PolicySettingRow
                          key={policy.id || policy.policyKey}
                          policy={policy}
                          showTechnical={showTechnical}
                          onEdit={setEditTarget}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ── Hộp thoại chỉnh sửa chính sách (API-DIR-POL-02) ── */}
      {editTarget && (
        <PolicyEditModal
          key={editModalKey}
          target={editTarget}
          allPolicies={allPolicies}
          onClose={() => setEditTarget(null)}
          onSaved={handlePolicySaved}
        />
      )}
    </div>
  );
}

export default DirectorPoliciesPage;
