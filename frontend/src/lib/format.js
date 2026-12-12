/**
 * Định dạng tiền tệ VND từ số nguyên.
 * Tuyệt đối không dùng số thực, toFixed hoặc tự format rải rác.
 * @param {number|null|undefined} amount
 * @returns {string} ví dụ: "1.800.000 ₫" hoặc "Liên hệ"
 */
export function formatVnd(amount) {
  if (amount === null || amount === undefined || isNaN(Number(amount))) {
    return 'Liên hệ';
  }
  return new Intl.NumberFormat('vi-VN').format(Math.round(Number(amount))) + ' ₫';
}

/**
 * Định dạng ngày thuần từ chuỗi "YYYY-MM-DD" hoặc ISO string.
 * Cấm dùng new Date("YYYY-MM-DD") để tránh lệch múi giờ.
 * @param {string|null|undefined} dateStr
 * @returns {string} ví dụ: "10/10/2026"
 */
export function formatDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const dateOnly = dateStr.includes('T')
    ? dateStr.split('T')[0]
    : (dateStr.includes(' ') ? dateStr.split(' ')[0] : dateStr);
  const parts = dateOnly.split('-');
  if (parts.length === 3) {
    const [year, month, day] = parts;
    return `${day.padStart(2, '0')}/${month.padStart(2, '0')}/${year}`;
  }
  return dateStr;
}

/**
 * Định dạng thời điểm ISO sang múi giờ Asia/Ho_Chi_Minh: HH:mm:ss dd/MM/yyyy.
 * @param {string|null|undefined} dateTimeStr
 * @returns {string} ví dụ: "20:42:08 27/10/2026"
 */
export function formatDateTime(dateTimeStr) {
  if (!dateTimeStr) return '';
  try {
    // Backend LocalDateTime fields represent UTC; append Z when the payload has no zone.
    const hasZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateTimeStr);
    const d = new Date(hasZone ? dateTimeStr : `${dateTimeStr}Z`);
    if (isNaN(d.getTime())) return dateTimeStr;
    return new Intl.DateTimeFormat('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour12: false,
    }).format(d);
  } catch {
    return dateTimeStr;
  }
}

/**
 * Tính số đêm giữa 2 ngày (checkInDate -> checkOutDate).
 * @param {string} checkInDate "YYYY-MM-DD"
 * @param {string} checkOutDate "YYYY-MM-DD"
 * @returns {number}
 */
export function nightsBetween(checkInDate, checkOutDate) {
  if (!checkInDate || !checkOutDate) return 0;
  const d1 = new Date(checkInDate + 'T00:00:00');
  const d2 = new Date(checkOutDate + 'T00:00:00');
  const diffTime = d2.getTime() - d1.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

/**
 * Lấy ngày kế tiếp (YYYY-MM-DD) từ một ngày YYYY-MM-DD.
 * Đảm bảo tính toán an toàn không bị lệch múi giờ.
 * @param {string} dateStr "YYYY-MM-DD"
 * @param {number} days số ngày cần cộng (mặc định 1)
 * @returns {string}
 */
export function getNextDate(dateStr, days = 1) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return '';
  const [year, month, day] = parts.map(Number);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return '';
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const VI_DIGITS = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
const VI_SCALES = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ'];

function readThreeDigits(num, hasHigherGroup) {
  const hundreds = Math.floor(num / 100);
  const tens = Math.floor((num % 100) / 10);
  const ones = num % 10;
  const parts = [];

  if (hundreds > 0 || hasHigherGroup) {
    parts.push(`${VI_DIGITS[hundreds]} trăm`);
  }

  if (tens > 1) {
    parts.push(`${VI_DIGITS[tens]} mươi`);
    if (ones === 1) parts.push('mốt');
    else if (ones === 4) parts.push('tư');
    else if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(VI_DIGITS[ones]);
  } else if (tens === 1) {
    parts.push('mười');
    if (ones === 5) parts.push('lăm');
    else if (ones > 0) parts.push(VI_DIGITS[ones]);
  } else if (ones > 0) {
    if (hundreds > 0 || hasHigherGroup) {
      parts.push('linh');
    }
    parts.push(VI_DIGITS[ones]);
  }

  return parts.join(' ');
}

/**
 * Chuyển số tiền nguyên (VND) sang chữ tiếng Việt chuẩn chứng từ kế toán / hóa đơn.
 * @param {number|null|undefined} amount
 * @returns {string} ví dụ: "Hai triệu sáu trăm bốn mươi nghìn đồng chẵn."
 */
export function vndToVietnameseWords(amount) {
  if (amount === null || amount === undefined || isNaN(Number(amount))) return '';
  const rounded = Math.round(Number(amount));
  if (rounded === 0) return 'Không đồng.';

  const isNegative = rounded < 0;
  let remaining = Math.abs(rounded);
  const groups = [];
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const parts = [];
  for (let i = groups.length - 1; i >= 0; i -= 1) {
    const grp = groups[i];
    if (grp === 0) continue;
    const hasHigher = i < groups.length - 1;
    const text = readThreeDigits(grp, hasHigher);
    const scale = VI_SCALES[i] || '';
    parts.push(scale ? `${text} ${scale}` : text);
  }

  const raw = `${isNegative ? 'âm ' : ''}${parts.join(' ')} đồng chẵn.`;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
