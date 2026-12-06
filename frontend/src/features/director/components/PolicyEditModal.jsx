import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Info,
  Landmark,
  LoaderCircle,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { updateDirectorPolicyApi } from '../api';
import { getErrorMessage } from '../../../lib/errors';

/** Giới hạn số nguyên và đơn vị hiển thị cho các tham số chính sách đơn lẻ */
const SINGLE_FIELD_SPECS = {
  'BOOKING.min_nights': {
    label: 'Số đêm lưu trú tối thiểu',
    unit: 'đêm',
    min: 1,
    max: 365,
    hint: 'Từ 1 đến 365 đêm và không được lớn hơn số đêm tối đa hiện hành.',
  },
  'BOOKING.max_nights': {
    label: 'Số đêm lưu trú tối đa',
    unit: 'đêm',
    min: 1,
    max: 365,
    hint: 'Từ 1 đến 365 đêm và không được nhỏ hơn số đêm tối thiểu hiện hành.',
  },
  'BOOKING.max_advance_days': {
    label: 'Thời gian đặt trước tối đa',
    unit: 'ngày',
    min: 1,
    max: 1095,
    hint: 'Từ 1 đến 1.095 ngày (tối đa 3 năm).',
  },
  'BOOKING.adjust_min_days_before': {
    label: 'Hạn điều chỉnh đơn đã xác nhận',
    unit: 'ngày trước nhận phòng',
    min: 0,
    max: 365,
    hint: 'Từ 0 đến 365 ngày (0 nghĩa là cho điều chỉnh sát ngày nhận phòng).',
  },
  'BOOKING.max_pending_deposit_bookings': {
    label: 'Số đơn chờ đặt cọc tối đa mỗi khách',
    unit: 'đơn chờ đặt cọc',
    min: 1,
    max: 20,
    hint: 'Từ 1 đến 20 đơn (chỉ đếm các đơn PENDING_DEPOSIT còn hạn giữ chỗ của khách tự đặt).',
  },
  'PAYMENT.deposit_percent': {
    label: 'Tỷ lệ đặt cọc bắt buộc',
    unit: '% tổng tiền phòng',
    min: 1,
    max: 100,
    hint: 'Từ 1% đến 100% (không hỗ trợ 0% vì đơn đặt phòng yêu cầu tiền cọc > 0).',
  },
  'PAYMENT.hold_hours': {
    label: 'Thời hạn giữ chỗ chờ nộp cọc',
    unit: 'giờ',
    min: 1,
    max: 168,
    hint: 'Từ 1 đến 168 giờ (tối đa 7 ngày).',
  },
  'PAYMENT.final_payment_timing': {
    label: 'Thời điểm thanh toán phần còn lại',
    maxLength: 255,
    hint: 'Mô tả ngắn gọn tối đa 255 ký tự (VD: Thanh toán nốt khi trả phòng).',
  },
  'CANCELLATION.refund_processing_days': {
    label: 'Thời hạn xử lý hoàn tiền cọc',
    unit: 'ngày làm việc',
    min: 1,
    max: 30,
    hint: 'Từ 1 đến 30 ngày làm việc kể từ khi xác nhận hủy đơn.',
  },
};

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

function parseInitialHouseRuleLines(rawValue) {
  if (!rawValue || !rawValue.trim()) return [];
  return rawValue
    .split(/\r?\n|;/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseInitialRefundTiers(rawJson) {
  try {
    const parsed = JSON.parse(rawJson || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .map((item, idx) => ({
          id: `${idx}-${item?.days_before_checkin ?? 0}`,
          days: String(item?.days_before_checkin ?? 0),
          percent: String(item?.refund_percent ?? 0),
        }))
        .sort((a, b) => Number(b.days) - Number(a.days));
    }
  } catch {
    // Fallback mặc định bên dưới
  }
  return [
    { id: 'default-7', days: '7', percent: '100' },
    { id: 'default-3', days: '3', percent: '50' },
    { id: 'default-0', days: '0', percent: '0' },
  ];
}

function parseInitialLateCheckoutTiers(rawJson) {
  try {
    const parsed = JSON.parse(rawJson || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) {
      const finite = [];
      let catchAllPercent = '100';
      parsed.forEach((item, idx) => {
        if (item?.max_overdue_minutes == null) {
          catchAllPercent = String(item?.surcharge_percent ?? 100);
        } else {
          finite.push({
            id: `late-${idx}-${item.max_overdue_minutes}`,
            minutes: String(item.max_overdue_minutes),
            percent: String(item?.surcharge_percent ?? 0),
          });
        }
      });
      finite.sort((a, b) => Number(a.minutes) - Number(b.minutes));
      return { finite, catchAllPercent };
    }
  } catch {
    // Fallback mặc định bên dưới
  }
  return {
    finite: [
      { id: 'late-30', minutes: '30', percent: '0' },
      { id: 'late-180', minutes: '180', percent: '30' },
      { id: 'late-360', minutes: '360', percent: '50' },
    ],
    catchAllPercent: '100',
  };
}

function validateLateCheckoutTiersClient(finiteTiers, catchAllPercentStr) {
  if (finiteTiers.length + 1 > 10) {
    return { error: 'Biểu phụ thu trả phòng muộn chỉ hỗ trợ tối đa 10 mốc.', normalized: [] };
  }

  const parsedFinite = [];
  const seenMinutes = new Set();

  for (let i = 0; i < finiteTiers.length; i += 1) {
    const rawMin = String(finiteTiers[i].minutes ?? '').trim();
    const rawPct = String(finiteTiers[i].percent ?? '').trim();
    if (rawMin === '' || rawPct === '') {
      return { error: `Vui lòng điền đầy đủ số phút trễ và % phụ thu ở mốc ${i + 1}.`, normalized: [] };
    }
    const minutes = Number(rawMin);
    const percent = Number(rawPct);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) {
      return { error: `Số phút trễ ở mốc ${i + 1} phải là số nguyên từ 1 đến 1.440 phút (24 giờ).`, normalized: [] };
    }
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      return { error: `Tỷ lệ phụ thu ở mốc ${i + 1} phải là số nguyên từ 0% đến 100%.`, normalized: [] };
    }
    if (seenMinutes.has(minutes)) {
      return { error: `Ngưỡng trễ ${minutes} phút đang bị trùng lặp.`, normalized: [] };
    }
    seenMinutes.add(minutes);
    parsedFinite.push({ max_overdue_minutes: minutes, surcharge_percent: percent });
  }

  const rawCatchAll = String(catchAllPercentStr ?? '').trim();
  if (rawCatchAll === '') {
    return { error: 'Vui lòng nhập tỷ lệ phụ thu cho mốc vượt ngưỡng cao nhất.', normalized: [] };
  }
  const catchAllPercent = Number(rawCatchAll);
  if (!Number.isInteger(catchAllPercent) || catchAllPercent < 0 || catchAllPercent > 100) {
    return { error: 'Tỷ lệ phụ thu cho mốc vượt ngưỡng cao nhất phải là số nguyên từ 0% đến 100%.', normalized: [] };
  }

  parsedFinite.sort((a, b) => a.max_overdue_minutes - b.max_overdue_minutes);
  const ordered = [
    ...parsedFinite,
    { max_overdue_minutes: null, surcharge_percent: catchAllPercent },
  ];

  for (let i = 1; i < ordered.length; i += 1) {
    if (ordered[i].surcharge_percent < ordered[i - 1].surcharge_percent) {
      return {
        error: `Tỷ lệ phụ thu không hợp lý: mốc trễ lâu hơn (${ordered[i].surcharge_percent}%) không được thấp hơn mốc ngắn hơn (${ordered[i - 1].surcharge_percent}%).`,
        normalized: [],
      };
    }
  }

  return { error: '', normalized: ordered };
}

