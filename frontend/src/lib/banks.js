let memoryBanksCache = null;

export const FALLBACK_BANKS = [
  { code: 'VCB', bin: '970436', shortName: 'Vietcombank', name: 'Ngân hàng TMCP Ngoại Thương Việt Nam' },
  { code: 'CTG', bin: '970415', shortName: 'VietinBank', name: 'Ngân hàng TMCP Công thương Việt Nam' },
  { code: 'BIDV', bin: '970418', shortName: 'BIDV', name: 'Ngân hàng TMCP Đầu tư và Phát triển Việt Nam' },
  { code: 'VBA', bin: '970405', shortName: 'Agribank', name: 'Ngân hàng Nông nghiệp và Phát triển Nông thôn Việt Nam' },
  { code: 'MB', bin: '970422', shortName: 'MB Bank', name: 'Ngân hàng TMCP Quân đội' },
  { code: 'TCB', bin: '970407', shortName: 'Techcombank', name: 'Ngân hàng TMCP Kỹ thương Việt Nam' },
  { code: 'ACB', bin: '970416', shortName: 'ACB', name: 'Ngân hàng TMCP Á Châu' },
  { code: 'VPB', bin: '970432', shortName: 'VPBank', name: 'Ngân hàng TMCP Việt Nam Thịnh Vượng' },
  { code: 'TPB', bin: '970423', shortName: 'TPBank', name: 'Ngân hàng TMCP Tiên Phong' },
  { code: 'STB', bin: '970403', shortName: 'Sacombank', name: 'Ngân hàng TMCP Sài Gòn Thương Tín' },
  { code: 'VIB', bin: '970441', shortName: 'VIB', name: 'Ngân hàng TMCP Quốc tế Việt Nam' },
  { code: 'HDB', bin: '970437', shortName: 'HDBank', name: 'Ngân hàng TMCP Phát triển TP.HCM' },
  { code: 'SHB', bin: '970443', shortName: 'SHB', name: 'Ngân hàng TMCP Sài Gòn - Hà Nội' },
  { code: 'SSB', bin: '970440', shortName: 'SeABank', name: 'Ngân hàng TMCP Đông Nam Á' },
  { code: 'MSB', bin: '970426', shortName: 'MSB', name: 'Ngân hàng TMCP Hàng Hải Việt Nam' },
  { code: 'OCB', bin: '970448', shortName: 'OCB', name: 'Ngân hàng TMCP Phương Đông' },
  { code: 'LPB', bin: '970449', shortName: 'LPBank', name: 'Ngân hàng TMCP Lộc Phát Việt Nam' },
  { code: 'EIB', bin: '970431', shortName: 'Eximbank', name: 'Ngân hàng TMCP Xuất Nhập Khẩu Việt Nam' },
  { code: 'BAB', bin: '970409', shortName: 'Bac A Bank', name: 'Ngân hàng TMCP Bắc Á' },
  { code: 'NAB', bin: '970428', shortName: 'Nam A Bank', name: 'Ngân hàng TMCP Nam Á' },
  { code: 'PVB', bin: '970412', shortName: 'PVcomBank', name: 'Ngân hàng TMCP Đại Chúng Việt Nam' },
  { code: 'BVB', bin: '970438', shortName: 'BaoViet Bank', name: 'Ngân hàng TMCP Bảo Việt' },
  { code: 'VAB', bin: '970427', shortName: 'VietABank', name: 'Ngân hàng TMCP Việt Á' },
  { code: 'KLB', bin: '970452', shortName: 'Kienlongbank', name: 'Ngân hàng TMCP Kiên Long' },
  { code: 'SGB', bin: '970400', shortName: 'Saigonbank', name: 'Ngân hàng TMCP Sài Gòn Công Thương' },
  { code: 'PGB', bin: '970430', shortName: 'PGBank', name: 'Ngân hàng TMCP Thịnh vượng và Phát triển' },
  { code: 'SHBVN', bin: '970424', shortName: 'Shinhan Bank', name: 'Ngân hàng TNHH MTV Shinhan Việt Nam' },
  { code: 'WRB', bin: '970457', shortName: 'Woori Bank', name: 'Ngân hàng TNHH MTV Woori Việt Nam' },
];

