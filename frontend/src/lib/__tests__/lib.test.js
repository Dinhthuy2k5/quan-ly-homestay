import test from 'node:test';
import assert from 'node:assert/strict';
import { formatVnd, formatDate, formatDateTime, nightsBetween, getNextDate, vndToVietnameseWords } from '../format.js';
import { getStatusInfo } from '../status.js';
import { getErrorMessage, ERROR_MESSAGES } from '../errors.js';
import { resolveEffectiveProposedRule } from '../pricing.js';
import { buildVietQrUrl, resolveVietQrBank } from '../banks.js';
import { validateEmail, validatePhone, validateHotlinePhone, validateBankAccountNumber, validateBankAccountHolder, normalizeBankAccountHolder } from '../validation.js';

test('formatVnd formats money integers correctly to Vietnamese Dong', () => {
  assert.equal(formatVnd(0), '0 ₫');
  assert.equal(formatVnd(500000), '500.000 ₫');
  assert.equal(formatVnd(1800000), '1.800.000 ₫');
  assert.equal(formatVnd(null), 'Liên hệ');
  assert.equal(formatVnd(undefined), 'Liên hệ');
});

test('formatDate formats YYYY-MM-DD strings without timezone shift', () => {
  assert.equal(formatDate('2026-10-17'), '17/10/2026');
  assert.equal(formatDate('2026-01-05'), '05/01/2026');
  assert.equal(formatDate('2026-10-17T20:58:34Z'), '17/10/2026');
  assert.equal(formatDate(''), '');
  assert.equal(formatDate(null), '');
});

test('formatDateTime formats ISO strings into Vietnam timezone HH:mm:ss DD/MM/YYYY', () => {
  assert.equal(formatDateTime('2026-10-27T13:42:08Z'), '20:42:08 27/10/2026');
  assert.equal(formatDateTime(''), '');
  assert.equal(formatDateTime(null), '');
});

test('nightsBetween calculates days accurately', () => {
  assert.equal(nightsBetween('2026-10-10', '2026-10-12'), 2);
  assert.equal(nightsBetween('2026-10-10', '2026-10-11'), 1);
  assert.equal(nightsBetween('2026-10-10', '2026-10-10'), 0);
});

test('getNextDate returns next day string accurately', () => {
  assert.equal(getNextDate('2026-11-04'), '2026-11-05');
  assert.equal(getNextDate('2026-12-31'), '2027-01-01');
  assert.equal(getNextDate('2024-02-28'), '2024-02-29');
  assert.equal(getNextDate(''), '');
  assert.equal(getNextDate(null), '');
});

test('getStatusInfo maps room status to label and color', () => {
  const active = getStatusInfo('room', 'ACTIVE');
  assert.equal(active.label, 'Đang nhận đặt');
  assert.equal(active.color, 'success');

  const locked = getStatusInfo('room', 'LOCKED');
  assert.equal(locked.label, 'Tạm khóa');
  assert.equal(locked.color, 'warning');
});