function validateRefundTiersClient(tiers) {
  if (!Array.isArray(tiers) || tiers.length === 0) {
    return { error: 'Cần có ít nhất 1 mốc hoàn tiền cọc.', normalized: [] };
  }
  if (tiers.length > 10) {
    return { error: 'Chỉ hỗ trợ tối đa 10 mốc hoàn tiền cọc.', normalized: [] };
  }

  const parsed = [];
  const seenDays = new Set();
  let hasZero = false;

  for (let i = 0; i < tiers.length; i += 1) {
    const rawDays = String(tiers[i].days ?? '').trim();
    const rawPercent = String(tiers[i].percent ?? '').trim();
    if (rawDays === '' || rawPercent === '') {
      return { error: `Vui lòng điền đầy đủ số ngày và tỷ lệ hoàn ở dòng ${i + 1}.`, normalized: [] };
    }
    const days = Number(rawDays);
    const percent = Number(rawPercent);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      return { error: `Số ngày ở dòng ${i + 1} phải là số nguyên từ 0 đến 365.`, normalized: [] };
    }
    if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
      return { error: `Tỷ lệ hoàn ở dòng ${i + 1} phải là số nguyên từ 0% đến 100%.`, normalized: [] };
    }
    if (seenDays.has(days)) {
      return { error: `Mốc ${days} ngày trước nhận phòng đang bị trùng lặp.`, normalized: [] };
    }
    seenDays.add(days);
    if (days === 0) hasZero = true;
    parsed.push({ days_before_checkin: days, refund_percent: percent });
  }

  if (!hasZero) {
    return {
      error: 'Bắt buộc phải có mốc 0 ngày (hủy sát ngày nhận phòng) để tránh lỗi khi khách hủy đơn.',
      normalized: [],
    };
  }

  const asc = [...parsed].sort((a, b) => a.days_before_checkin - b.days_before_checkin);
  for (let i = 1; i < asc.length; i += 1) {
    if (asc[i].refund_percent < asc[i - 1].refund_percent) {
      return {
        error: `Tỷ lệ hoàn không hợp lý: hủy sớm hơn (≥ ${asc[i].days_before_checkin} ngày: ${asc[i].refund_percent}%) không được thấp hơn hủy sát ngày hơn (≥ ${asc[i - 1].days_before_checkin} ngày: ${asc[i - 1].refund_percent}%).`,
        normalized: [],
      };
    }
  }

  const desc = [...parsed].sort((a, b) => b.days_before_checkin - a.days_before_checkin);
  return { error: '', normalized: desc };
}

function getTierTheme(percent) {
  if (percent >= 100) {
    return {
      barBg: 'bg-emerald-500',
      softBg: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
    };
  }
  if (percent > 0) {
    return {
      barBg: 'bg-amber-400',
      softBg: 'border-amber-200 bg-amber-50/70 text-amber-900',
    };
  }
  return {
    barBg: 'bg-rose-500',
    softBg: 'border-rose-200 bg-rose-50/70 text-rose-900',
  };
}

/**
 * Hộp thoại chỉnh sửa chính sách toàn công ty (API-DIR-POL-02: PUT /api/v1/director/policies/{group}/{key}).
 * Hỗ trợ 5 chế độ trực quan:
 * - single: tham số đơn lẻ (số nguyên / văn bản / mô tả)
 * - stay_schedule: cặp giờ nhận & trả phòng kèm preview khoảng dọn phòng + thứ tự lưu thông minh
 * - bank_account: cụm 3 thông tin tài khoản ngân hàng nhận cọc
 * - house_rules: danh sách động nội quy lưu trú (+ khôi phục mặc định)
 * - refund_rules: trình dựng bậc hoàn tiền cọc trực quan + Live Timeline Preview (không phải gõ JSON thô)
 */