function normalizeBankText(str) {
  if (!str) return '';
  return String(str)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Tìm ngân hàng tương ứng trong danh mục VietQR/NAPAS dựa trên tên, tên viết tắt, mã hoặc BIN.
 */
export function resolveVietQrBank(bankName, banks = FALLBACK_BANKS) {
  const normalizedQuery = normalizeBankText(bankName);
  if (!normalizedQuery) return null;

  const pool = [...(Array.isArray(banks) ? banks : []), ...FALLBACK_BANKS];

  // Ưu tiên khớp chính xác mã, BIN hoặc tên viết tắt
  for (const bank of pool) {
    if (
      normalizeBankText(bank.bin) === normalizedQuery ||
      normalizeBankText(bank.code) === normalizedQuery ||
      normalizeBankText(bank.shortName) === normalizedQuery ||
      normalizeBankText(bank.name) === normalizedQuery
    ) {
      return bank;
    }
  }

  // Fallback khớp chứa chuỗi (ví dụ "MBBank" vs "MB Bank", "Ngân hàng Vietcombank")
  for (const bank of pool) {
    const shortNorm = normalizeBankText(bank.shortName);
    const codeNorm = normalizeBankText(bank.code);
    const nameNorm = normalizeBankText(bank.name);
    if (
      (shortNorm && (normalizedQuery.includes(shortNorm) || shortNorm.includes(normalizedQuery))) ||
      (codeNorm && codeNorm.length >= 2 && normalizedQuery === codeNorm) ||
      (nameNorm && (normalizedQuery.includes(nameNorm) || nameNorm.includes(normalizedQuery)))
    ) {
      return bank;
    }
  }

  return null;
}

/**
 * Sinh URL ảnh mã QR VietQR chuẩn NAPAS (compact2) điền sẵn STK, số tiền và nội dung chuyển khoản.
 */
export function buildVietQrUrl({
  bankName,
  accountNumber,
  accountHolder = '',
  amount = 0,
  addInfo = '',
  banks = FALLBACK_BANKS,
  template = 'compact2',
}) {
  const cleanAccount = String(accountNumber || '').replace(/\s+/g, '');
  if (!cleanAccount) return null;

  const matchedBank = resolveVietQrBank(bankName, banks);
  const bankId = matchedBank?.bin || matchedBank?.code;
  if (!bankId) return null;

  const params = new URLSearchParams();
  const numericAmount = Math.round(Number(amount || 0));
  if (numericAmount > 0) {
    params.set('amount', String(numericAmount));
  }
  if (addInfo && String(addInfo).trim()) {
    params.set('addInfo', String(addInfo).trim());
  }
  if (accountHolder && String(accountHolder).trim()) {
    params.set('accountName', String(accountHolder).trim());
  }

  const query = params.toString();
  return `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(cleanAccount)}-${template}.png${query ? `?${query}` : ''}`;
}

/**
 * Tải danh mục các ngân hàng Việt Nam từ API VietQR (chuẩn NAPAS liên ngân hàng).
 * Tự động cache vào sessionStorage và fallback về danh sách chuẩn khi mất kết nối.
 */
export async function fetchSupportedBanks() {
  if (memoryBanksCache && memoryBanksCache.length > 0) {
    return memoryBanksCache;
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const cached = window.sessionStorage.getItem('homestay_supported_banks');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          memoryBanksCache = parsed;
          return parsed;
        }
      }
    } catch {
      // ignore parse error
    }
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);
    const res = await fetch('https://api.vietqr.io/v2/banks', {
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const json = await res.json();
      if (Array.isArray(json.data) && json.data.length > 0) {
        const banks = json.data.map((item) => ({
          code: item.code || '',
          shortName: item.shortName || item.code || '',
          name: item.name || '',
          bin: item.bin || '',
          logo: item.logo || '',
        }));
        memoryBanksCache = banks;
        if (typeof window !== 'undefined' && window.sessionStorage) {
          try {
            window.sessionStorage.setItem('homestay_supported_banks', JSON.stringify(banks));
          } catch {
            // ignore storage error
          }
        }
        return banks;
      }
    }
  } catch (err) {
    console.warn('Không thể tải danh sách ngân hàng từ VietQR, sử dụng danh sách dự phòng:', err.message);
  }

  memoryBanksCache = FALLBACK_BANKS;
  return FALLBACK_BANKS;
}