test('getErrorMessage returns friendly Vietnamese message from error code', () => {
  const errWithCode = { response: { data: { error: { code: 'ROOM_NOT_AVAILABLE' } } } };
  assert.equal(getErrorMessage(errWithCode), ERROR_MESSAGES.ROOM_NOT_AVAILABLE);

  const errFutureBookings = { response: { data: { error: { code: 'ROOM_HAS_FUTURE_BOOKINGS' } } } };
  assert.equal(getErrorMessage(errFutureBookings), ERROR_MESSAGES.ROOM_HAS_FUTURE_BOOKINGS);

  const errRoomNameExists = { response: { data: { error: { code: 'ROOM_NAME_EXISTS' } } } };
  assert.equal(getErrorMessage(errRoomNameExists), ERROR_MESSAGES.ROOM_NAME_EXISTS);

  const errNotAssigned = { response: { data: { error: { code: 'HOMESTAY_NOT_ASSIGNED' } } } };
  assert.equal(getErrorMessage(errNotAssigned), ERROR_MESSAGES.HOMESTAY_NOT_ASSIGNED);

  const errPricePending = { response: { data: { error: { code: 'PRICE_REQUEST_ALREADY_PENDING' } } } };
  assert.equal(getErrorMessage(errPricePending), ERROR_MESSAGES.PRICE_REQUEST_ALREADY_PENDING);

  const errPriceConflict = { response: { data: { error: { code: 'PRICE_RULE_CONFLICT' } } } };
  assert.equal(getErrorMessage(errPriceConflict), ERROR_MESSAGES.PRICE_RULE_CONFLICT);

  const errPriceConflictDetail = {
    response: {
      data: {
        error: {
          code: 'PRICE_RULE_CONFLICT',
          message: 'Quy tắc giá bị chồng lấn với quy tắc đang áp dụng "Cuối tuần" (#3).',
        },
      },
    },
  };
  assert.equal(
    getErrorMessage(errPriceConflictDetail),
    'Quy tắc giá bị chồng lấn với quy tắc đang áp dụng "Cuối tuần" (#3).'
  );

  const errPriceAlreadyReviewed = {
    response: { data: { error: { code: 'PRICE_REQUEST_ALREADY_REVIEWED' } } },
  };
  assert.equal(getErrorMessage(errPriceAlreadyReviewed), ERROR_MESSAGES.PRICE_REQUEST_ALREADY_REVIEWED);

  const errRejectionReasonRequired = {
    response: { data: { error: { code: 'REJECTION_REASON_REQUIRED' } } },
  };
  assert.equal(getErrorMessage(errRejectionReasonRequired), ERROR_MESSAGES.REJECTION_REASON_REQUIRED);

  const errPolicyNotFound = {
    response: { data: { error: { code: 'POLICY_NOT_FOUND' } } },
  };
  assert.equal(getErrorMessage(errPolicyNotFound), ERROR_MESSAGES.POLICY_NOT_FOUND);

  const errInvalidPolicyValueDetail = {
    response: {
      data: {
        error: {
          code: 'INVALID_POLICY_VALUE',
          message: 'Số đêm tối thiểu (10) không được lớn hơn số đêm tối đa hiện tại (5)',
        },
      },
    },
  };
  assert.equal(
    getErrorMessage(errInvalidPolicyValueDetail),
    'Số đêm tối thiểu (10) không được lớn hơn số đêm tối đa hiện tại (5)'
  );

  const errHomestayNameExists = { response: { data: { error: { code: 'HOMESTAY_NAME_EXISTS' } } } };
  assert.equal(getErrorMessage(errHomestayNameExists), ERROR_MESSAGES.HOMESTAY_NAME_EXISTS);

  const errHomestayActiveBookings = {
    response: { data: { error: { code: 'HOMESTAY_HAS_ACTIVE_BOOKINGS', message: 'Homestay hiện còn 2 đơn đặt phòng đang hoạt động.' } } },
  };
  assert.equal(getErrorMessage(errHomestayActiveBookings), 'Homestay hiện còn 2 đơn đặt phòng đang hoạt động.');

  const errUserNotManager = { response: { data: { error: { code: 'USER_NOT_MANAGER' } } } };
  assert.equal(getErrorMessage(errUserNotManager), ERROR_MESSAGES.USER_NOT_MANAGER);

  const errAlreadyAssigned = {
    response: { data: { error: { code: 'HOMESTAY_ALREADY_ASSIGNED', message: 'Quản lý này đang phụ trách cơ sở khác (Mai Chau Homestay).' } } },
  };
  assert.equal(getErrorMessage(errAlreadyAssigned), 'Quản lý này đang phụ trách cơ sở khác (Mai Chau Homestay).');

  const errNotFound = { response: { status: 404 } };
  assert.equal(getErrorMessage(errNotFound), 'Không tìm thấy dữ liệu yêu cầu.');
});

test('validateEmail validates format using regular expression', () => {
  assert.equal(validateEmail('test@example.com'), null);
  assert.equal(validateEmail('khach.hang+1@hust.edu.vn'), null);
  assert.match(validateEmail(''), /không được để trống/);
  assert.match(validateEmail('invalid-email'), /không đúng định dạng/);
  assert.match(validateEmail('user@domain'), /không đúng định dạng/);
  assert.match(validateEmail('@domain.com'), /không đúng định dạng/);
});

test('validatePhone validates Vietnamese phone numbers using regular expression', () => {
  assert.equal(validatePhone('0901234567'), null);
  assert.equal(validatePhone('0387654321'), null);
  assert.match(validatePhone(''), /không được để trống/);
  assert.match(validatePhone('+84901234567'), /không hợp lệ/);
  assert.match(validatePhone('12345'), /không hợp lệ/);
  assert.match(validatePhone('09012345abc'), /không hợp lệ/);
  assert.match(validatePhone('01234'), /không hợp lệ/);
  assert.match(validatePhone('090123456789'), /không hợp lệ/);
});

test('validateHotlinePhone accepts 10-digit mobile, 11-digit landline, and +84 formats', () => {
  assert.equal(validateHotlinePhone('02123881234'), null);
  assert.equal(validateHotlinePhone('0912345678'), null);
  assert.equal(validateHotlinePhone('+842183881234'), null);
  assert.match(validateHotlinePhone(''), /không được để trống/);
  assert.match(validateHotlinePhone('12345'), /không đúng định dạng/);
  assert.match(validateHotlinePhone('0212-388-1234'), /không đúng định dạng/);
});