export function PolicyEditModal({ target, allPolicies = [], onClose, onSaved }) {
  const mode = target?.mode || 'single';
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // State cho chế độ single
  const [singleValue, setSingleValue] = useState(() =>
    mode === 'single' ? target?.policy?.policyValue ?? '' : ''
  );
  const [singleDescription, setSingleDescription] = useState(() =>
    mode === 'single' ? target?.policy?.description ?? '' : ''
  );

  // State cho chế độ stay_schedule
  const [checkInTime, setCheckInTime] = useState(() =>
    mode === 'stay_schedule' ? target?.checkInPolicy?.policyValue || '11:00' : '11:00'
  );
  const [checkOutDeadline, setCheckOutDeadline] = useState(() =>
    mode === 'stay_schedule' ? target?.checkOutPolicy?.policyValue || '08:00' : '08:00'
  );

  // State cho chế độ bank_account
  const [bankName, setBankName] = useState(() =>
    mode === 'bank_account' ? target?.bankNamePolicy?.policyValue || '' : ''
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(() =>
    mode === 'bank_account' ? target?.bankAccountNumberPolicy?.policyValue || '' : ''
  );
  const [bankAccountHolder, setBankAccountHolder] = useState(() =>
    mode === 'bank_account' ? target?.bankAccountHolderPolicy?.policyValue || '' : ''
  );

  // State cho chế độ house_rules
  const [houseRuleLines, setHouseRuleLines] = useState(() =>
    mode === 'house_rules' ? parseInitialHouseRuleLines(target?.policy?.policyValue) : []
  );

  // State cho chế độ refund_rules
  const [refundTiers, setRefundTiers] = useState(() =>
    mode === 'refund_rules' ? parseInitialRefundTiers(target?.policy?.policyValue) : []
  );

  // State cho chế độ late_checkout_rules
  const [lateFiniteTiers, setLateFiniteTiers] = useState(() =>
    mode === 'late_checkout_rules'
      ? parseInitialLateCheckoutTiers(target?.policy?.policyValue).finite
      : []
  );
  const [lateCatchAllPercent, setLateCatchAllPercent] = useState(() =>
    mode === 'late_checkout_rules'
      ? parseInitialLateCheckoutTiers(target?.policy?.policyValue).catchAllPercent
      : '100'
  );

  // Đóng bằng phím Escape khi không đang gửi request
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !saving) {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose, saving]);

  const policyMap = {};
  for (const p of allPolicies) {
    policyMap[`${p.policyGroup}.${p.policyKey}`] = p.policyValue;
  }

  const singleCompositeKey =
    mode === 'single' && target?.policy
      ? `${target.policy.policyGroup}.${target.policy.policyKey}`
      : '';
  const singleSpec = SINGLE_FIELD_SPECS[singleCompositeKey] || null;

  // Xem trước khoảng dọn phòng cho stay_schedule
  const stayCheckInMin = parseTimeToMinutes(checkInTime);
  const stayCheckOutMin = parseTimeToMinutes(checkOutDeadline);
  const stayTurnaroundMin =
    stayCheckInMin != null && stayCheckOutMin != null ? stayCheckInMin - stayCheckOutMin : null;
  const stayTurnaroundLabel = formatDurationMinutes(stayTurnaroundMin);
  const hasStayConflict = stayTurnaroundMin != null && stayTurnaroundMin <= 0;

  // Xem trước Live Timeline cho refund_rules
  const refundValidation = mode === 'refund_rules' ? validateRefundTiersClient(refundTiers) : null;
  const lateCheckoutValidation =
    mode === 'late_checkout_rules'
      ? validateLateCheckoutTiersClient(lateFiniteTiers, lateCatchAllPercent)
      : null;

  const modalTitle =
    mode === 'stay_schedule'
      ? 'Chỉnh sửa giờ nhận & trả phòng'
      : mode === 'bank_account'
        ? 'Chỉnh sửa tài khoản ngân hàng nhận cọc'
        : mode === 'house_rules'
          ? 'Chỉnh sửa nội quy lưu trú'
          : mode === 'refund_rules'
            ? 'Chỉnh sửa biểu tỷ lệ hoàn tiền cọc'
            : mode === 'late_checkout_rules'
              ? 'Chỉnh sửa biểu phụ thu trả phòng muộn'
              : `Chỉnh sửa: ${singleSpec?.label || target?.policy?.policyKey || 'Chính sách'}`;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');

    try {
      if (mode === 'single' && target?.policy) {
        const policy = target.policy;
        const trimmedVal = String(singleValue ?? '').trim();
        const trimmedDesc = String(singleDescription ?? '').trim();

        if (!trimmedVal) {
          setFormError('Giá trị chính sách không được để trống.');
          return;
        }
        if (policy.valueType === 'INT') {
          const parsedInt = Number(trimmedVal);
          if (!Number.isInteger(parsedInt)) {
            setFormError('Giá trị phải là số nguyên hợp lệ.');
            return;
          }
          if (singleSpec?.min != null && parsedInt < singleSpec.min) {
            setFormError(`Giá trị không được nhỏ hơn ${singleSpec.min}.`);
            return;
          }
          if (singleSpec?.max != null && parsedInt > singleSpec.max) {
            setFormError(`Giá trị không được lớn hơn ${singleSpec.max}.`);
            return;
          }
          if (singleCompositeKey === 'BOOKING.min_nights') {
            const currentMax = Number(policyMap['BOOKING.max_nights']);
            if (Number.isInteger(currentMax) && parsedInt > currentMax) {
              setFormError(
                `Số đêm tối thiểu (${parsedInt}) không được lớn hơn số đêm tối đa hiện tại (${currentMax} đêm).`
              );
              return;
            }
          }
          if (singleCompositeKey === 'BOOKING.max_nights') {
            const currentMin = Number(policyMap['BOOKING.min_nights']);
            if (Number.isInteger(currentMin) && parsedInt < currentMin) {
              setFormError(
                `Số đêm tối đa (${parsedInt}) không được nhỏ hơn số đêm tối thiểu hiện tại (${currentMin} đêm).`
              );
              return;
            }
          }
        }
        if (singleSpec?.maxLength && trimmedVal.length > singleSpec.maxLength) {
          setFormError(`Giá trị không được vượt quá ${singleSpec.maxLength} ký tự.`);
          return;
        }
        if (trimmedDesc.length > 255) {
          setFormError('Mô tả chính sách không được vượt quá 255 ký tự.');
          return;
        }

        setSaving(true);
        await updateDirectorPolicyApi(policy.policyGroup, policy.policyKey, {
          valueType: policy.valueType,
          policyValue: trimmedVal,
          description: trimmedDesc,
        });
        onSaved(`Đã cập nhật chính sách "${singleSpec?.label || policy.policyKey}".`);
        return;
      }

      if (mode === 'stay_schedule') {
        const trimmedIn = checkInTime.trim();
        const trimmedOut = checkOutDeadline.trim();
        const inMin = parseTimeToMinutes(trimmedIn);
        const outMin = parseTimeToMinutes(trimmedOut);
        if (inMin == null || outMin == null) {
          setFormError('Vui lòng chọn giờ nhận và hạn trả phòng hợp lệ theo định dạng 24 giờ (HH:mm).');
          return;
        }
        if (outMin >= inMin) {
          setFormError(
            `Hạn trả phòng (${trimmedOut}) phải trước giờ nhận phòng (${trimmedIn}) để đảm bảo thời gian dọn phòng.`
          );
          return;
        }

        const oldIn = target?.checkInPolicy?.policyValue || '11:00';
        const oldOut = target?.checkOutPolicy?.policyValue || '08:00';
        const inChanged = trimmedIn !== oldIn;
        const outChanged = trimmedOut !== oldOut;

        if (!inChanged && !outChanged) {
          onClose();
          return;
        }

        setSaving(true);
        const oldInMin = parseTimeToMinutes(oldIn) ?? 660;
        // Thứ tự gọi API thông minh để không vi phạm ràng buộc chéo tạm thời khi đổi đồng thời cả 2 mốc giờ:
        // - Nếu đẩy giờ nhận phòng muộn hơn (hoặc tăng cả 2): cập nhật check_in_time TRƯỚC, check_out_deadline SAU.
        // - Nếu kéo giờ nhận phòng sớm hơn (hoặc giảm cả 2): cập nhật check_out_deadline TRƯỚC, check_in_time SAU.
        if (inChanged && outChanged) {
          if (inMin > oldInMin) {
            await updateDirectorPolicyApi('STAY', 'check_in_time', {
              valueType: target?.checkInPolicy?.valueType || 'TIME',
              policyValue: trimmedIn,
            });
            await updateDirectorPolicyApi('STAY', 'check_out_deadline', {
              valueType: target?.checkOutPolicy?.valueType || 'TIME',
              policyValue: trimmedOut,
            });
          } else {
            await updateDirectorPolicyApi('STAY', 'check_out_deadline', {
              valueType: target?.checkOutPolicy?.valueType || 'TIME',
              policyValue: trimmedOut,
            });
            await updateDirectorPolicyApi('STAY', 'check_in_time', {
              valueType: target?.checkInPolicy?.valueType || 'TIME',
              policyValue: trimmedIn,
            });
          }
        } else if (inChanged) {
          await updateDirectorPolicyApi('STAY', 'check_in_time', {
            valueType: target?.checkInPolicy?.valueType || 'TIME',
            policyValue: trimmedIn,
          });
        } else if (outChanged) {
          await updateDirectorPolicyApi('STAY', 'check_out_deadline', {
            valueType: target?.checkOutPolicy?.valueType || 'TIME',
            policyValue: trimmedOut,
          });
        }

        onSaved(`Đã cập nhật khung giờ lưu trú (Nhận từ ${trimmedIn} · Trả trước ${trimmedOut}).`);
        return;
      }

      if (mode === 'bank_account') {
        const trimmedName = bankName.trim();
        const trimmedNum = bankAccountNumber.trim();
        const trimmedHolder = bankAccountHolder.trim().replace(/\s+/g, ' ');

        if (!trimmedName) {
          setFormError('Tên ngân hàng nhận đặt cọc không được để trống.');
          return;
        }
        if (trimmedName.length > 100) {
          setFormError('Tên ngân hàng không được vượt quá 100 ký tự.');
          return;
        }
        if (!/^[0-9]{6,20}$/.test(trimmedNum)) {
          setFormError('Số tài khoản ngân hàng phải gồm từ 6 đến 20 chữ số và chỉ chứa ký tự 0–9.');
          return;
        }
        if (!/^[\p{L}\s]{2,50}$/u.test(trimmedHolder)) {
          setFormError('Tên chủ tài khoản phải từ 2 đến 50 ký tự chữ cái, không chứa số hoặc ký tự đặc biệt.');
          return;
        }

        const updates = [];
        if (target?.bankNamePolicy && trimmedName !== target.bankNamePolicy.policyValue) {
          updates.push(['bank_name', target.bankNamePolicy.valueType || 'STRING', trimmedName]);
        }
        if (
          target?.bankAccountNumberPolicy &&
          trimmedNum !== target.bankAccountNumberPolicy.policyValue
        ) {
          updates.push([
            'bank_account_number',
            target.bankAccountNumberPolicy.valueType || 'STRING',
            trimmedNum,
          ]);
        }
        if (
          target?.bankAccountHolderPolicy &&
          trimmedHolder !== target.bankAccountHolderPolicy.policyValue
        ) {
          updates.push([
            'bank_account_holder',
            target.bankAccountHolderPolicy.valueType || 'STRING',
            trimmedHolder,
          ]);
        }

        if (updates.length === 0) {
          onClose();
          return;
        }

        setSaving(true);
        for (const [key, valueType, val] of updates) {
          await updateDirectorPolicyApi('PAYMENT', key, {
            valueType,
            policyValue: val,
          });
        }
        onSaved('Đã cập nhật thông tin tài khoản ngân hàng nhận đặt cọc.');
        return;
      }

      if (mode === 'house_rules' && target?.policy) {
        const cleanedLines = houseRuleLines.map((line) => line.trim()).filter(Boolean);
        const joined = cleanedLines.join('\n');
        if (joined.length > 4000) {
          setFormError('Tổng độ dài nội quy lưu trú không được vượt quá 4.000 ký tự.');
          return;
        }

        setSaving(true);
        await updateDirectorPolicyApi('STAY', 'house_rules', {
          valueType: target.policy.valueType || 'TEXT',
          policyValue: joined,
        });
        onSaved(
          cleanedLines.length === 0
            ? 'Đã khôi phục áp dụng 6 nội quy lưu trú mặc định của hệ thống.'
            : `Đã cập nhật ${cleanedLines.length} điều khoản nội quy lưu trú.`
        );
        return;
      }

      if (mode === 'refund_rules' && target?.policy) {
        const check = validateRefundTiersClient(refundTiers);
        if (check.error) {
          setFormError(check.error);
          return;
        }

        setSaving(true);
        await updateDirectorPolicyApi('CANCELLATION', 'refund_rules', {
          valueType: target.policy.valueType || 'JSON',
          policyValue: JSON.stringify(check.normalized),
        });
        onSaved(`Đã cập nhật biểu hoàn tiền cọc (${check.normalized.length} mốc áp dụng).`);
        return;
      }

      if (mode === 'late_checkout_rules' && target?.policy) {
        const check = validateLateCheckoutTiersClient(lateFiniteTiers, lateCatchAllPercent);
        if (check.error) {
          setFormError(check.error);
          return;
        }

        setSaving(true);
        await updateDirectorPolicyApi('STAY', 'late_checkout_rules', {
          valueType: target.policy.valueType || 'JSON',
          policyValue: JSON.stringify(check.normalized),
        });
        onSaved(`Đã cập nhật biểu phụ thu trả phòng muộn (${check.normalized.length} mốc áp dụng).`);
      }
    } catch (err) {
      setFormError(getErrorMessage(err) || 'Không thể lưu thay đổi chính sách.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-edit-modal-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-white shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="policy-edit-modal-title"
              className="text-base font-bold text-[var(--color-ink)]"
            >
              {modalTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Thay đổi có hiệu lực ngay cho các đơn đặt phòng mới; không hồi tố các booking đã chốt trước đó.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Đóng hộp thoại chỉnh sửa chính sách"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--color-border)] text-[var(--color-muted)] transition hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] disabled:opacity-40 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden" noValidate>
          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
            {/* Chế độ 1: Tham số đơn lẻ */}
            {mode === 'single' && target?.policy && (
              <>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="policy-single-value"
                      className="text-xs font-bold text-[var(--color-ink)]"
                    >
                      Giá trị mới <span className="text-rose-600">*</span>
                    </label>
                    <span className="font-mono text-[11px] text-[var(--color-muted)]">
                      {target.policy.policyGroup}.{target.policy.policyKey} ({target.policy.valueType})
                    </span>
                  </div>

                  {target.policy.valueType === 'INT' ? (
                    <div className="flex items-center gap-2">
                      <input
                        id="policy-single-value"
                        type="number"
                        step="1"
                        min={singleSpec?.min}
                        max={singleSpec?.max}
                        value={singleValue}
                        onChange={(e) => {
                          setSingleValue(e.target.value);
                          if (formError) setFormError('');
                        }}
                        disabled={saving}
                        className="min-h-10 w-44 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)] disabled:opacity-60"
                      />
                      {singleSpec?.unit && (
                        <span className="text-xs font-semibold text-[var(--color-muted)]">
                          {singleSpec.unit}
                        </span>
                      )}
                    </div>
                  ) : (
                    <input
                      id="policy-single-value"
                      type="text"
                      maxLength={singleSpec?.maxLength || 255}
                      value={singleValue}
                      onChange={(e) => {
                        setSingleValue(e.target.value);
                        if (formError) setFormError('');
                      }}
                      disabled={saving}
                      className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-medium text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)] disabled:opacity-60"
                    />
                  )}

                  {singleSpec?.hint && (
                    <p className="text-[11px] text-[var(--color-muted)]">{singleSpec.hint}</p>
                  )}

                  {singleCompositeKey === 'BOOKING.min_nights' && policyMap['BOOKING.max_nights'] && (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-medium text-sky-900">
                      <Info className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                      <span>
                        Số đêm tối đa hiện hành: <strong>{policyMap['BOOKING.max_nights']} đêm</strong>.
                      </span>
                    </p>
                  )}
                  {singleCompositeKey === 'BOOKING.max_nights' && policyMap['BOOKING.min_nights'] && (
                    <p className="inline-flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-medium text-sky-900">
                      <Info className="h-3.5 w-3.5 shrink-0 text-sky-600" aria-hidden="true" />
                      <span>
                        Số đêm tối thiểu hiện hành: <strong>{policyMap['BOOKING.min_nights']} đêm</strong>.
                      </span>
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-[var(--color-border)]">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="policy-single-description"
                      className="text-xs font-bold text-[var(--color-ink)]"
                    >
                      Mô tả hiển thị (tùy chọn)
                    </label>
                    <span className="text-[11px] text-[var(--color-muted)] tabular-nums">
                      {singleDescription.trim().length}/255
                    </span>
                  </div>
                  <textarea
                    id="policy-single-description"
                    rows={2}
                    maxLength={255}
                    value={singleDescription}
                    onChange={(e) => setSingleDescription(e.target.value)}
                    disabled={saving}
                    placeholder="Mô tả ngắn giải thích ý nghĩa chính sách..."
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)] disabled:opacity-60"
                  />
                </div>
              </>
            )}

            {/* Chế độ 2: Giờ nhận / trả phòng + live preview khoảng dọn phòng */}
            {mode === 'stay_schedule' && (
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="policy-checkout-time"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]"
                    >
                      <Clock className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />
                      <span>Hạn trả phòng (sáng ngày D+1) *</span>
                    </label>
                    <input
                      id="policy-checkout-time"
                      type="time"
                      value={checkOutDeadline}
                      onChange={(e) => {
                        setCheckOutDeadline(e.target.value);
                        if (formError) setFormError('');
                      }}
                      disabled={saving}
                      className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                    />
                    <p className="text-[11px] text-[var(--color-muted)]">
                      Mốc giờ muộn nhất khách cần hoàn tất check-out.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="policy-checkin-time"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]"
                    >
                      <Clock className="h-3.5 w-3.5 text-[var(--color-primary)]" aria-hidden="true" />
                      <span>Giờ nhận phòng (từ trưa ngày D) *</span>
                    </label>
                    <input
                      id="policy-checkin-time"
                      type="time"
                      value={checkInTime}
                      onChange={(e) => {
                        setCheckInTime(e.target.value);
                        if (formError) setFormError('');
                      }}
                      disabled={saving}
                      className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                    />
                    <p className="text-[11px] text-[var(--color-muted)]">
                      Quản lý chỉ thực hiện check-in từ mốc giờ này trở đi.
                    </p>
                  </div>
                </div>

                {/* Live Preview khoảng dọn phòng giao ca */}
                <div
                  className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
                    hasStayConflict
                      ? 'border-rose-200 bg-rose-50 text-rose-800'
                      : 'border-violet-200 bg-violet-50/60 text-violet-950'
                  }`}
                >
                  <span className="inline-flex items-center gap-2 font-semibold">
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {hasStayConflict
                        ? 'Xung đột giao ca: hạn trả phòng phải trước giờ nhận phòng!'
                        : `Khoảng thời gian dọn phòng giao ca: ${stayTurnaroundLabel || '—'}`}
                    </span>
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    {checkOutDeadline || '--:--'} → {checkInTime || '--:--'}
                  </span>
                </div>
              </div>
            )}

            {/* Chế độ 3: Cụm 3 trường Tài khoản ngân hàng nhận cọc */}
            {mode === 'bank_account' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="policy-bank-name"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]"
                  >
                    <Landmark className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Tên ngân hàng *</span>
                  </label>
                  <input
                    id="policy-bank-name"
                    type="text"
                    maxLength={100}
                    value={bankName}
                    onChange={(e) => {
                      setBankName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    disabled={saving}
                    placeholder="VD: Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank)"
                    className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="policy-bank-number"
                      className="text-xs font-bold text-[var(--color-ink)]"
                    >
                      Số tài khoản (6–20 chữ số) *
                    </label>
                    <input
                      id="policy-bank-number"
                      type="text"
                      inputMode="numeric"
                      maxLength={20}
                      value={bankAccountNumber}
                      onChange={(e) => {
                        setBankAccountNumber(e.target.value.replace(/\s+/g, ''));
                        if (formError) setFormError('');
                      }}
                      disabled={saving}
                      placeholder="VD: 998877665544"
                      className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 font-mono text-sm font-bold tracking-wider text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="policy-bank-holder"
                      className="text-xs font-bold text-[var(--color-ink)]"
                    >
                      Chủ tài khoản (2–50 chữ cái) *
                    </label>
                    <input
                      id="policy-bank-holder"
                      type="text"
                      maxLength={50}
                      value={bankAccountHolder}
                      onChange={(e) => {
                        setBankAccountHolder(e.target.value);
                        if (formError) setFormError('');
                      }}
                      disabled={saving}
                      placeholder="VD: CONG TY CP HOMESTAY VIET NAM"
                      className="min-h-10 w-full rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 font-mono text-sm font-bold text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary-soft)]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Chế độ 4: Danh sách động Nội quy lưu trú */}
            {mode === 'house_rules' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[var(--color-muted)]">
                    Mỗi ô tương ứng một điều khoản hiển thị cho khách. Để trống toàn bộ sẽ dùng 6 nội quy mặc định của hệ thống.
                  </p>
                  <div className="flex items-center gap-2">
                    {houseRuleLines.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setHouseRuleLines([]);
                          if (formError) setFormError('');
                        }}
                        disabled={saving}
                        className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[var(--color-border)] bg-white px-2.5 text-[11px] font-semibold text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Dùng mặc định</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setHouseRuleLines((prev) => [...prev, ''])}
                      disabled={saving}
                      className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-[11px] font-bold text-violet-800 hover:bg-violet-100 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thêm nội quy</span>
                    </button>
                  </div>
                </div>

                {houseRuleLines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-surface-soft)]/50 p-5 text-center space-y-2">
                    <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" aria-hidden="true" />
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Đang chọn chế độ 6 nội quy mặc định của hệ thống
                    </p>
                    <p className="text-[11px] text-[var(--color-muted)]">
                      Bấm &ldquo;Thêm nội quy&rdquo; nếu bạn muốn soạn bộ nội quy riêng cho chuỗi homestay.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {houseRuleLines.map((line, index) => (
                      <div key={index} className="flex items-start gap-2">
                        <span className="mt-2 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--color-surface-soft)] text-[11px] font-bold text-[var(--color-ink)] tabular-nums">
                          {index + 1}
                        </span>
                        <input
                          type="text"
                          value={line}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            setHouseRuleLines((prev) =>
                              prev.map((item, idx) => (idx === index ? nextVal : item))
                            );
                            if (formError) setFormError('');
                          }}
                          disabled={saving}
                          placeholder={`Nhập nội quy số ${index + 1}...`}
                          className="min-h-10 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 text-xs text-[var(--color-ink)] outline-none focus:border-[var(--color-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setHouseRuleLines((prev) => prev.filter((_, idx) => idx !== index))
                          }
                          disabled={saving}
                          aria-label={`Xóa nội quy số ${index + 1}`}
                          className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-transparent text-[var(--color-muted)] hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                    <p className="text-right text-[11px] text-[var(--color-muted)] tabular-nums">
                      Tổng độ dài: {houseRuleLines.map((l) => l.trim()).filter(Boolean).join('\n').length}/4.000 ký tự
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Chế độ 5: Rule Builder + Live Timeline Preview cho CANCELLATION.refund_rules */}
            {mode === 'refund_rules' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[var(--color-muted)]">
                    Bắt buộc có mốc <strong>0 ngày</strong>; hủy càng sớm thì tỷ lệ hoàn tiền cọc phải lớn hơn hoặc bằng mốc sát ngày hơn.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setRefundTiers((prev) => [
                        ...prev,
                        { id: `tier-${Date.now()}-${prev.length}`, days: '', percent: '' },
                      ])
                    }
                    disabled={saving || refundTiers.length >= 10}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm mốc hoàn tiền</span>
                  </button>
                </div>

                {/* Bảng nhập các mốc */}
                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        <th className="py-2.5 pl-4 pr-3">Trước nhận phòng (ngày)</th>
                        <th className="py-2.5 px-3">Tỷ lệ hoàn cọc (%)</th>
                        <th className="py-2.5 pl-3 pr-4 text-right w-14">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {refundTiers.map((tier, index) => (
                        <tr key={tier.id} className="bg-white">
                          <td className="py-2 pl-4 pr-3">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[var(--color-muted)]">≥</span>
                              <input
                                type="number"
                                step="1"
                                min={0}
                                max={365}
                                value={tier.days}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setRefundTiers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === index ? { ...item, days: nextVal } : item
                                    )
                                  );
                                  if (formError) setFormError('');
                                }}
                                disabled={saving}
                                aria-label={`Số ngày trước nhận phòng mốc ${index + 1}`}
                                className="min-h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)]"
                              />
                              <span className="text-[var(--color-muted)]">ngày</span>
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="1"
                                min={0}
                                max={100}
                                value={tier.percent}
                                onChange={(e) => {
                                  const nextVal = e.target.value;
                                  setRefundTiers((prev) =>
                                    prev.map((item, idx) =>
                                      idx === index ? { ...item, percent: nextVal } : item
                                    )
                                  );
                                  if (formError) setFormError('');
                                }}
                                disabled={saving}
                                aria-label={`Tỷ lệ hoàn cọc mốc ${index + 1}`}
                                className="min-h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)]"
                              />
                              <span className="text-[var(--color-muted)]">%</span>
                            </div>
                          </td>
                          <td className="py-2 pl-3 pr-4 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setRefundTiers((prev) => prev.filter((_, idx) => idx !== index))
                              }
                              disabled={saving || refundTiers.length <= 1}
                              aria-label={`Xóa mốc ${index + 1}`}
                              className="inline-grid h-8 w-8 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Timeline Preview ngay trong hộp thoại */}
                {refundValidation && !refundValidation.error && refundValidation.normalized.length > 0 && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[var(--color-muted)]">
                      <span>Xem trước Timeline hoàn cọc</span>
                      <span>Check-in (GMT+7)</span>
                    </div>
                    <div
                      className="grid gap-1.5"
                      style={{
                        gridTemplateColumns: `repeat(${refundValidation.normalized.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {refundValidation.normalized.map((item, idx, arr) => {
                        const theme = getTierTheme(item.refund_percent);
                        const rangeText =
                          idx === 0
                            ? `≥ ${item.days_before_checkin} ngày`
                            : item.days_before_checkin > 0
                              ? `${item.days_before_checkin}–${arr[idx - 1].days_before_checkin - 1} ngày`
                              : `< ${arr[idx - 1].days_before_checkin} ngày`;
                        return (
                          <div key={item.days_before_checkin} className="space-y-1.5">
                            <div className={`h-2 rounded-full ${theme.barBg}`} />
                            <div className={`rounded-lg border px-2 py-1.5 text-[11px] ${theme.softBg}`}>
                              <p className="font-bold tabular-nums">
                                {item.refund_percent > 0 ? `Hoàn ${item.refund_percent}%` : '0%'}
                              </p>
                              <p className="opacity-85 tabular-nums">{rangeText}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Chế độ 6: Rule Builder cho STAY.late_checkout_rules */}
            {mode === 'late_checkout_rules' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[var(--color-muted)]">
                    Định nghĩa tỷ lệ gợi ý phụ thu (% giá đêm cuối) theo số phút trễ sau hạn trả phòng. Trễ càng lâu thì % phụ thu phải lớn hơn hoặc bằng mốc ngắn hơn.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setLateFiniteTiers((prev) => [
                        ...prev,
                        { id: `late-${Date.now()}-${prev.length}`, minutes: '', percent: '' },
                      ])
                    }
                    disabled={saving || lateFiniteTiers.length >= 9}
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2.5 text-[11px] font-bold text-violet-900 hover:bg-violet-100 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Thêm ngưỡng trễ</span>
                  </button>
                </div>

                <div className="overflow-hidden rounded-xl border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
                        <th className="py-2.5 pl-4 pr-3">Ngưỡng trễ tối đa (phút)</th>
                        <th className="py-2.5 px-3">Phụ thu (% giá đêm cuối)</th>
                        <th className="py-2.5 pl-3 pr-4 text-right w-14">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {lateFiniteTiers.map((tier, index) => {
                        const minsNum = Number(tier.minutes);
                        const humanHint =
                          Number.isInteger(minsNum) && minsNum > 0
                            ? formatDurationMinutes(minsNum)
                            : null;
                        return (
                          <tr key={tier.id} className="bg-white">
                            <td className="py-2 pl-4 pr-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-[var(--color-muted)]">≤</span>
                                <input
                                  type="number"
                                  step="1"
                                  min={1}
                                  max={1440}
                                  value={tier.minutes}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setLateFiniteTiers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === index ? { ...item, minutes: nextVal } : item
                                      )
                                    );
                                    if (formError) setFormError('');
                                  }}
                                  disabled={saving}
                                  aria-label={`Ngưỡng số phút trễ mốc ${index + 1}`}
                                  className="min-h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)]"
                                />
                                <span className="text-[var(--color-muted)]">phút</span>
                                {humanHint && (
                                  <span className="rounded bg-[var(--color-surface-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-body)]">
                                    = {humanHint}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  step="1"
                                  min={0}
                                  max={100}
                                  value={tier.percent}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setLateFiniteTiers((prev) =>
                                      prev.map((item, idx) =>
                                        idx === index ? { ...item, percent: nextVal } : item
                                      )
                                    );
                                    if (formError) setFormError('');
                                  }}
                                  disabled={saving}
                                  aria-label={`Tỷ lệ phụ thu mốc ${index + 1}`}
                                  className="min-h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)]"
                                />
                                <span className="text-[var(--color-muted)]">%</span>
                              </div>
                            </td>
                            <td className="py-2 pl-3 pr-4 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  setLateFiniteTiers((prev) => prev.filter((_, idx) => idx !== index))
                                }
                                disabled={saving}
                                aria-label={`Xóa ngưỡng trễ mốc ${index + 1}`}
                                className="inline-grid h-8 w-8 place-items-center rounded-lg text-[var(--color-muted)] hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}

                      {/* Mốc cố định vượt ngưỡng cao nhất (max_overdue_minutes = null) */}
                      <tr className="bg-amber-50/40">
                        <td className="py-2.5 pl-4 pr-3 font-semibold text-[var(--color-ink)]">
                          Vượt ngưỡng cao nhất (mặc định cuối)
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              step="1"
                              min={0}
                              max={100}
                              value={lateCatchAllPercent}
                              onChange={(e) => {
                                setLateCatchAllPercent(e.target.value);
                                if (formError) setFormError('');
                              }}
                              disabled={saving}
                              aria-label="Tỷ lệ phụ thu khi vượt ngưỡng cao nhất"
                              className="min-h-9 w-24 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 font-mono text-xs font-bold text-[var(--color-ink)] tabular-nums outline-none focus:border-[var(--color-primary)]"
                            />
                            <span className="text-[var(--color-muted)]">%</span>
                          </div>
                        </td>
                        <td className="py-2 pl-3 pr-4 text-right text-[10px] font-semibold text-[var(--color-muted)]">
                          Bắt buộc
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {lateCheckoutValidation &&
                  !lateCheckoutValidation.error &&
                  lateCheckoutValidation.normalized.length > 0 && (
                    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-3.5 space-y-2">
                      <p className="text-[11px] font-semibold text-[var(--color-muted)]">
                        Xem trước biểu phụ thu sau khi lưu
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {lateCheckoutValidation.normalized.map((item, idx, arr) => {
                          const rangeText =
                            item.max_overdue_minutes == null
                              ? idx === 0
                                ? 'Quá giờ trả phòng'
                                : `> ${formatDurationMinutes(arr[idx - 1].max_overdue_minutes)}`
                              : idx === 0
                                ? `≤ ${formatDurationMinutes(item.max_overdue_minutes)}`
                                : `${formatDurationMinutes(arr[idx - 1].max_overdue_minutes)} – ${formatDurationMinutes(item.max_overdue_minutes)}`;
                          return (
                            <span
                              key={item.max_overdue_minutes ?? 'catch-all'}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink)] tabular-nums"
                            >
                              <span>{rangeText}:</span>
                              <strong className="text-[var(--color-primary)]">
                                {item.surcharge_percent === 0 ? 'Miễn phí' : `${item.surcharge_percent}%`}
                              </strong>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* Banner lỗi validation / API */}
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <p className="leading-relaxed">{formError}</p>
              </div>
            )}
          </div>

          {/* Sticky Modal Footer */}
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 px-6 py-3.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-9 rounded-xl border border-[var(--color-border-strong)] bg-white px-4 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-surface-soft)] disabled:opacity-50 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-xs font-bold text-white shadow-sm transition hover:bg-[var(--color-primary-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang lưu...</span>
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lưu chính sách</span>
                </>
              )}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );
}

export default PolicyEditModal;