test('validateBankAccountNumber validates bank account number using regular expression', () => {
  assert.equal(validateBankAccountNumber('0987654321'), null);
  assert.equal(validateBankAccountNumber('123456'), null);
  assert.equal(validateBankAccountNumber('19036789012345'), null);
  assert.equal(validateBankAccountNumber('12345678901234567890'), null);
  assert.match(validateBankAccountNumber(''), /không được để trống/);
  assert.match(validateBankAccountNumber('12345'), /không hợp lệ/);
  assert.match(validateBankAccountNumber('123456789012345678901'), /không hợp lệ/);
  assert.match(validateBankAccountNumber('0987abc123'), /không hợp lệ/);
  assert.match(validateBankAccountNumber('0987 654 321'), /không hợp lệ/);
  assert.match(validateBankAccountNumber('0987-654-321'), /không hợp lệ/);
});

test('validateBankAccountHolder validates bank account holder name using regular expression', () => {
  assert.equal(validateBankAccountHolder('NGUYEN VAN A'), null);
  assert.equal(validateBankAccountHolder('Nguyễn Văn Đạt'), null);
  assert.equal(validateBankAccountHolder('LE C'), null);
  assert.match(validateBankAccountHolder(''), /không được để trống/);
  assert.match(validateBankAccountHolder('A'), /không hợp lệ/);
  assert.match(validateBankAccountHolder('NGUYEN123'), /không hợp lệ/);
  assert.match(validateBankAccountHolder('NGUYEN @ VAN A'), /không hợp lệ/);
  assert.match(validateBankAccountHolder('123456'), /không hợp lệ/);
});

test('normalizeBankAccountHolder removes accents and converts to uppercase', () => {
  assert.equal(normalizeBankAccountHolder('nguyễn văn đạt'), 'NGUYEN VAN DAT');
  assert.equal(normalizeBankAccountHolder('Nguyễn Văn A'), 'NGUYEN VAN A');
  assert.equal(normalizeBankAccountHolder('tran thi b'), 'TRAN THI B');
  assert.equal(normalizeBankAccountHolder(''), '');
});

test('resolveEffectiveProposedRule merges partial UPDATE JSON with currentRule while keeping full UPDATE intact', () => {
  const currentRule = {
    id: 13,
    roomId: null,
    ruleType: 'ADJUSTMENT',
    name: 'Cuối tuần',
    adjustType: 'PERCENT',
    adjustValue: 20,
    weekdays: ['FRI', 'SAT'],
    startDate: null,
    endDate: null,
    priority: 10,
  };

  // Partial UPDATE (như dữ liệu seed chỉ lưu { adjustValue: 25, priority: 10 })
  const merged = resolveEffectiveProposedRule({
    requestType: 'UPDATE',
    currentRule,
    proposedRule: { adjustValue: 25, priority: 10 },
  });
  assert.equal(merged.name, 'Cuối tuần');
  assert.equal(merged.ruleType, 'ADJUSTMENT');
  assert.equal(merged.adjustType, 'PERCENT');
  assert.equal(merged.adjustValue, 25);
  assert.deepEqual(merged.weekdays, ['FRI', 'SAT']);

  // Full UPDATE (chủ động xóa weekdays về cả tuần)
  const fullUpdate = resolveEffectiveProposedRule({
    requestType: 'UPDATE',
    currentRule,
    proposedRule: {
      ruleType: 'ADJUSTMENT',
      name: 'Cuối tuần mở rộng',
      adjustType: 'PERCENT',
      adjustValue: 25,
      priority: 10,
    },
  });
  assert.equal(fullUpdate.name, 'Cuối tuần mở rộng');
  assert.equal(fullUpdate.weekdays, undefined);
});

test('resolveVietQrBank and buildVietQrUrl generate valid NAPAS VietQR links', () => {
  const vcb = resolveVietQrBank('Vietcombank');
  assert.equal(vcb?.bin, '970436');

  const mb = resolveVietQrBank('MB Bank');
  assert.equal(mb?.bin, '970422');

  const url = buildVietQrUrl({
    bankName: 'Vietcombank',
    accountNumber: '0123 456 789',
    accountHolder: 'NGUYEN VAN A',
    amount: 450000,
    addInfo: 'HS-261211-ABC123 DAT COC',
  });
  assert.ok(url.startsWith('https://img.vietqr.io/image/970436-0123456789-compact2.png?'));
  assert.match(url, /amount=450000/);
  assert.match(url, /addInfo=HS-261211-ABC123\+DAT\+COC/);
  assert.match(url, /accountName=NGUYEN\+VAN\+A/);

  assert.equal(buildVietQrUrl({ bankName: 'Unknown Bank', accountNumber: '123456' }), null);
});

test('vndToVietnameseWords converts VND integers into formal Vietnamese invoice words', () => {
  assert.equal(vndToVietnameseWords(0), 'Không đồng.');
  assert.equal(vndToVietnameseWords(15000), 'Mười lăm nghìn đồng chẵn.');
  assert.equal(vndToVietnameseWords(105000), 'Một trăm linh năm nghìn đồng chẵn.');
  assert.equal(vndToVietnameseWords(2640000), 'Hai triệu sáu trăm bốn mươi nghìn đồng chẵn.');
  assert.equal(vndToVietnameseWords(1021000), 'Một triệu không trăm hai mươi mốt nghìn đồng chẵn.');
});
