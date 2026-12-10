import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DoorOpen,
  Edit3,
  FileText,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  User,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { bookManagerServiceApi, cancelManagerBookingApi, cancelManagerServiceApi, checkInManagerBookingApi, confirmManagerRefundApi, fetchManagerBookingDetailApi, fetchManagerDepositProofApi, getManagerBookingBalanceApi, getManagerHomestayPoliciesApi, getManagerServicesApi, recordManagerDirectDepositApi, reviewManagerDepositApi } from '../api';
import OptionalNotePicker from '../../../components/ui/OptionalNotePicker';
import ExtendStayModal from '../components/ExtendStayModal';
import StatusBadge from '../../../components/ui/StatusBadge';
import BankSelect from '../../../components/ui/BankSelect';
import { fileUrl } from '../../../lib/api/client';
import { formatDate, formatDateTime, formatVnd, nightsBetween } from '../../../lib/format';
import { getErrorMessage } from '../../../lib/errors';
import { validateBankAccountNumber, validateBankAccountHolder, normalizeBankAccountHolder } from '../../../lib/validation';
import { CHECK_IN_TIME, CHECK_OUT_DEADLINE } from '../../../lib/constants';

const CUSTOMER_CANCELLATION_REASONS = [
  'Khách thay đổi kế hoạch chuyến đi',
  'Khách không còn nhu cầu lưu trú',
  'Khách đề nghị đổi lịch nhưng không thể sắp xếp',
];
const HOMESTAY_CANCELLATION_REASONS = [
  'Phòng gặp sự cố, không bảo đảm điều kiện lưu trú',
  'Homestay không thể phục vụ trong thời gian đã đặt',
  'Sự cố bất khả kháng tại khu vực lưu trú',
];

const FINAL_PAYMENT_TIMING_LABELS = {
  AT_CHECK_OUT: 'Thanh toán khi trả phòng',
  AT_CHECK_IN: 'Thanh toán khi nhận phòng',
  BEFORE_CHECK_IN: 'Thanh toán trước khi nhận phòng',
};

function formatFinalPaymentTiming(value) {
  if (!value) return 'Thanh toán khi trả phòng';
  const key = String(value).trim().toUpperCase();
  return FINAL_PAYMENT_TIMING_LABELS[key] || value;
}

function formatRefundRuleLine(rule, index, sortedRules) {
  if (rule?.description) return rule.description;
  const days = Number(rule?.daysBeforeCheckIn ?? rule?.days_before_checkin ?? 0);
  const percent = Number(rule?.refundPercent ?? rule?.refund_percent ?? 0);
  const refundText =
    percent > 0 ? `Hoàn lại ${percent}% tiền đặt cọc` : 'Không hoàn lại tiền đặt cọc (0%)';

  if (index === 0 && days > 0) {
    return `Hủy trước ngày nhận phòng từ ${days} ngày trở lên: ${refundText}`;
  }

  const prevDays = index > 0
    ? Number(sortedRules[index - 1]?.daysBeforeCheckIn ?? sortedRules[index - 1]?.days_before_checkin ?? 0)
    : 0;

  if (days > 0 && prevDays > days + 1) {
    return `Hủy trước ngày nhận phòng từ ${days} đến ${prevDays - 1} ngày: ${refundText}`;
  }
  if (days > 0) {
    return `Hủy trước ngày nhận phòng ${days} ngày: ${refundText}`;
  }
  if (prevDays > 0) {
    return `Hủy trong vòng ${prevDays} ngày trước ngày nhận phòng: ${refundText}`;
  }
  return `Hủy sát ngày nhận phòng: ${refundText}`;
}

function formatOverdueDuration(totalMinutes) {
  const mins = Number(totalMinutes);
  if (!Number.isFinite(mins) || mins <= 0) return '0 phút';
  if (mins >= 60 && mins % 60 === 0) return `${mins / 60} giờ`;
  if (mins > 60) return `${Math.floor(mins / 60)} giờ ${mins % 60} phút`;
  return `${mins} phút`;
}

function formatLateCheckoutRuleLine(rule, index, sortedRules) {
  if (rule?.description) return rule.description;
  const maxMin = rule?.maxOverdueMinutes ?? rule?.max_overdue_minutes ?? null;
  const percent = Number(rule?.surchargePercent ?? rule?.surcharge_percent ?? 0);
  const feeText = percent <= 0
    ? 'Miễn phụ thu (0%)'
    : `Phụ thu ${percent}% giá đêm cuối`;

  const prevMax = index > 0
    ? (sortedRules[index - 1]?.maxOverdueMinutes ?? sortedRules[index - 1]?.max_overdue_minutes ?? null)
    : null;

  if (maxMin === null || maxMin === undefined) {
    return prevMax != null
      ? `Trễ trên ${formatOverdueDuration(prevMax)}: ${feeText}`
      : `Trả phòng muộn: ${feeText}`;
  }
  if (prevMax == null) {
    return `Trễ tối đa ${formatOverdueDuration(maxMin)}: ${feeText}`;
  }
  return `Trễ trên ${formatOverdueDuration(prevMax)} đến ${formatOverdueDuration(maxMin)}: ${feeText}`;
}

export default function ManagerBookingDetailPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [booking, setBooking] = useState(null);
  const [balance, setBalance] = useState(null);
  const [homestayPolicies, setHomestayPolicies] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [adjustSuccessToast, setAdjustSuccessToast] = useState(() => location.state?.adjustSuccessToast || '');

  useEffect(() => {
    if (location.state?.adjustSuccessToast) {
      setAdjustSuccessToast(location.state.adjustSuccessToast);
      window.history.replaceState({}, document.title);
    }
  }, [location.state?.adjustSuccessToast]);
  const [reviewingDeposit, setReviewingDeposit] = useState(null);
  const [depositProofUrl, setDepositProofUrl] = useState('');
  const [depositReviewReason, setDepositReviewReason] = useState('');
  const [depositReviewError, setDepositReviewError] = useState('');
  const [depositReviewSubmitting, setDepositReviewSubmitting] = useState(false);
  const [confirmingRefund, setConfirmingRefund] = useState(null);
  const [refundReferenceCode, setRefundReferenceCode] = useState('');
  const [refundNote, setRefundNote] = useState('');
  const [refundFallbackMethod, setRefundFallbackMethod] = useState('BANK_TRANSFER');
  const [refundConfirmError, setRefundConfirmError] = useState('');
  const [refundConfirmSubmitting, setRefundConfirmSubmitting] = useState(false);
  const [isDirectDepositOpen, setIsDirectDepositOpen] = useState(false);
  const [directDepositAmount, setDirectDepositAmount] = useState('');
  const [directDepositMethod, setDirectDepositMethod] = useState('CASH');
  const [directDepositRefCode, setDirectDepositRefCode] = useState('');
  const [directDepositNote, setDirectDepositNote] = useState('');
  const [directDepositError, setDirectDepositError] = useState('');
  const [directDepositSubmitting, setDirectDepositSubmitting] = useState(false);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [selectedCancelReason, setSelectedCancelReason] = useState('');
  const [otherCancelReason, setOtherCancelReason] = useState('');
  const [cancelRequestedByCustomer, setCancelRequestedByCustomer] = useState(false);
  const [cancelBankName, setCancelBankName] = useState('');
  const [cancelBankAccountNumber, setCancelBankAccountNumber] = useState('');
  const [cancelBankAccountHolder, setCancelBankAccountHolder] = useState('');
  const [copiedPaymentId, setCopiedPaymentId] = useState(null);
  const [cancelError, setCancelError] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  const [bookServiceModalOpen, setBookServiceModalOpen] = useState(false);
  const [activeServices, setActiveServices] = useState([]);
  const [loadingActiveServices, setLoadingActiveServices] = useState(false);
  const [selectedServiceRoomId, setSelectedServiceRoomId] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [serviceQuantity, setServiceQuantity] = useState(1);
  const [serviceDate, setServiceDate] = useState('');
  const [serviceNote, setServiceNote] = useState('');
  const [bookServiceSubmitting, setBookServiceSubmitting] = useState(false);
  const [bookServiceError, setBookServiceError] = useState('');

  const [cancelServiceId, setCancelServiceId] = useState(null); // bookingServiceId đang chờ xác nhận hủy
  const [cancelServiceSubmitting, setCancelServiceSubmitting] = useState(false);
  const [cancelServiceError, setCancelServiceError] = useState('');

  const [checkInModalOpen, setCheckInModalOpen] = useState(false);
  const [actualGuestCount, setActualGuestCount] = useState(1);
  const [checkInNote, setCheckInNote] = useState('');
  const [checkInSubmitting, setCheckInSubmitting] = useState(false);
  const [checkInError, setCheckInError] = useState('');
  const [extendModalOpen, setExtendModalOpen] = useState(() => Boolean(location.state?.openExtendStay));

  useEffect(() => {
    if (booking && booking.status === 'CONFIRMED' && location.state?.openCheckIn) {
      const now = new Date();
      const currentDateTimeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const checkInStartStr = booking.checkInDate ? `${booking.checkInDate}T${CHECK_IN_TIME}` : null;

      const tooEarly = Boolean(checkInStartStr && currentDateTimeStr < checkInStartStr);
      const expired = Boolean(booking.checkOutDate && today >= booking.checkOutDate);
      if (!tooEarly && !expired) {
        setCheckInError('');
        setCheckInNote('');
        setActualGuestCount(booking.guestCount || 1);
        setCheckInModalOpen(true);
      }
      window.history.replaceState({}, document.title);
    }
  }, [booking, location.state]);

  useEffect(() => {
    if (booking && booking.status === 'CHECKED_IN' && location.state?.openCheckOut) {
      window.history.replaceState({}, document.title);
      navigate(`/manager/bookings/${booking.id}/check-out`, { replace: true, state: { booking } });
    }
  }, [booking, location.state, navigate]);

  useEffect(() => {
    if (booking && booking.status === 'CHECKED_IN' && location.state?.openExtendStay) {
      window.history.replaceState({}, document.title);
    }
  }, [booking, location.state]);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchManagerBookingDetailApi(bookingId),
      getManagerBookingBalanceApi(bookingId).catch(() => null),
      getManagerHomestayPoliciesApi().catch(() => null),
    ])
      .then(([bookingData, balanceData, policiesData]) => {
        if (!active) return;
        setBooking(bookingData);
        setBalance(balanceData);
        setHomestayPolicies(policiesData);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        const code = err.response?.data?.error?.code;
        if (code === 'HOMESTAY_SCOPE_VIOLATION') {
          setError('Đơn đặt phòng này không thuộc cơ sở homestay được giao quản lý của bạn.');
        } else if (code === 'BOOKING_NOT_FOUND') {
          setError('Không tìm thấy đơn đặt phòng yêu cầu (hoặc đơn đã bị xóa).');
        } else if (code === 'HOMESTAY_NOT_ASSIGNED') {
          setError('Tài khoản quản lý chưa được phân công cơ sở nào.');
        } else {
          setError(getErrorMessage(err) || 'Không thể tải thông tin chi tiết đơn đặt phòng.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookingId, reloadKey]);

  useEffect(() => {
    if (!reviewingDeposit?.proofAvailable) {
      return undefined;
    }

    let active = true;
    let objectUrl = '';
    fetchManagerDepositProofApi(bookingId, reviewingDeposit.id)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setDepositProofUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setDepositReviewError('Không tải được chứng từ. Hãy thử tải lại chi tiết booking.');
      });

    return () => {
      active = false;
      setDepositProofUrl('');
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [bookingId, reviewingDeposit?.id, reviewingDeposit?.proofAvailable]);

  const nights = booking?.checkInDate && booking?.checkOutDate
    ? nightsBetween(booking.checkInDate, booking.checkOutDate)
    : 0;

  let parsedPolicy = null;
  if (booking?.policySnapshot) {
    try {
      parsedPolicy = typeof booking.policySnapshot === 'string'
        ? JSON.parse(booking.policySnapshot)
        : booking.policySnapshot;
    } catch {
      parsedPolicy = null;
    }
  }

  // Hợp nhất chính sách: ưu tiên snapshot lưu trên đơn, bổ sung các mục đầy đủ từ chính sách cơ sở
  const effectivePolicy = (() => {
    const stay = homestayPolicies?.stayPolicy;
    const payment = homestayPolicies?.paymentPolicy;
    const bookingPol = homestayPolicies?.bookingPolicy;
    const cancellation = homestayPolicies?.cancellationPolicy;

    const rawRefundRules = Array.isArray(parsedPolicy?.refundRules) && parsedPolicy.refundRules.length > 0
      ? parsedPolicy.refundRules
      : Array.isArray(cancellation?.refundRules)
      ? cancellation.refundRules
      : [];

    const sortedRefundRules = [...rawRefundRules].sort(
      (a, b) =>
        Number(b?.daysBeforeCheckIn ?? b?.days_before_checkin ?? 0) -
        Number(a?.daysBeforeCheckIn ?? a?.days_before_checkin ?? 0)
    );

    const rawLateCheckoutRules =
      Array.isArray(parsedPolicy?.lateCheckoutRules) && parsedPolicy.lateCheckoutRules.length > 0
        ? parsedPolicy.lateCheckoutRules
        : Array.isArray(stay?.lateCheckoutRules)
        ? stay.lateCheckoutRules
        : [];

    const sortedLateCheckoutRules = [...rawLateCheckoutRules].sort((a, b) => {
      const aMax = a?.maxOverdueMinutes ?? a?.max_overdue_minutes;
      const bMax = b?.maxOverdueMinutes ?? b?.max_overdue_minutes;
      if (aMax == null && bMax == null) return 0;
      if (aMax == null) return 1;
      if (bMax == null) return -1;
      return Number(aMax) - Number(bMax);
    });

    return {
      checkInTime: parsedPolicy?.checkInTime || stay?.checkInTime || CHECK_IN_TIME,
      checkOutDeadline: parsedPolicy?.checkOutDeadline || stay?.checkOutDeadline || CHECK_OUT_DEADLINE,
      depositPercent: parsedPolicy?.depositPercent ?? payment?.depositPercent ?? 30,
      holdHours: parsedPolicy?.holdHours ?? payment?.holdHours ?? 24,
      finalPaymentTiming: formatFinalPaymentTiming(
        parsedPolicy?.finalPaymentTiming || payment?.finalPaymentTiming
      ),
      minNights: parsedPolicy?.minNights ?? bookingPol?.minNights ?? 1,
      maxNights: parsedPolicy?.maxNights ?? bookingPol?.maxNights ?? 30,
      maxAdvanceDays: parsedPolicy?.maxAdvanceDays ?? bookingPol?.maxAdvanceDays ?? 365,
      adjustMinDaysBefore: parsedPolicy?.adjustMinDaysBefore ?? bookingPol?.adjustMinDaysBefore ?? 3,
      refundRules: sortedRefundRules,
      lateCheckoutRules: sortedLateCheckoutRules,
      houseRules: Array.isArray(stay?.houseRules) ? stay.houseRules.filter(Boolean) : [],
    };
  })();

  const handleCopy = (text, key) => {
    if (!navigator?.clipboard || !text) return;
    navigator.clipboard.writeText(String(text)).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 2000);
    });
  };

  const handleDepositReview = async (decision) => {
    if (!reviewingDeposit) return;
    if (decision === 'REJECT' && !depositReviewReason.trim()) {
      setDepositReviewError('Nhập lý do từ chối chứng từ.');
      return;
    }
    setDepositReviewSubmitting(true);
    setDepositReviewError('');
    try {
      const result = await reviewManagerDepositApi(bookingId, {
        paymentId: reviewingDeposit.id,
        decision,
        reason: decision === 'REJECT' ? depositReviewReason : null,
      });
      setReviewingDeposit(null);
      setDepositReviewReason('');
      setAdjustSuccessToast(decision === 'APPROVE'
        ? result.bookingStatus === 'CONFIRMED'
          ? 'Đã xác nhận khoản cọc và booking.'
          : 'Đã xác nhận khoản cọc. Booking cần khách nộp thêm phần cọc còn thiếu.'
        : result.bookingStatus === 'EXPIRED'
          ? 'Đã từ chối chứng từ; thời hạn giữ chỗ đã hết và booking được giải phóng.'
          : 'Đã từ chối chứng từ. Booking đã được chuyển về chờ khách gửi lại.');
      setReloadKey((key) => key + 1);
    } catch (err) {
      setDepositReviewError(getErrorMessage(err) || 'Không thể xử lý khoản đặt cọc.');
    } finally {
      setDepositReviewSubmitting(false);
    }
  };

  // Ánh xạ mã phương thức thanh toán từ backend sang nhãn tiếng Việt
  const formatPaymentMethodLabel = (method) => {
    if (method === 'VNPAY') return 'VNPay';
    if (method === 'BANK_TRANSFER') return 'Chuyển khoản';
    if (method === 'CASH') return 'Tiền mặt';
    return method || 'Khác';
  };

  const isOnlinePaymentMethod = (method) => method === 'VNPAY';

  // Kiểm tra đơn có khoản đặt cọc gốc trực tuyến qua VNPay (có providerTransId) để kích hoạt luồng hoàn tự động
  const onlineDepositPayment = (booking?.payments || []).find(
    (p) => p.paymentType === 'DEPOSIT' && p.status === 'CONFIRMED' && isOnlinePaymentMethod(p.paymentMethod) && p.providerTransId,
  );
  const onlineDepositMethod = onlineDepositPayment?.paymentMethod || null;
  const paidOnline = Boolean(onlineDepositMethod);
  // Đơn PENDING_DEPOSIT đang có khoản đặt cọc PENDING (VD: phiên VNPay chưa kết thúc) -> chặn hủy
  const hasPendingDeposit =
    booking?.status === 'PENDING_DEPOSIT' &&
    (booking?.payments || []).some((p) => p.paymentType === 'DEPOSIT' && p.status === 'PENDING');

  const handleConfirmRefund = async (event) => {
    event.preventDefault();
    if (!confirmingRefund) return;
    setRefundConfirmSubmitting(true);
    setRefundConfirmError('');
    const isOnlineDepositRefund = isOnlinePaymentMethod(confirmingRefund.paymentMethod) || paidOnline;
    try {
      const result = await confirmManagerRefundApi(confirmingRefund.id, {
        referenceCode: refundReferenceCode,
        note: refundNote,
        manualFallback: isOnlineDepositRefund,
        fallbackMethod: isOnlineDepositRefund ? refundFallbackMethod : null,
      });
      setConfirmingRefund(null);
      setRefundReferenceCode('');
      setRefundNote('');
      setRefundFallbackMethod('BANK_TRANSFER');
      setAdjustSuccessToast(
        `Đã xác nhận hoàn ${formatVnd(confirmingRefund.amount)} (${formatPaymentMethodLabel(result?.method || refundFallbackMethod)}) cho khách.`,
      );
      setReloadKey((key) => key + 1);
    } catch (err) {
      setRefundConfirmError(getErrorMessage(err) || 'Không thể xác nhận khoản hoàn tiền.');
    } finally {
      setRefundConfirmSubmitting(false);
    }
  };

  const confirmedDepositAmount = (booking?.payments || []).reduce((sum, payment) =>
    payment.paymentType === 'DEPOSIT' && payment.status === 'CONFIRMED' ? sum + Number(payment.amount || 0) : sum, 0);
  const remainingDepositAmount = Math.max(0, Number(booking?.depositAmount || 0) - confirmedDepositAmount);
  const hasConfirmedDeposit = confirmedDepositAmount > 0 || Number(booking?.paidAmount || 0) > 0 || booking?.status === 'CONFIRMED';
  const totalServicesPrice = (booking?.services || [])
    .filter((s) => s.status !== 'CANCELLED')
    .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);
  const totalRoomsCapacity = (booking?.rooms || []).reduce((sum, r) => sum + Number(r.maxGuests || 0), 0);

  const getTodayStr = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const todayStr = getTodayStr();

  const now = new Date();
  const currentDateTimeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const checkInStartStr = booking?.checkInDate ? `${booking.checkInDate}T${CHECK_IN_TIME}` : null;
  const stayEndStr = booking?.checkOutDate
    ? `${booking.checkOutDate}T${effectivePolicy.checkOutDeadline || CHECK_OUT_DEADLINE}`
    : null;

  const isBeforeCheckInDate = Boolean(booking?.checkInDate && todayStr < booking.checkInDate);
  const isCheckInTooEarly = Boolean(checkInStartStr && currentDateTimeStr < checkInStartStr);
  const isCheckInExpired = Boolean(booking?.checkOutDate && todayStr >= booking.checkOutDate);
  const isLateCheckIn = Boolean(
    booking?.checkInDate &&
    booking?.checkOutDate &&
    checkInStartStr &&
    currentDateTimeStr > `${booking.checkInDate}T23:59` &&
    todayStr < booking.checkOutDate
  );
  const canCheckIn = Boolean(booking?.status === 'CONFIRMED' && !isCheckInTooEarly && !isCheckInExpired);

  // Điều kiện được phép điều chỉnh đơn (khớp hoàn toàn ManagerBookingService.adjustBooking):
  // • Chỉ áp dụng cho đơn Quản lý đặt hộ (source === 'MANAGER')
  // • PENDING_DEPOSIT: còn hạn giữ chỗ
  // • PENDING_APPROVAL: được phép điều chỉnh
  // • CONFIRMED: còn ít nhất adjustMinDaysBefore ngày (mặc định 3 ngày) trước ngày check-in
  const daysUntilCheckIn = (() => {
    if (!booking?.checkInDate) return -Infinity;
    const [sy, sm, sd] = todayStr.split('-').map(Number);
    const [ey, em, ed] = booking.checkInDate.split('-').map(Number);
    return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
  })();

  const canAdjustBooking = Boolean(
    booking?.source === 'MANAGER' &&
      (booking.status === 'PENDING_APPROVAL' ||
        (booking.status === 'PENDING_DEPOSIT' &&
          (!booking.holdExpiresAt || new Date(booking.holdExpiresAt).getTime() > now.getTime())) ||
        (booking.status === 'CONFIRMED' &&
          daysUntilCheckIn >= (effectivePolicy.adjustMinDaysBefore ?? 3)))
  );

  const isCheckOutExpired = Boolean(stayEndStr && currentDateTimeStr > stayEndStr);
  const isCheckOutTooEarly = Boolean(checkInStartStr && currentDateTimeStr < checkInStartStr);
  const canCheckOut = Boolean(booking?.status === 'CHECKED_IN' && !isCheckOutTooEarly);

  const handleOpenBookServiceModal = async () => {
    setBookServiceError('');
    setBookServiceModalOpen(true);
    if (booking?.rooms?.length > 0) {
      setSelectedServiceRoomId(String(booking.rooms[0].roomId));
    }
    setServiceQuantity(1);
    setServiceDate(booking?.checkInDate || '');
    setServiceNote('');
    setLoadingActiveServices(true);
    try {
      const res = await getManagerServicesApi({ status: 'ACTIVE', size: 100 });
      const items = res.items || [];
      setActiveServices(items);
      if (items.length > 0) {
        setSelectedServiceId(String(items[0].id));
      }
    } catch (err) {
      setBookServiceError(getErrorMessage(err) || 'Không thể tải danh sách dịch vụ của cơ sở.');
    } finally {
      setLoadingActiveServices(false);
    }
  };

  const handleBookServiceSubmit = async (e) => {
    e.preventDefault();
    if (!selectedServiceRoomId) {
      setBookServiceError('Vui lòng chọn phòng phục vụ');
      return;
    }
    if (!selectedServiceId) {
      setBookServiceError('Vui lòng chọn dịch vụ');
      return;
    }
    const qty = Number(serviceQuantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) {
      setBookServiceError('Số lượng phải là số nguyên từ 1 đến 100');
      return;
    }
    setBookServiceSubmitting(true);
    setBookServiceError('');
    try {
      await bookManagerServiceApi(booking.id, {
        roomId: Number(selectedServiceRoomId),
        serviceId: Number(selectedServiceId),
        quantity: qty,
        serviceDate: serviceDate || null,
        note: serviceNote ? serviceNote.trim() : null,
      });
      setBookServiceModalOpen(false);
      setAdjustSuccessToast('Đặt dịch vụ hộ khách thành công!');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setBookServiceError(getErrorMessage(err) || 'Không thể đặt dịch vụ hộ khách.');
    } finally {
      setBookServiceSubmitting(false);
    }
  };

  const handleCancelService = async () => {
    if (!cancelServiceId) return;
    setCancelServiceSubmitting(true);
    setCancelServiceError('');
    try {
      await cancelManagerServiceApi(booking.id, cancelServiceId);
      setCancelServiceId(null);
      setAdjustSuccessToast('Đã hủy dịch vụ thành công.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setCancelServiceError(getErrorMessage(err) || 'Không thể hủy dịch vụ. Hãy thử lại.');
    } finally {
      setCancelServiceSubmitting(false);
    }
  };

  const handleRecordDirectDeposit = async (event) => {
    event.preventDefault();
    const amount = Number(directDepositAmount);
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      setDirectDepositError('Nhập số tiền nguyên dương bằng VND.');
      return;
    }
    if (amount > remainingDepositAmount) {
      setDirectDepositError(`Số tiền không được vượt quá phần cọc còn thiếu (${formatVnd(remainingDepositAmount)}).`);
      return;
    }
    setDirectDepositSubmitting(true);
    setDirectDepositError('');
    try {
      const result = await recordManagerDirectDepositApi(bookingId, {
        amount,
        method: directDepositMethod,
        referenceCode: directDepositMethod === 'BANK_TRANSFER' ? directDepositRefCode : undefined,
        note: directDepositNote,
      });
      setIsDirectDepositOpen(false);
      setDirectDepositNote('');
      setDirectDepositAmount('');
      setDirectDepositRefCode('');
      setDirectDepositMethod('CASH');
      setAdjustSuccessToast(result.bookingStatus === 'CONFIRMED'
        ? (directDepositMethod === 'CASH' ? 'Đã ghi nhận tiền mặt và xác nhận booking.' : 'Đã ghi nhận chuyển khoản và xác nhận booking.')
        : (directDepositMethod === 'CASH' ? 'Đã ghi nhận khoản cọc tiền mặt. Booking còn thiếu tiền đặt cọc.' : 'Đã ghi nhận khoản cọc chuyển khoản. Booking còn thiếu tiền đặt cọc.'));
      setReloadKey((key) => key + 1);
    } catch (err) {
      setDirectDepositError(getErrorMessage(err) || 'Không thể ghi nhận khoản đặt cọc.');
    } finally {
      setDirectDepositSubmitting(false);
    }
  };

  const handleCancelBooking = async (event) => {
    event.preventDefault();
    const reason = selectedCancelReason === 'OTHER' ? otherCancelReason.trim() : selectedCancelReason;
    if (!reason) {
      setCancelError(selectedCancelReason === 'OTHER'
        ? 'Vui lòng nhập lý do hủy booking.'
        : 'Vui lòng chọn một lý do hủy booking.');
      return;
    }
    setCancelSubmitting(true);
    setCancelError('');

    if (hasConfirmedDeposit && !paidOnline) {
      if (cancelBankAccountNumber?.trim()) {
        const accNumError = validateBankAccountNumber(cancelBankAccountNumber);
        if (accNumError) {
          setCancelError(accNumError);
          setCancelSubmitting(false);
          return;
        }
      }
      if (cancelBankAccountHolder?.trim()) {
        const holderError = validateBankAccountHolder(cancelBankAccountHolder);
        if (holderError) {
          setCancelError(holderError);
          setCancelSubmitting(false);
          return;
        }
      }
    }
    try {
      const result = await cancelManagerBookingApi(bookingId, {
        reason,
        requestedByCustomer: cancelRequestedByCustomer,
        bankName: hasConfirmedDeposit && !paidOnline ? (cancelBankName?.trim() || undefined) : undefined,
        bankAccountNumber: hasConfirmedDeposit && !paidOnline ? (cancelBankAccountNumber?.trim() || undefined) : undefined,
        bankAccountHolder: hasConfirmedDeposit && !paidOnline ? (cancelBankAccountHolder?.trim().toUpperCase() || undefined) : undefined,
      });
      setIsCancelOpen(false);
      setSelectedCancelReason('');
      setOtherCancelReason('');
      setCancelBankName('');
      setCancelBankAccountNumber('');
      setCancelBankAccountHolder('');
      setAdjustSuccessToast(result.refundRequired
        ? `Booking đã hủy. Khoản hoàn ${formatVnd(result.refundAmount)} đang chờ xử lý.`
        : 'Booking đã hủy. Theo chính sách, không phát sinh khoản hoàn tiền.');
      setReloadKey((key) => key + 1);
    } catch (err) {
      setCancelError(getErrorMessage(err) || 'Không thể hủy booking. Hãy làm mới và thử lại.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleOpenCheckInModal = () => {
    if (isCheckInTooEarly) {
      setCheckInError(`Chưa đến giờ nhận phòng (từ ${CHECK_IN_TIME} ngày ${formatDate(booking.checkInDate)}). Không thể check-in sớm.`);
      return;
    }
    if (isCheckInExpired) {
      setCheckInError(`Đơn đặt phòng đã kết thúc kỳ lưu trú (ngày trả phòng: ${formatDate(booking.checkOutDate)}). Không thể nhận phòng từ ngày trả phòng trở đi.`);
      return;
    }
    setCheckInError('');
    setCheckInNote('');
    setActualGuestCount(booking?.guestCount || 1);
    setCheckInModalOpen(true);
  };

  const handleCheckIn = async (e) => {
    e.preventDefault();
    setCheckInError('');

    if (isCheckInTooEarly) {
      setCheckInError(`Chưa đến giờ nhận phòng (từ ${CHECK_IN_TIME} ngày ${formatDate(booking.checkInDate)}). Không thể check-in sớm.`);
      return;
    }
    if (isCheckInExpired) {
      setCheckInError(`Đơn đặt phòng đã kết thúc kỳ lưu trú (ngày trả phòng: ${formatDate(booking.checkOutDate)}). Không thể nhận phòng từ ngày trả phòng trở đi.`);
      return;
    }

    const count = Number(actualGuestCount);
    if (!count || count < 1) {
      setCheckInError('Số lượng khách thực tế phải lớn hơn hoặc bằng 1.');
      return;
    }
    if (totalRoomsCapacity > 0 && count > totalRoomsCapacity) {
      setCheckInError(`Số lượng khách (${count}) vượt quá tổng sức chứa tối đa của các phòng đã đặt (${totalRoomsCapacity} khách).`);
      return;
    }

    setCheckInSubmitting(true);
    try {
      await checkInManagerBookingApi(booking.id, {
        actualGuestCount: count,
        note: checkInNote?.trim() || undefined,
      });
      setCheckInModalOpen(false);
      setCheckInNote('');
      setAdjustSuccessToast(
        isLateCheckIn
          ? 'Ghi nhận nhận phòng (Check-in) thành công! Khách nhận phòng muộn, tiền phòng tính trọn gói kỳ lưu trú.'
          : 'Ghi nhận nhận phòng (Check-in) thành công! Khách đang lưu trú tại cơ sở.'
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setCheckInError(getErrorMessage(err) || 'Không thể thực hiện nhận phòng. Vui lòng thử lại.');
    } finally {
      setCheckInSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="w-full space-y-6 animate-pulse pb-12">
        <div className="h-6 w-44 rounded bg-[var(--color-surface-soft)]" />
        <div className="h-44 w-full rounded-2xl bg-[var(--color-surface-soft)]" />
        <div className="grid grid-cols-1 2xl:grid-cols-12 gap-6">
          <div className="2xl:col-span-8 space-y-6">
            <div className="h-56 rounded-2xl bg-[var(--color-surface-soft)]" />
            <div className="h-72 rounded-2xl bg-[var(--color-surface-soft)]" />
          </div>
          <div className="2xl:col-span-4 space-y-6">
            <div className="h-80 rounded-2xl bg-[var(--color-surface-soft)]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="w-full max-w-xl mx-auto py-12 text-center space-y-4">
        <div className="grid h-16 w-16 place-items-center rounded-full bg-rose-100 text-rose-600 mx-auto">
          <AlertCircle className="h-8 w-8" />
        </div>
        <h2 className="text-xl sm:text-2xl font-bold text-[var(--color-ink)]">Không thể hiển thị đơn đặt phòng</h2>
        <p className="text-sm sm:text-base text-[var(--color-body)] leading-relaxed">{error || 'Đơn đặt phòng không tồn tại.'}</p>
        <div className="pt-2">
          <button
            type="button"
            onClick={() => navigate('/manager/bookings')}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary)] px-5 py-2.5 text-sm sm:text-base font-semibold text-white shadow-xs hover:bg-[var(--color-primary-hover)] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Quay lại danh sách đơn</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12">
      {/* Top Breadcrumb & Action bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link
          to="/manager/bookings"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Danh sách đơn đặt phòng</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          {booking.status === 'CONFIRMED' && (
            canCheckIn ? (
              <button
                type="button"
                onClick={handleOpenCheckInModal}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 active:scale-[0.98] transition-all shadow-xs cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>{isLateCheckIn ? 'Check-in nhận phòng (muộn)' : 'Check-in nhận phòng'}</span>
              </button>
            ) : isCheckInTooEarly ? (
              <div
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-800"
                title={
                  isBeforeCheckInDate
                    ? `Chưa đến ngày nhận phòng (từ ${CHECK_IN_TIME} ngày ${formatDate(booking.checkInDate)})`
                    : `Chưa đến giờ nhận phòng hôm nay (từ ${CHECK_IN_TIME})`
                }
              >
                <Clock className="h-4 w-4 text-sky-600" />
                <span>
                  {isBeforeCheckInDate
                    ? `Nhận phòng từ ${CHECK_IN_TIME} · ${formatDate(booking.checkInDate)}`
                    : `Chờ giờ nhận phòng (từ ${CHECK_IN_TIME} hôm nay)`}
                </span>
              </div>
            ) : isCheckInExpired ? (
              <div
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
                title={`Đã kết thúc kỳ lưu trú (ngày trả phòng: ${formatDate(booking.checkOutDate)})`}
              >
                <AlertCircle className="h-4 w-4 text-rose-600" />
                <span>Đã kết thúc kỳ lưu trú</span>
              </div>
            ) : null
          )}
          {booking.status === 'CHECKED_IN' && (
            <button
              type="button"
              onClick={() => setExtendModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors shadow-xs cursor-pointer"
            >
              <CalendarPlus className="h-4 w-4" />
              <span>Gia hạn lưu trú</span>
            </button>
          )}
          {booking.status === 'CHECKED_IN' && canCheckOut && (
            <Link
              to={`/manager/bookings/${booking.id}/check-out`}
              state={{ booking }}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-white active:scale-[0.98] transition-all shadow-xs ${
                isCheckOutExpired
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <LogOut className="h-4 w-4" />
              <span>{isCheckOutExpired ? 'Check-out trả phòng (muộn)' : 'Check-out trả phòng'}</span>
            </Link>
          )}
          {(booking.status === 'PENDING_DEPOSIT' || booking.status === 'CONFIRMED') && (
            <button
              type="button"
              onClick={() => {
                setCancelError('');
                setSelectedCancelReason('');
                setOtherCancelReason('');
                setCancelBankName('');
                setCancelBankAccountNumber('');
                setCancelBankAccountHolder('');
                setIsCancelOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-3.5 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 transition-colors shadow-xs"
            >
              <XCircle className="h-4 w-4" />
              <span>Hủy booking</span>
            </button>
          )}
          {canAdjustBooking && (
            <Link
              to={`/manager/bookings/${booking.id}/adjust`}
              state={{ booking }}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-primary-soft)] border border-[var(--color-primary-disabled)] px-3.5 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white transition-colors shadow-xs"
              title="Điều chỉnh thời gian, số khách hoặc phòng đặt"
            >
              <Edit3 className="h-4 w-4" />
              <span>Điều chỉnh đơn</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] transition-colors shadow-xs"
            title="Làm mới dữ liệu"
          >
            <RefreshCw className="h-4 w-4 text-[var(--color-muted)]" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* Success Toast */}
      {adjustSuccessToast && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 shadow-xs">
          <div className="flex items-center gap-2.5 font-medium">
            <Check className="h-5 w-5 text-emerald-600 shrink-0" />
            <span>{adjustSuccessToast}</span>
          </div>
          <button
            type="button"
            onClick={() => setAdjustSuccessToast('')}
            className="rounded-lg p-1 text-emerald-700 hover:bg-emerald-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Booking Header Card */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-7 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[var(--color-border)] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[var(--color-ink)]">
                #{booking.code}
              </span>

              <button
                type="button"
                onClick={() => handleCopy(booking.code, 'code')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-soft)] border border-[var(--color-border)] px-2.5 py-1 text-sm font-medium text-[var(--color-body)] hover:text-[var(--color-ink)] transition-colors"
                title="Sao chép mã đơn"
              >
                {copiedKey === 'code' ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-600" />
                    <span className="text-emerald-600 font-semibold">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[var(--color-muted)]" />
                    <span>Chép mã</span>
                  </>
                )}
              </button>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs sm:text-sm font-semibold ${booking.source === 'MANAGER'
                  ? 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border border-[var(--color-border)]'
                  : 'bg-[var(--color-surface-soft)] text-[var(--color-body)] border border-[var(--color-border)]'
                  }`}
              >
                <Tag className="h-3.5 w-3.5" />
                <span>{booking.source === 'MANAGER' ? 'Quản lý đặt hộ' : 'Khách tự đặt trực tuyến'}</span>
              </span>
            </div>

            <p className="text-sm sm:text-base text-[var(--color-muted)]">
              Cơ sở: <strong className="text-[var(--color-ink)] font-semibold">{booking.homestayName || `Homestay #${booking.homestayId}`}</strong> • Khởi tạo lúc: {formatDateTime(booking.createdAt)}
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <StatusBadge type="booking" status={booking.status} />
          </div>
        </div>

        {/* Quick summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
          <div className="rounded-xl bg-[var(--color-surface-soft)] p-4 space-y-1">
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block font-medium">Thời gian lưu trú</span>
            <strong className="text-lg sm:text-xl font-bold text-[var(--color-ink)] block">
              {nights} đêm
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block">
              {formatDate(booking.checkInDate)} – {formatDate(booking.checkOutDate)}
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)] p-4 space-y-1">
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block font-medium">Số khách</span>
            <strong className="text-lg sm:text-xl font-bold text-[var(--color-ink)] block">
              {booking.guestCount} khách
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block">
              {booking.rooms?.length || 0} phòng đặt
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)] p-4 space-y-1">
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block font-medium">Tổng tiền phòng</span>
            <strong className="text-lg sm:text-xl font-bold text-[var(--color-ink)] block">
              {formatVnd(booking.roomTotalPrice)}
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-primary)] font-semibold block">
              Cọc: {formatVnd(booking.depositAmount)}
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)] p-4 space-y-1">
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block font-medium">Còn phải thu</span>
            <strong className="text-lg sm:text-xl font-bold text-amber-600 block">
              {formatVnd(booking.outstandingAmount)}
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-muted)] block">
              Đã thu: {formatVnd(booking.paidAmount)}
            </span>
          </div>
        </div>
      </div>

      {/* Two Column Grid */}
      <div className="grid grid-cols-1 2xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Customer Info, Rooms & Nightly Breakdown, Notes */}
        <div className="2xl:col-span-8 space-y-6">
          {/* Card: Thông tin khách hàng */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
              <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2">
                <User className="h-5 w-5 text-[var(--color-primary)]" />
                <span>Thông tin khách hàng & Liên hệ</span>
              </h3>

              {booking.customerId ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs sm:text-sm font-semibold text-emerald-700">
                  <UserCheck className="h-4 w-4" />
                  <span>Đã đăng ký tài khoản (#{booking.customerId})</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 border border-gray-200 px-3 py-1 text-xs sm:text-sm font-medium text-gray-600">
                  <span>Khách vãng lai / chưa có tài khoản</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1">
                <span className="text-xs sm:text-sm text-[var(--color-muted)] font-medium block">Họ và tên khách liên hệ</span>
                <span className="font-bold text-base sm:text-lg text-[var(--color-ink)] block">{booking.contactName}</span>
              </div>

              <div className="space-y-1">
                <span className="text-xs sm:text-sm text-[var(--color-muted)] font-medium block">Số điện thoại liên hệ</span>
                <a
                  href={`tel:${booking.contactPhone}`}
                  className="font-mono font-bold text-base sm:text-lg text-[var(--color-primary)] hover:underline inline-flex items-center gap-2"
                >
                  <Phone className="h-4 w-4" />
                  <span>{booking.contactPhone}</span>
                </a>
              </div>

              <div className="space-y-1">
                <span className="text-xs sm:text-sm text-[var(--color-muted)] font-medium block">Email liên hệ</span>
                {booking.contactEmail ? (
                  <a
                    href={`mailto:${booking.contactEmail}`}
                    className="text-sm sm:text-base text-[var(--color-body)] font-medium hover:text-[var(--color-primary)] hover:underline inline-flex items-center gap-2 truncate max-w-full"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                    <span className="truncate">{booking.contactEmail}</span>
                  </a>
                ) : (
                  <span className="text-sm sm:text-base text-[var(--color-muted)] italic">Không cung cấp</span>
                )}
              </div>

              <div className="space-y-1">
                <span className="text-xs sm:text-sm text-[var(--color-muted)] font-medium block">Người tạo đơn</span>
                <span className="text-sm sm:text-base font-semibold text-[var(--color-body)] block">
                  {booking.createdByName || (booking.source === 'MANAGER' ? 'Quản lý cơ sở' : 'Khách hàng')} (ID: #{booking.createdBy})
                </span>
              </div>
            </div>

            {/* Registered customer account details if available */}
            {booking.customerId && (booking.customerFullName || booking.customerPhone || booking.customerEmail) && (
              <div className="mt-3 rounded-xl bg-gray-50 border border-gray-200 p-4 text-sm text-[var(--color-body)] space-y-2">
                <span className="font-bold text-sm sm:text-base text-[var(--color-ink)] block">
                  Chi tiết tài khoản hệ thống của khách:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1 text-xs sm:text-sm">
                  <div>Tên tài khoản: <strong className="text-[var(--color-ink)]">{booking.customerFullName || '—'}</strong></div>
                  <div>SĐT đăng ký: <strong className="font-mono text-[var(--color-ink)]">{booking.customerPhone || '—'}</strong></div>
                  <div>Email đăng ký: <strong className="text-[var(--color-ink)]">{booking.customerEmail || '—'}</strong></div>
                </div>
              </div>
            )}

            {/* Note */}
            {booking.note && (
              <div className="border-t border-[var(--color-border)] pt-4">
                <span className="font-semibold text-sm sm:text-base text-[var(--color-muted)] block mb-1.5">Ghi chú đơn đặt phòng:</span>
                <p className="rounded-xl bg-amber-50/70 border border-amber-200/80 p-3.5 text-sm sm:text-base text-amber-900 leading-relaxed italic">
                  "{booking.note}"
                </p>
              </div>
            )}
          </div>

          {/* Card: Danh sách phòng & Bảng kê chi tiết từng đêm */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4">
              <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2">
                <DoorOpen className="h-5 w-5 text-[var(--color-primary)]" />
                <span>Danh sách phòng ({booking.rooms?.length || 0} phòng) & Bảng kê từng đêm</span>
              </h3>
            </div>

            <div className="space-y-4">
              {booking.rooms && booking.rooms.length > 0 ? (
                booking.rooms.map((room) => (
                  <div
                    key={room.roomId}
                    className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-4 sm:p-5 space-y-4"
                  >
                    {/* Room Info Header */}
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3.5">
                        {room.coverImageUrl ? (
                          <img
                            src={fileUrl(room.coverImageUrl)}
                            alt={room.roomName}
                            className="h-14 w-20 sm:h-16 sm:w-24 rounded-lg object-cover border border-[var(--color-border)] shrink-0"
                          />
                        ) : (
                          <div className="h-14 w-20 sm:h-16 sm:w-24 rounded-lg bg-[var(--color-surface-soft)] border border-[var(--color-border)] grid place-items-center shrink-0">
                            <DoorOpen className="h-6 w-6 text-[var(--color-muted)]" />
                          </div>
                        )}
                        <div>
                          <h4 className="font-bold text-base sm:text-lg text-[var(--color-ink)]">
                            {room.roomName || room.name}
                          </h4>
                          <p className="text-xs sm:text-sm text-[var(--color-muted)] mt-0.5">
                            {room.roomTypeName ? `${room.roomTypeName} • ` : ''}Sức chứa tối đa: <span className="font-semibold text-[var(--color-ink)]">{room.maxGuests || 2} khách</span>
                          </p>
                        </div>
                      </div>

                      <Link
                        to={`/manager/rooms/${room.roomId}`}
                        className="text-xs sm:text-sm font-semibold text-[var(--color-primary)] hover:underline"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Xem phòng →
                      </Link>
                    </div>

                    {/* Nightly price breakdown table */}
                    {room.nights && room.nights.length > 0 && (
                      <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
                        <table className="w-full text-left text-sm">
                          <thead className="bg-gray-50 border-b border-[var(--color-border)] text-[var(--color-ink)] font-bold text-xs sm:text-sm">
                            <tr>
                              <th className="px-4 py-2.5">Đêm lưu trú</th>
                              <th className="px-4 py-2.5">Quy tắc giá áp dụng</th>
                              <th className="px-4 py-2.5 text-right">Giá đêm</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {room.nights.map((night, idx) => (
                              <tr key={idx} className="hover:bg-gray-50/50">
                                <td className="px-4 py-2.5 font-medium text-sm sm:text-base text-[var(--color-ink)]">
                                  {formatDate(night.stayDate)}
                                </td>
                                <td className="px-4 py-2.5 text-[var(--color-body)]">
                                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs sm:text-sm font-mono text-[var(--color-ink)] border border-[var(--color-border)]">
                                    <Tag className="h-3 w-3 text-[var(--color-muted)]" />
                                    <span>{night.appliedRuleName || 'BASE'}</span>
                                  </span>
                                </td>
                                <td className="px-4 py-2.5 text-right font-bold text-sm sm:text-base text-[var(--color-ink)] font-mono">
                                  {formatVnd(night.nightlyPrice)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <p className="text-sm text-[var(--color-muted)] italic p-4 text-center">
                  Không tìm thấy chi tiết phòng cho đơn này.
                </p>
              )}
            </div>
          </div>

          {/* Card: Dịch vụ đã đăng ký theo đơn */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-4 flex-wrap gap-2">
              <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[var(--color-primary)]" />
                <span>Dịch vụ đã đăng ký ({booking.services?.length || 0} dịch vụ)</span>
              </h3>
              {booking.status !== 'CANCELLED' && booking.status !== 'CHECKED_OUT' && (
                <button
                  type="button"
                  onClick={handleOpenBookServiceModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:opacity-90 transition-opacity shadow-xs cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Đặt dịch vụ hộ khách</span>
                </button>
              )}
            </div>

            {booking.services && booking.services.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-gray-50 border-b border-[var(--color-border)] text-[var(--color-ink)] font-bold text-xs">
                      <tr>
                        <th className="px-2.5 py-2 whitespace-nowrap">Dịch vụ</th>
                        <th className="px-2 py-2 whitespace-nowrap">Phòng</th>
                        <th className="px-2 py-2 whitespace-nowrap">Ngày phục vụ</th>
                        <th className="px-2 py-2 text-center whitespace-nowrap">Số lượng</th>
                        <th className="px-2 py-2 text-right whitespace-nowrap">Đơn giá</th>
                        <th className="px-2 py-2 text-right whitespace-nowrap">Thành tiền</th>
                        <th className="px-2 py-2 text-center whitespace-nowrap">Trạng thái</th>
                        {booking.status !== 'CANCELLED' && booking.status !== 'CHECKED_OUT' && (
                          <th className="px-2 py-2 text-center whitespace-nowrap">Thao tác</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] text-xs">
                      {booking.services.map((svc) => (
                        <tr key={svc.id} className="hover:bg-gray-50/50">
                          <td className="px-2.5 py-1.5 text-[var(--color-ink)] font-medium whitespace-nowrap">
                            <span className="font-semibold text-xs whitespace-nowrap">{svc.serviceName}</span>
                            {svc.note && (
                              <span className="ml-1 text-[11px] text-[var(--color-muted)] italic font-normal" title={svc.note}>
                                ({svc.note})
                              </span>
                            )}
                          </td>
                          <td className="px-2 py-1.5 text-[var(--color-body)] whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--color-surface-soft)] px-1.5 py-0.5 text-xs font-medium text-[var(--color-ink)] border border-[var(--color-border)]">
                              <DoorOpen className="h-3 w-3 text-[var(--color-muted)] shrink-0" />
                              <span>{svc.roomName || `Phòng #${svc.roomId}`}</span>
                            </span>
                          </td>
                          <td className="px-2 py-1.5 text-[var(--color-muted)] whitespace-nowrap text-xs">
                            {svc.serviceDate ? formatDate(svc.serviceDate) : 'Trong kỳ lưu trú'}
                          </td>
                          <td className="px-2 py-1.5 text-center font-bold text-[var(--color-ink)] font-mono whitespace-nowrap text-xs">
                            {svc.quantity} {svc.unit || ''}
                          </td>
                          <td className="px-2 py-1.5 text-right text-[var(--color-muted)] font-mono whitespace-nowrap text-xs">
                            {formatVnd(svc.unitPrice)}
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold text-[var(--color-primary)] font-mono whitespace-nowrap text-xs">
                            {formatVnd(svc.totalPrice)}
                          </td>
                          <td className="px-2 py-1.5 text-center whitespace-nowrap">
                            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              svc.status === 'USED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : svc.status === 'CANCELLED'
                                ? 'bg-gray-100 text-gray-600 line-through'
                                : 'bg-blue-100 text-blue-800'
                            }`}>
                              {svc.status === 'USED' ? 'Đã sử dụng' : svc.status === 'CANCELLED' ? 'Đã hủy' : 'Đã đăng ký'}
                            </span>
                          </td>
                          {booking.status !== 'CANCELLED' && booking.status !== 'CHECKED_OUT' && (
                            <td className="px-2 py-1.5 text-center whitespace-nowrap">
                              {svc.status === 'REGISTERED' ? (
                                <button
                                  type="button"
                                  onClick={() => { setCancelServiceId(svc.id); setCancelServiceError(''); }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold rounded-lg border border-rose-200 text-rose-700 bg-white hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                  <X className="h-3 w-3" />
                                  Hủy
                                </button>
                              ) : (
                                <span className="text-xs text-[var(--color-muted)]">—</span>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-gray-50/50 p-6 text-center text-xs sm:text-sm text-[var(--color-muted)]">
                Đơn đặt phòng này chưa đăng ký dịch vụ bổ sung nào.
              </div>
            )}
          </div>

          {/* Card: Chính sách áp dụng cho đơn */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
              <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" />
                <span>Chính sách áp dụng cho đơn</span>
              </h3>
              <span className="text-xs text-[var(--color-muted)]">Đơn #{booking.code}</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs sm:text-sm">
              {/* 1. Giờ nhận & trả phòng */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
                  <span>Giờ nhận & trả phòng</span>
                </div>
                <ul className="space-y-1.5 pl-4 list-disc text-[var(--color-body)]">
                  <li>
                    Nhận phòng từ <strong className="text-[var(--color-ink)]">{effectivePolicy.checkInTime}</strong>{' '}
                    ngày <strong className="text-[var(--color-ink)]">{formatDate(booking.checkInDate)}</strong>
                  </li>
                  <li>
                    Trả phòng trước <strong className="text-[var(--color-ink)]">{effectivePolicy.checkOutDeadline}</strong>{' '}
                    ngày <strong className="text-[var(--color-ink)]">{formatDate(booking.checkOutDate)}</strong>
                  </li>
                </ul>
              </div>

              {/* 2. Đặt cọc & Thanh toán */}
              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                  <CreditCard className="h-4 w-4 text-[var(--color-body)] shrink-0" />
                  <span>Đặt cọc & Thanh toán</span>
                </div>
                <ul className="space-y-1.5 pl-4 list-disc text-[var(--color-body)]">
                  <li>
                    Tiền đặt cọc: <strong className="text-[var(--color-ink)]">{effectivePolicy.depositPercent}%</strong> tổng tiền phòng
                  </li>
                  <li>
                    Thời hạn giữ phòng / gửi cọc: trong vòng{' '}
                    <strong className="text-[var(--color-ink)]">{effectivePolicy.holdHours} giờ</strong>
                  </li>
                  <li>
                    Thanh toán còn lại:{' '}
                    <strong className="text-[var(--color-ink)]">{effectivePolicy.finalPaymentTiming}</strong>
                  </li>
                </ul>
              </div>

              {/* 2b. Biểu phụ thu trả phòng muộn */}
              {effectivePolicy.lateCheckoutRules.length > 0 && (
                <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                  <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                    <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>Phụ thu trả phòng muộn (tính theo giá đêm cuối)</span>
                  </div>
                  <ul className="space-y-1.5 pl-4 list-disc text-[var(--color-body)]">
                    {effectivePolicy.lateCheckoutRules.map((rule, idx) => (
                      <li key={rule.maxOverdueMinutes ?? rule.max_overdue_minutes ?? `late-${idx}`}>
                        {formatLateCheckoutRuleLine(rule, idx, effectivePolicy.lateCheckoutRules)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 3. Chính sách hủy & hoàn tiền */}
              {effectivePolicy.refundRules.length > 0 && (
                <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                  <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                    <RefreshCw className="h-4 w-4 text-[var(--color-body)] shrink-0" />
                    <span>Chính sách hủy & hoàn tiền</span>
                  </div>
                  <ul className="space-y-1.5 pl-4 list-disc text-[var(--color-body)]">
                    {effectivePolicy.refundRules.map((rule, idx) => (
                      <li key={rule.daysBeforeCheckIn ?? rule.days_before_checkin ?? idx}>
                        {formatRefundRuleLine(rule, idx, effectivePolicy.refundRules)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* 4. Quy định đặt phòng */}
              <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-[var(--color-body)] shrink-0" />
                  <span>Quy định đặt & điều chỉnh phòng</span>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[var(--color-body)]">
                  <li>
                    Số đêm lưu trú:{' '}
                    <strong className="text-[var(--color-ink)]">
                      {effectivePolicy.minNights} – {effectivePolicy.maxNights} đêm
                    </strong>
                  </li>
                  <li>
                    Đặt trước tối đa:{' '}
                    <strong className="text-[var(--color-ink)]">{effectivePolicy.maxAdvanceDays} ngày</strong>
                  </li>
                  <li>
                    Điều chỉnh đơn:{' '}
                    <strong className="text-[var(--color-ink)]">
                      trước ≥ {effectivePolicy.adjustMinDaysBefore} ngày
                    </strong>
                  </li>
                </ul>
              </div>

              {/* 5. Nội quy lưu trú (nếu cơ sở có thiết lập) */}
              {effectivePolicy.houseRules.length > 0 && (
                <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2">
                  <div className="font-semibold text-[var(--color-ink)] flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-[var(--color-body)] shrink-0" />
                    <span>Nội quy lưu trú ({effectivePolicy.houseRules.length})</span>
                  </div>
                  <ul className="space-y-1 pl-4 list-disc text-[var(--color-body)]">
                    {effectivePolicy.houseRules.map((rule, idx) => (
                      <li key={idx}>{rule}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Financial Balance, Deposit Payment Instruction, Audit Trail */}
        <div className="2xl:col-span-4 space-y-6">
          {/* Card: Cân đối tài chính */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-5">
            <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2 border-b border-[var(--color-border)] pb-4">
              <CreditCard className="h-5 w-5 text-[var(--color-primary)]" />
              <span>Cân đối thanh toán</span>
            </h3>

            <div className="space-y-3.5 text-sm sm:text-base">
              <div className="flex justify-between items-center text-[var(--color-body)]">
                <span className="font-medium">Tổng tiền phòng:</span>
                <span className="font-bold text-base sm:text-lg text-[var(--color-ink)]">
                  {formatVnd(balance?.roomTotalPrice ?? booking.roomTotalPrice)}
                </span>
              </div>

              {((balance?.serviceTotalPrice ?? totalServicesPrice) > 0) && (
                <div className="flex justify-between items-center text-[var(--color-body)]">
                  <span className="font-medium">Tiền dịch vụ (đã dùng):</span>
                  <span className="font-bold text-base sm:text-lg text-[var(--color-ink)]">
                    {formatVnd(balance?.serviceTotalPrice ?? totalServicesPrice)}
                  </span>
                </div>
              )}

              {Number(balance?.lateCheckoutFee ?? booking.lateCheckoutFee ?? 0) > 0 && (
                <div className="flex justify-between items-center text-amber-800">
                  <span className="font-medium">Phụ thu trả phòng muộn:</span>
                  <span className="font-bold text-base sm:text-lg">
                    {formatVnd(balance?.lateCheckoutFee ?? booking.lateCheckoutFee)}
                  </span>
                </div>
              )}

              {booking.status === 'PENDING_DEPOSIT' && (
                <div className="flex justify-between items-center text-[var(--color-body)]">
                  <span className="font-medium">Tiền cọc yêu cầu:</span>
                  <span className="font-bold text-base sm:text-lg text-[var(--color-primary)]">{formatVnd(booking.depositAmount)}</span>
                </div>
              )}

              <div className="flex justify-between items-center text-[var(--color-body)]">
                <span className="font-medium">Đã thanh toán:</span>
                <span className="font-bold text-base sm:text-lg text-emerald-600">
                  {formatVnd(balance?.paidAmount ?? booking.paidAmount)}
                </span>
              </div>

              {Boolean((balance?.refundedAmount || 0) > 0) && (
                <div className="flex justify-between items-center text-rose-700">
                  <span className="font-medium">Đã hoàn cọc:</span>
                  <span className="font-bold text-base sm:text-lg">
                    {formatVnd(balance.refundedAmount)}
                  </span>
                </div>
              )}

              <div className="border-t border-[var(--color-border)] pt-3 flex justify-between items-center">
                <span className="font-bold text-base sm:text-lg text-[var(--color-ink)]">Còn phải thanh toán:</span>
                {booking.status === 'CANCELLED' || booking.status === 'EXPIRED' ? (
                  <span className="font-semibold text-sm sm:text-base text-[var(--color-muted)]">
                    0 ₫ (Đơn đã {booking.status === 'CANCELLED' ? 'hủy' : 'hết hạn'})
                  </span>
                ) : (
                  <span className={`font-extrabold text-lg sm:text-xl ${(balance?.outstandingAmount ?? booking.outstandingAmount) > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                    {(balance?.outstandingAmount ?? booking.outstandingAmount) > 0
                      ? formatVnd(balance?.outstandingAmount ?? booking.outstandingAmount)
                      : '0 ₫ (Đã thanh toán đủ)'}
                  </span>
                )}
              </div>

              {balance?.refundPendingAmount != null && balance.refundPendingAmount > 0 ? (
                <div className="border-t border-[var(--color-border)] pt-3 flex justify-between items-center text-rose-700">
                  <span className="font-bold text-sm sm:text-base">Số tiền hoàn còn chờ chi trả:</span>
                  <span className="font-extrabold text-base sm:text-lg">{formatVnd(balance.refundPendingAmount)}</span>
                </div>
              ) : booking.refundAmount != null && booking.refundAmount > 0 ? (
                <div className="border-t border-[var(--color-border)] pt-3 flex justify-between items-center text-rose-700">
                  <span className="font-bold text-sm sm:text-base">Số tiền hoàn (Hủy đơn):</span>
                  <span className="font-extrabold text-base sm:text-lg">{formatVnd(booking.refundAmount)}</span>
                </div>
              ) : null}
            </div>

            {/* Hold Expiry Alert for PENDING_DEPOSIT */}
            {booking.status === 'PENDING_DEPOSIT' && booking.holdExpiresAt && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-sm sm:text-base text-amber-900">
                  <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Hạn thanh toán cọc giữ phòng:</span>
                </div>
                <div className="pl-6 font-extrabold text-base sm:text-lg text-amber-950 font-mono">
                  {formatDateTime(booking.holdExpiresAt)}
                </div>
                <p className="text-xs sm:text-sm text-amber-800 pl-6 leading-relaxed">
                  Đơn sẽ tự động hết hạn nếu khách không thanh toán cọc trước thời điểm này.
                </p>
              </div>
            )}
          </div>

          {/* Ready for Check-in Card (When CONFIRMED) */}
          {booking.status === 'CONFIRMED' && (
            canCheckIn ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 shadow-xs space-y-3">
                <div className="flex items-center gap-2.5 text-emerald-900 font-bold text-sm sm:text-base">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>{isLateCheckIn ? 'Khách nhận phòng muộn (Check-in)' : 'Sẵn sàng nhận phòng (Check-in)'}</span>
                </div>
                {isLateCheckIn ? (
                  <p className="text-xs sm:text-sm text-emerald-800 leading-relaxed">
                    Khách đến nhận phòng muộn hơn ngày bắt đầu ({formatDate(booking.checkInDate)}). Homestay đã giữ phòng cho khách, do đó <strong>tiền phòng vẫn tính trọn gói toàn bộ kỳ lưu trú ({nights} đêm)</strong> theo quy định.
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-emerald-800 leading-relaxed">
                    Đơn đã được xác nhận. Khi khách đến cơ sở homestay, hãy đối chiếu thông tin và nhấn nút bên dưới để ghi nhận nhận phòng (chuyển sang <strong>Đang lưu trú</strong>).
                  </p>
                )}
                <button
                  type="button"
                  onClick={handleOpenCheckInModal}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 active:scale-[0.98] transition-all shadow-xs cursor-pointer"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{isLateCheckIn ? 'Tiến hành Check-in nhận phòng (muộn)' : 'Tiến hành Check-in nhận phòng'}</span>
                </button>
              </div>
            ) : isCheckInTooEarly ? (
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-5 shadow-xs space-y-2">
                <div className="flex items-center gap-2.5 text-sky-900 font-bold text-sm sm:text-base">
                  <Clock className="h-5 w-5 text-sky-600 shrink-0" />
                  <span>{isBeforeCheckInDate ? 'Chưa đến ngày nhận phòng' : 'Chưa đến giờ nhận phòng'}</span>
                </div>
                <p className="text-xs sm:text-sm text-sky-800 leading-relaxed">
                  {isBeforeCheckInDate ? (
                    <>
                      Ngày nhận phòng theo đơn là <strong>{formatDate(booking.checkInDate)}</strong> (từ{' '}
                      <strong>{CHECK_IN_TIME}</strong>). Quản lý chỉ có thể ghi nhận Check-in khi đến thời điểm nhận
                      phòng.
                      {canAdjustBooking && (
                        <>
                          {' '}Nếu khách muốn nhận phòng sớm hơn, vui lòng sử dụng chức năng{' '}
                          <strong>Điều chỉnh đơn</strong> để bổ sung ngày trước khi check-in.
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      Hôm nay là ngày nhận phòng (<strong>{formatDate(booking.checkInDate)}</strong>), tuy nhiên theo
                      quy định chỉ có thể ghi nhận Check-in từ <strong>{CHECK_IN_TIME}</strong> trở đi.
                    </>
                  )}
                </p>
              </div>
            ) : isCheckInExpired ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5 shadow-xs space-y-2">
                <div className="flex items-center gap-2.5 text-rose-900 font-bold text-sm sm:text-base">
                  <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
                  <span>Đơn đặt phòng đã kết thúc kỳ lưu trú</span>
                </div>
                <p className="text-xs sm:text-sm text-rose-800 leading-relaxed">
                  Kỳ lưu trú đã kết thúc vào ngày <strong>{formatDate(booking.checkOutDate)}</strong>. Không thể thực hiện nhận phòng từ ngày trả phòng trở đi.
                </p>
              </div>
            ) : null
          )}

          {/* In-Stay Info Card (When CHECKED_IN) */}
          {booking.status === 'CHECKED_IN' && (
            <div className={`rounded-2xl border p-5 shadow-xs space-y-3 ${
              isCheckOutExpired ? 'border-amber-300 bg-amber-50/70' : 'border-indigo-200 bg-indigo-50/70'
            }`}>
              <div className="flex items-center gap-2.5 font-bold text-sm sm:text-base">
                <DoorOpen className={`h-5 w-5 shrink-0 ${isCheckOutExpired ? 'text-amber-700' : 'text-indigo-600'}`} />
                <span className={isCheckOutExpired ? 'text-amber-950' : 'text-indigo-900'}>
                  Khách đang lưu trú tại cơ sở
                </span>
              </div>
              <p className={`text-xs sm:text-sm leading-relaxed ${isCheckOutExpired ? 'text-amber-900' : 'text-indigo-800'}`}>
                Đơn đặt phòng đang trong giai đoạn phục vụ lưu trú. Quản lý có thể kiểm tra danh sách dịch vụ đã dùng, quyết toán tiền phòng và dịch vụ khi khách hoàn tất lưu trú.
              </p>
              {isCheckOutExpired && (
                <div className="rounded-xl border border-amber-300 bg-white p-3.5 text-xs text-amber-950 space-y-1.5 shadow-2xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800">
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Đã quá hạn trả phòng ({effectivePolicy.checkOutDeadline || CHECK_OUT_DEADLINE} ngày {formatDate(booking.checkOutDate)})
                    </span>
                  </div>
                  <p className="text-2xs text-[var(--color-muted)] leading-relaxed">
                    Khách trả phòng muộn hoặc đơn chưa được chốt sổ đúng giờ. Bạn vẫn có thể tiến hành Check-out để quyết toán dịch vụ, thu công nợ còn lại và giải phóng phòng cho lượt khách tiếp theo.
                  </p>
                </div>
              )}
              <div className="space-y-2">
                {canCheckOut && (
                  <Link
                    to={`/manager/bookings/${booking.id}/check-out`}
                    state={{ booking }}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white active:scale-[0.98] transition-all shadow-xs text-center ${
                      isCheckOutExpired
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                  >
                    <LogOut className="h-4 w-4" />
                    <span>
                      {isCheckOutExpired
                        ? 'Tiến hành Check-out (Trả phòng muộn & Quyết toán)'
                        : 'Tiến hành Check-out (Trả phòng & Quyết toán)'}
                    </span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setExtendModalOpen(true)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors shadow-2xs cursor-pointer"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Gia hạn lưu trú (thêm đêm)</span>
                </button>
              </div>
            </div>
          )}

          {/* Card: Hướng dẫn chuyển khoản nộp cọc (Chỉ hiển thị khi PENDING_DEPOSIT) */}
          {booking.paymentInstruction && (
            <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3.5">
                <FileText className="h-5 w-5 text-[var(--color-muted)]" />
                <h3 className="text-base font-bold text-[var(--color-ink)]">Thông tin chuyển khoản cọc</h3>
              </div>

              <div className="space-y-3 text-sm text-[var(--color-ink)]">
                <div>
                  <span className="text-xs sm:text-sm text-[var(--color-body)] font-medium block">Ngân hàng thụ hưởng:</span>
                  <span className="font-bold text-sm sm:text-base text-[var(--color-ink)]">{booking.paymentInstruction.bankName || 'Ngân hàng Quân Đội (MB Bank)'}</span>
                </div>

                <div>
                  <span className="text-xs sm:text-sm text-[var(--color-body)] font-medium block">Số tài khoản:</span>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="font-mono font-extrabold text-base sm:text-lg text-[var(--color-ink)] tracking-wide">
                      {booking.paymentInstruction.bankAccountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(booking.paymentInstruction.bankAccountNumber, 'bankAcc')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs sm:text-sm font-semibold text-[var(--color-body)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] transition-colors shadow-2xs"
                    >
                      {copiedKey === 'bankAcc' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-xs sm:text-sm text-[var(--color-body)] font-medium block">Chủ tài khoản:</span>
                  <span className="font-bold text-sm sm:text-base text-[var(--color-ink)]">{booking.paymentInstruction.bankAccountHolder}</span>
                </div>

                <div>
                  <span className="text-xs sm:text-sm text-[var(--color-body)] font-medium block">Cú pháp chuyển khoản:</span>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="font-mono font-bold text-sm sm:text-base text-[var(--color-ink)] bg-white/90 px-2.5 py-1 rounded-md border border-[var(--color-border)]">
                      {booking.paymentInstruction.transferContent}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(booking.paymentInstruction.transferContent, 'content')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs sm:text-sm font-semibold text-[var(--color-body)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] transition-colors shadow-2xs"
                    >
                      {copiedKey === 'content' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <section className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
              <h3 className="flex items-center gap-2 text-base font-bold text-[var(--color-ink)]">
                <CreditCard className="h-5 w-5 text-[var(--color-primary)]" />
                Các khoản cọc và hoàn tiền
              </h3>
              <div className="flex flex-wrap items-center justify-end gap-2">
                {booking.status === 'PENDING_APPROVAL' && (
                  <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Chờ xác nhận cọc</span>
                )}
                {booking.source === 'MANAGER' && booking.status === 'PENDING_DEPOSIT' && remainingDepositAmount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDirectDepositAmount(String(remainingDepositAmount));
                      setDirectDepositMethod('CASH');
                      setDirectDepositRefCode('');
                      setDirectDepositNote('');
                      setDirectDepositError('');
                      setIsDirectDepositOpen(true);
                    }}
                    className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--color-border-strong)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] shadow-2xs"
                  >
                    <CreditCard className="h-4 w-4" /> Ghi nhận đặt cọc
                  </button>
                )}
              </div>
            </div>
            {booking.payments?.length ? (
              <div className="divide-y divide-[var(--color-border)]">
                {booking.payments.map((payment) => {
                  const isDeposit = payment.paymentType === 'DEPOSIT';
                  const isRefund = payment.paymentType === 'REFUND';
                  const isOnlineDeposit = isDeposit && isOnlinePaymentMethod(payment.paymentMethod);
                  const refundOnlineMethod = isRefund
                    ? (isOnlinePaymentMethod(payment.paymentMethod) ? payment.paymentMethod : onlineDepositMethod)
                    : null;
                  const isOnlineRefund = Boolean(refundOnlineMethod);
                  const refundProviderLabel = formatPaymentMethodLabel(refundOnlineMethod);
                  // Chỉ duyệt chứng từ thủ công với khoản chuyển khoản; giao dịch VNPay do cổng tự đối soát
                  const canReview =
                    isDeposit && !isOnlineDeposit && payment.status === 'PENDING' && booking.status === 'PENDING_APPROVAL';
                  const canConfirmRefund = isRefund && payment.status === 'PENDING';
                  const statusBadgeClass =
                    payment.status === 'CONFIRMED'
                      ? 'bg-emerald-50 text-emerald-700'
                      : payment.status === 'REJECTED'
                        ? isOnlineDeposit
                          ? 'bg-gray-100 text-gray-600'
                          : 'bg-rose-50 text-rose-700'
                        : isOnlineDeposit
                          ? 'bg-sky-50 text-sky-700'
                          : 'bg-amber-50 text-amber-800';
                  const statusBadgeLabel =
                    payment.status === 'CONFIRMED'
                      ? 'Đã xác nhận'
                      : payment.status === 'REJECTED'
                        ? isOnlineDeposit
                          ? 'Chưa hoàn tất'
                          : 'Bị từ chối'
                        : isOnlineDeposit
                          ? 'Chờ thanh toán cổng'
                          : 'Chờ xác nhận';
                  return (
                    <div key={payment.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-[var(--color-ink)]">
                            {isDeposit ? 'Tiền đặt cọc' : isRefund ? 'Khoản hoàn tiền' : 'Thanh toán trả phòng'}
                          </span>
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass}`}>
                            {statusBadgeLabel}
                          </span>
                        </div>
                        <p className="text-sm text-[var(--color-body)]">{formatVnd(payment.amount)} · {formatPaymentMethodLabel(payment.paymentMethod)}</p>
                        {isRefund && (payment.bankAccountNumber || payment.bankName || payment.bankAccountHolder) && (
                          <div className="my-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-xs text-blue-900">
                            <span className="font-semibold text-blue-800">Tài khoản nhận:</span>
                            <span>{payment.bankName || 'Ngân hàng'} - <strong className="font-mono">{payment.bankAccountNumber}</strong> ({payment.bankAccountHolder})</span>
                            {payment.bankAccountNumber && (
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard?.writeText(payment.bankAccountNumber);
                                  setCopiedPaymentId(payment.id);
                                  setTimeout(() => setCopiedPaymentId(null), 2000);
                                }}
                                className="ml-1 inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 text-xs font-semibold text-blue-700 shadow-2xs border border-blue-200 hover:bg-blue-100"
                              >
                                {copiedPaymentId === payment.id ? 'Đã sao chép!' : 'Sao chép STK'}
                              </button>
                            )}
                          </div>
                        )}
                        {isOnlineRefund && payment.status === 'PENDING' && (
                          <p className="text-xs text-sky-800">Đơn cọc gốc qua {refundProviderLabel} — quản lý thực hiện hoàn tiền thủ công (chuyển khoản hoặc tiền mặt) rồi xác nhận.</p>
                        )}
                        {(payment.providerTransId || payment.referenceCode) && (
                          <p className="break-all text-xs text-[var(--color-muted)]">
                            {isOnlinePaymentMethod(payment.paymentMethod)
                              ? (isRefund
                                ? `Mã GD hoàn ${formatPaymentMethodLabel(payment.paymentMethod)}:`
                                : `Mã GD ${formatPaymentMethodLabel(payment.paymentMethod)}:`)
                              : (isDeposit ? 'Nội dung chuyển khoản:' : 'Mã tham chiếu hoàn tiền:')}{' '}
                            <span className="font-mono font-semibold text-[var(--color-ink)]">{payment.providerTransId || payment.referenceCode}</span>
                          </p>
                        )}
                        {payment.note && <p className="text-xs text-[var(--color-muted)]">Ghi chú: {payment.note}</p>}
                        {payment.rejectionReason && (
                          <p className={`text-xs ${isOnlineDeposit ? 'text-[var(--color-muted)]' : 'text-rose-700'}`}>
                            {isOnlineDeposit ? 'Trạng thái phiên:' : 'Lý do từ chối:'} {payment.rejectionReason}
                          </p>
                        )}
                        {payment.createdAt && <p className="text-xs text-[var(--color-muted)]">Gửi lúc {formatDateTime(payment.createdAt)}</p>}
                        {isRefund && payment.confirmedAt && <p className="text-xs text-emerald-700">Đã hoàn lúc {formatDateTime(payment.confirmedAt)}</p>}
                      </div>
                      {canReview && (
                        <button
                          type="button"
                          onClick={() => {
                            setDepositReviewError('');
                            setDepositReviewReason('');
                            setReviewingDeposit(payment);
                          }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                        >
                          <UserCheck className="h-4 w-4" /> Đối chiếu chứng từ
                        </button>
                      )}
                      {canConfirmRefund && (
                        <button
                          type="button"
                          onClick={() => {
                            setRefundReferenceCode(payment.referenceCode || '');
                            setRefundNote('');
                            setRefundFallbackMethod('BANK_TRANSFER');
                            setRefundConfirmError('');
                            setConfirmingRefund(payment);
                          }}
                          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)]"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Xác nhận đã hoàn tiền
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[var(--color-muted)]">Chưa có khoản đặt cọc hoặc hoàn tiền nào được ghi nhận.</p>
            )}
          </section>

          {/* Card: Lịch sử vận hành & Phê duyệt */}
          <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <h3 className="text-base font-bold uppercase tracking-wider text-[var(--color-ink)] flex items-center gap-2 border-b border-[var(--color-border)] pb-4">
              <Clock className="h-5 w-5 text-[var(--color-primary)]" />
              <span>Lịch sử vận hành & Phê duyệt</span>
            </h3>

            <div className="space-y-3 text-sm text-[var(--color-body)]">
              <div>
                <span className="text-[var(--color-muted)] block text-xs sm:text-sm font-medium">Thời điểm tạo đơn:</span>
                <span className="font-semibold text-sm sm:text-base text-[var(--color-ink)]">{formatDateTime(booking.createdAt)}</span>
              </div>

              <div>
                <span className="text-[var(--color-muted)] block text-xs sm:text-sm font-medium">Cập nhật lần cuối:</span>
                <span className="font-semibold text-sm sm:text-base text-[var(--color-ink)]">{formatDateTime(booking.updatedAt)}</span>
              </div>

              {booking.approvedAt && (
                <div className="border-t border-[var(--color-border)] pt-2.5 text-emerald-800">
                  <span className="block text-xs sm:text-sm text-emerald-700 font-bold flex items-center gap-1.5 mb-0.5">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Duyệt cọc bởi:</span>
                  </span>
                  <span className="font-semibold text-sm sm:text-base text-emerald-950">
                    {booking.approvedByName
                      || (booking.approvedBy
                        ? `Quản lý #${booking.approvedBy}`
                        : (onlineDepositMethod
                          ? `Cổng thanh toán ${formatPaymentMethodLabel(onlineDepositMethod)} (tự động)`
                          : 'Cổng thanh toán trực tuyến (tự động)'))} lúc {formatDateTime(booking.approvedAt)}
                  </span>
                </div>
              )}

              {booking.cancelledAt && (
                <div className="border-t border-[var(--color-border)] pt-2.5 text-rose-800">
                  <span className="block text-xs sm:text-sm text-rose-700 font-bold flex items-center gap-1.5 mb-0.5">
                    <XCircle className="h-4 w-4" />
                    <span>Hủy đơn bởi:</span>
                  </span>
                  <span className="font-semibold text-sm sm:text-base text-rose-950">
                    {booking.cancelledByName || `Nhân sự #${booking.cancelledBy}`} lúc {formatDateTime(booking.cancelledAt)}
                  </span>
                  {booking.cancelReason && (
                    <p className="mt-1.5 italic text-xs sm:text-sm text-rose-900 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                      Lý do: "{booking.cancelReason}"
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {reviewingDeposit && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !depositReviewSubmitting) setReviewingDeposit(null);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="deposit-review-title" className="max-h-[92vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-t-2xl bg-white p-5 shadow-[var(--shadow-2)] sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="deposit-review-title" className="text-lg font-bold text-[var(--color-ink)]">Đối chiếu khoản đặt cọc</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">Booking #{booking.code} · khoản cọc #{reviewingDeposit.id}</p>
              </div>
              <button type="button" disabled={depositReviewSubmitting} onClick={() => setReviewingDeposit(null)} className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)]" aria-label="Đóng">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 rounded-xl bg-[var(--color-surface-soft)] p-4 sm:grid-cols-2">
              <div><p className="text-xs text-[var(--color-muted)]">Số tiền khách báo đã chuyển</p><p className="mt-1 font-bold text-[var(--color-ink)]">{formatVnd(reviewingDeposit.amount)}</p></div>
              <div><p className="text-xs text-[var(--color-muted)]">Nội dung chuyển khoản</p><p className="mt-1 break-all font-mono text-sm font-semibold text-[var(--color-ink)]">{reviewingDeposit.referenceCode || '—'}</p></div>
            </div>

            <div className="min-h-28 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3">
              {reviewingDeposit.proofAvailable && depositProofUrl ? (
                reviewingDeposit.proofMimeType?.startsWith('image/') ? (
                  <img src={depositProofUrl} alt="Chứng từ đặt cọc" className="mx-auto max-h-80 rounded-lg object-contain" />
                ) : (
                  <div className="flex min-h-24 flex-col items-center justify-center gap-2 text-center">
                    <FileText className="h-8 w-8 text-[var(--color-muted)]" />
                    <a href={depositProofUrl} target="_blank" rel="noreferrer" className="font-semibold text-[var(--color-primary)] underline">Mở chứng từ PDF</a>
                  </div>
                )
              ) : reviewingDeposit.proofAvailable ? (
                <p className="py-8 text-center text-sm text-[var(--color-muted)]">Đang tải chứng từ…</p>
              ) : (
                <p className="py-8 text-center text-sm text-[var(--color-muted)]">Khoản này không có tệp chứng từ.</p>
              )}
            </div>

            <label className="block space-y-1.5 text-sm font-semibold text-[var(--color-ink)]">
              <span>Lý do từ chối <span className="font-normal text-[var(--color-muted)]">(bắt buộc nếu từ chối)</span></span>
              <textarea value={depositReviewReason} onChange={(event) => setDepositReviewReason(event.target.value)} maxLength={255} rows={2} placeholder="Ví dụ: số tiền hoặc nội dung giao dịch không khớp" className="w-full resize-y rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-sm font-normal outline-none focus:border-[var(--color-primary)]" />
            </label>
            {depositReviewError && <p role="alert" className="text-sm text-rose-700">{depositReviewError}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={depositReviewSubmitting} onClick={() => handleDepositReview('REJECT')} className="min-h-11 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50">
                {depositReviewSubmitting ? 'Đang xử lý…' : 'Từ chối chứng từ'}
              </button>
              <button type="button" disabled={depositReviewSubmitting} onClick={() => handleDepositReview('APPROVE')} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                <Check className="h-4 w-4" /> {depositReviewSubmitting ? 'Đang xử lý…' : 'Xác nhận đã nhận tiền'}
              </button>
            </div>
          </section>
        </div>
      )}

      {confirmingRefund && (() => {
        const isOnlineDepositRefund = isOnlinePaymentMethod(confirmingRefund.paymentMethod) || paidOnline;
        const displayMethod = isOnlineDepositRefund ? refundFallbackMethod : confirmingRefund.paymentMethod;
        const closeRefundModal = () => {
          setConfirmingRefund(null);
          setRefundFallbackMethod('BANK_TRANSFER');
          setRefundConfirmError('');
        };
        return (
          <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !refundConfirmSubmitting) closeRefundModal(); }}>
            <form onSubmit={handleConfirmRefund} role="dialog" aria-modal="true" aria-labelledby="confirm-refund-title" className="w-full max-w-lg space-y-5 rounded-t-2xl bg-white p-5 shadow-[var(--shadow-2)] sm:rounded-2xl sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="confirm-refund-title" className="text-lg font-bold text-[var(--color-ink)]">
                    Xác nhận đã hoàn tiền
                  </h2>
                  <p className="mt-1 text-sm text-[var(--color-muted)]">
                    Booking #{booking.code} · {formatVnd(confirmingRefund.amount)} · {formatPaymentMethodLabel(displayMethod)}
                  </p>
                </div>
                <button type="button" disabled={refundConfirmSubmitting} onClick={closeRefundModal} className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)]" aria-label="Đóng"><X className="h-5 w-5" /></button>
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm leading-relaxed text-amber-950 space-y-1">
                <p>
                  Chỉ xác nhận sau khi homestay đã thực hiện hoàn đủ <strong>{formatVnd(confirmingRefund.amount)}</strong> cho khách ngoài hệ thống. Thao tác này sẽ ghi nhận khoản hoàn là đã hoàn tất vào báo cáo tài chính.
                </p>
                {isOnlineDepositRefund && (
                  <p className="text-xs text-amber-900">
                    Đơn ban đầu đặt cọc qua VNPay — vui lòng liên hệ khách để chuyển khoản ngân hàng hoặc hoàn tiền mặt trực tiếp rồi chọn đúng phương thức đã hoàn bên dưới.
                  </p>
                )}
              </div>

              {(confirmingRefund.bankAccountNumber || confirmingRefund.bankName || confirmingRefund.bankAccountHolder) && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5 space-y-1.5 text-xs text-blue-900">
                  <p className="font-bold text-sm text-blue-950 flex items-center justify-between">
                    <span>Tài khoản nhận tiền hoàn của khách:</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-blue-700">Ngân hàng: </span>
                      <span className="font-semibold text-blue-950">{confirmingRefund.bankName || '—'}</span>
                    </div>
                    <div>
                      <span className="text-blue-700">Chủ tài khoản: </span>
                      <span className="font-semibold text-blue-950">{confirmingRefund.bankAccountHolder || '—'}</span>
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-2">
                      <span className="text-blue-700">Số tài khoản: </span>
                      <span className="font-mono font-bold text-blue-950 text-sm">{confirmingRefund.bankAccountNumber || '—'}</span>
                      {confirmingRefund.bankAccountNumber && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(confirmingRefund.bankAccountNumber);
                            setCopiedPaymentId(confirmingRefund.id);
                            setTimeout(() => setCopiedPaymentId(null), 2000);
                          }}
                          className="inline-flex items-center gap-1 rounded bg-blue-100 hover:bg-blue-200 px-2 py-0.5 text-xs font-semibold text-blue-800"
                        >
                          {copiedPaymentId === confirmingRefund.id ? 'Đã sao chép!' : 'Sao chép STK'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {isOnlineDepositRefund && (
                <fieldset className="space-y-2">
                  <legend className="text-sm font-semibold text-[var(--color-ink)]">Phương thức hoàn tiền thực tế</legend>
                  <div className="grid grid-cols-2 gap-2.5">
                    {[
                      { value: 'BANK_TRANSFER', label: 'Chuyển khoản ngân hàng' },
                      { value: 'CASH', label: 'Tiền mặt' },
                    ].map((opt) => {
                      const checked = refundFallbackMethod === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${
                            checked
                              ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)]/35 text-[var(--color-ink)]'
                              : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'
                          }`}
                        >
                          <input
                            type="radio"
                            name="refundFallbackMethod"
                            value={opt.value}
                            checked={checked}
                            onChange={() => setRefundFallbackMethod(opt.value)}
                            className="accent-[var(--color-primary)]"
                          />
                          <span>{opt.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <label className="block space-y-1.5 text-sm font-semibold text-[var(--color-ink)]">
                <span>Mã tham chiếu giao dịch <span className="font-normal text-[var(--color-muted)]">(không bắt buộc)</span></span>
                <input
                  maxLength={100}
                  value={refundReferenceCode}
                  onChange={(event) => setRefundReferenceCode(event.target.value)}
                  placeholder={displayMethod === 'CASH' ? 'Số phiếu chi (nếu có)' : 'Mã giao dịch chuyển khoản hoàn tiền'}
                  className="min-h-11 w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm font-normal outline-none focus:border-[var(--color-primary)]"
                />
              </label>

              <OptionalNotePicker
                label="Ghi chú hoàn tiền (không bắt buộc)"
                value={refundNote}
                onChange={setRefundNote}
                maxLength={255}
                placeholder="Nhập ghi chú riêng về khoản hoàn"
                options={['Đã hoàn tiền qua chuyển khoản', 'Đã hoàn tiền mặt cho khách', 'Đã thông báo khách về khoản hoàn']}
              />
              {refundConfirmError && (
                <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                  {refundConfirmError}
                </p>
              )}

              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <button type="button" disabled={refundConfirmSubmitting} onClick={closeRefundModal} className="min-h-11 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)]">Quay lại</button>
                <button type="submit" disabled={refundConfirmSubmitting} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-bold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50">
                  <CheckCircle2 className="h-4 w-4" />
                  {refundConfirmSubmitting ? 'Đang xác nhận…' : 'Xác nhận đã hoàn tiền'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {isDirectDepositOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !directDepositSubmitting) setIsDirectDepositOpen(false); }}>
          <form onSubmit={handleRecordDirectDeposit} role="dialog" aria-modal="true" aria-labelledby="direct-deposit-title" className="w-full max-w-lg space-y-5 rounded-t-2xl bg-white p-5 shadow-[var(--shadow-2)] sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="direct-deposit-title" className="text-lg font-bold text-[var(--color-ink)]">Ghi nhận tiền đặt cọc</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">Ghi nhận cọc cho đơn do quản lý đặt hộ (khách nộp tiền mặt hoặc chuyển khoản).</p>
              </div>
              <button type="button" disabled={directDepositSubmitting} onClick={() => setIsDirectDepositOpen(false)} className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)]" aria-label="Đóng"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-3 rounded-xl bg-[var(--color-surface-soft)] p-4 sm:grid-cols-2">
              <div><p className="text-xs text-[var(--color-muted)]">Tiền cọc cần có</p><p className="mt-1 font-bold text-[var(--color-ink)]">{formatVnd(booking.depositAmount)}</p></div>
              <div><p className="text-xs text-[var(--color-muted)]">Đã xác nhận · Còn thiếu</p><p className="mt-1 font-bold text-[var(--color-ink)]">{formatVnd(confirmedDepositAmount)} · {formatVnd(remainingDepositAmount)}</p></div>
            </div>

            <div className="space-y-1.5">
              <span className="block text-sm font-semibold text-[var(--color-ink)]">Hình thức thanh toán <span className="text-rose-600">*</span></span>
              <div className="grid grid-cols-2 gap-3">
                <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-colors ${directDepositMethod === 'CASH' ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]' : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'}`}>
                  <input type="radio" name="depositMethod" value="CASH" checked={directDepositMethod === 'CASH'} onChange={() => setDirectDepositMethod('CASH')} className="sr-only" />
                  <span>Tiền mặt</span>
                </label>
                <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-colors ${directDepositMethod === 'BANK_TRANSFER' ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]' : 'border-[var(--color-border)] bg-white text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]'}`}>
                  <input type="radio" name="depositMethod" value="BANK_TRANSFER" checked={directDepositMethod === 'BANK_TRANSFER'} onChange={() => setDirectDepositMethod('BANK_TRANSFER')} className="sr-only" />
                  <span>Chuyển khoản</span>
                </label>
              </div>
            </div>

            {directDepositMethod === 'BANK_TRANSFER' && (
              <label className="block space-y-1.5 text-sm font-semibold text-[var(--color-ink)]">
                <span>Mã giao dịch / Nội dung CK <span className="font-normal text-[var(--color-muted)]">(không bắt buộc)</span></span>
                <input type="text" maxLength={100} value={directDepositRefCode} onChange={(event) => setDirectDepositRefCode(event.target.value)} placeholder={`Ví dụ: ${booking.code} DAT COC`} className="min-h-11 w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm font-normal outline-none focus:border-[var(--color-primary)]" />
              </label>
            )}

            <label className="block space-y-1.5 text-sm font-semibold text-[var(--color-ink)]">
              <span>Số tiền nhận (VND) <span className="text-rose-600">*</span></span>
              <input type="number" min="1" max={remainingDepositAmount} step="1" required value={directDepositAmount} onChange={(event) => setDirectDepositAmount(event.target.value)} className="min-h-11 w-full rounded-xl border border-[var(--color-border)] px-3 py-2 text-sm font-normal outline-none focus:border-[var(--color-primary)]" />
              <span className="block text-xs font-normal text-[var(--color-muted)]">Không vượt quá số tiền cọc còn thiếu ({formatVnd(remainingDepositAmount)}).</span>
            </label>
            <OptionalNotePicker label="Ghi chú (không bắt buộc)" value={directDepositNote} onChange={setDirectDepositNote} maxLength={255} placeholder="Nhập ghi chú riêng về khoản đặt cọc" options={directDepositMethod === 'CASH' ? ['Khách nộp tiền mặt tại quầy', 'Đã đối chiếu số tiền với khách'] : ['Đã đối chiếu giao dịch chuyển khoản', 'Đã xác nhận số tiền với khách']} />
            {directDepositError && <p role="alert" className="text-sm text-rose-700">{directDepositError}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" disabled={directDepositSubmitting} onClick={() => setIsDirectDepositOpen(false)} className="min-h-11 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)]">Quay lại</button>
              <button type="submit" disabled={directDepositSubmitting || remainingDepositAmount <= 0} className="min-h-11 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-bold text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50">{directDepositSubmitting ? 'Đang ghi nhận…' : 'Xác nhận đã nhận tiền'}</button>
            </div>
          </form>
        </div>
      )}

      {isCancelOpen && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4">
          <form onSubmit={handleCancelBooking} role="dialog" aria-modal="true" aria-labelledby="cancel-booking-title" className="w-full max-w-lg space-y-5 rounded-t-2xl bg-white p-5 shadow-[var(--shadow-2)] sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="cancel-booking-title" className="text-lg font-bold text-[var(--color-ink)]">Hủy booking #{booking.code}</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">Khoản hoàn (nếu có) được tính theo chính sách hủy đã áp dụng cho booking.</p>
              </div>
              <button type="button" disabled={cancelSubmitting} onClick={() => setIsCancelOpen(false)} className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)]" aria-label="Đóng">
                <X className="h-5 w-5" />
              </button>
            </div>

            {hasPendingDeposit && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-1">
                <p className="font-semibold">
                  Chưa thể hủy booking vì đang có giao dịch đặt cọc chờ xử lý.
                </p>
                <p className="leading-relaxed text-amber-900">
                  Cần chờ tất cả khoản đặt cọc của đơn được xác nhận hoặc từ chối/hết hiệu lực (phiên VNPay tự động hết hạn sau 20 phút) trước khi hủy đơn.
                </p>
              </div>
            )}

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Nguồn yêu cầu hủy</legend>
              <div className="grid grid-cols-2 gap-2">
                <label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm font-medium ${cancelRequestedByCustomer ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-body)]'}`}>
                  <input type="radio" name="cancel-source" checked={cancelRequestedByCustomer} onChange={() => { setCancelRequestedByCustomer(true); setSelectedCancelReason(''); setOtherCancelReason(''); setCancelError(''); }} className="accent-[var(--color-primary)]" />
                  Khách yêu cầu
                </label>
                <label className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm font-medium ${!cancelRequestedByCustomer ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]' : 'border-[var(--color-border)] text-[var(--color-body)]'}`}>
                  <input type="radio" name="cancel-source" checked={!cancelRequestedByCustomer} onChange={() => { setCancelRequestedByCustomer(false); setSelectedCancelReason(''); setOtherCancelReason(''); setCancelError(''); }} className="accent-[var(--color-primary)]" />
                  Sự cố homestay
                </label>
              </div>
            </fieldset>

            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold text-[var(--color-ink)]">Lý do hủy <span className="text-rose-600">*</span></legend>
              {(cancelRequestedByCustomer ? CUSTOMER_CANCELLATION_REASONS : HOMESTAY_CANCELLATION_REASONS).map((reason) => (
                <label key={reason} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${selectedCancelReason === reason ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-ink)]' : 'border-[var(--color-border)] text-[var(--color-body)]'}`}>
                  <input type="radio" name="cancel-reason" checked={selectedCancelReason === reason} onChange={() => { setSelectedCancelReason(reason); setOtherCancelReason(''); setCancelError(''); }} className="mt-0.5 accent-[var(--color-primary)]" />
                  {reason}
                </label>
              ))}
              <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm ${selectedCancelReason === 'OTHER' ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-ink)]' : 'border-[var(--color-border)] text-[var(--color-body)]'}`}>
                <input type="radio" name="cancel-reason" checked={selectedCancelReason === 'OTHER'} onChange={() => { setSelectedCancelReason('OTHER'); setCancelError(''); }} className="mt-0.5 accent-[var(--color-primary)]" />
                Lý do khác
              </label>
            </fieldset>
            {selectedCancelReason === 'OTHER' && (
              <label className="block space-y-1.5 text-sm font-semibold text-[var(--color-ink)]">
                <span>Nhập lý do cụ thể <span className="text-rose-600">*</span></span>
                <textarea required value={otherCancelReason} onChange={(event) => setOtherCancelReason(event.target.value)} maxLength={239} rows={3} placeholder="Mô tả ngắn gọn lý do hủy" className="w-full resize-y rounded-xl border border-[var(--color-border)] px-3 py-2.5 text-sm font-normal outline-none focus:border-[var(--color-primary)]" />
              </label>
            )}

            {hasConfirmedDeposit && (
              paidOnline ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs text-emerald-950 space-y-1">
                  <p className="font-semibold">Đơn đã đặt cọc trực tuyến qua {formatPaymentMethodLabel(onlineDepositMethod)}.</p>
                  <p className="text-emerald-800">Khoản hoàn tiền theo chính sách (nếu có) sẽ được quản lý xử lý hoàn thủ công (chuyển khoản ngân hàng hoặc tiền mặt) cho khách sau khi hủy.</p>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3.5 sm:p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--color-ink)]">Tài khoản nhận hoàn của khách (không bắt buộc)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-[var(--color-ink)] mb-1">Tên ngân hàng</label>
                      <BankSelect
                        value={cancelBankName}
                        onChange={(val) => setCancelBankName(val)}
                        placeholder="VD: Vietcombank, MB..."
                        className="py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs sm:text-sm font-medium text-[var(--color-ink)] mb-1">Số tài khoản</label>
                      <input
                        type="text"
                        maxLength={20}
                        value={cancelBankAccountNumber}
                        onChange={(e) => setCancelBankAccountNumber(e.target.value.replace(/\D/g, ''))}
                        placeholder="VD: 0123456789"
                        className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-mono outline-none focus:border-[var(--color-primary)]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs sm:text-sm font-medium text-[var(--color-ink)] mb-1">Tên chủ tài khoản (in hoa)</label>
                      <input
                        type="text"
                        maxLength={50}
                        value={cancelBankAccountHolder}
                        onChange={(e) => setCancelBankAccountHolder(normalizeBankAccountHolder(e.target.value))}
                        placeholder="VD: NGUYEN VAN A"
                        className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm uppercase outline-none focus:border-[var(--color-primary)]"
                      />
                    </div>
                  </div>
                </div>
              )
            )}

            {cancelError && <p role="alert" className="text-sm text-rose-700">{cancelError}</p>}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={cancelSubmitting}
                onClick={() => {
                  setIsCancelOpen(false);
                  setCancelError('');
                  setCancelBankName('');
                  setCancelBankAccountNumber('');
                  setCancelBankAccountHolder('');
                }}
                className="min-h-11 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)]"
              >
                Quay lại
              </button>
              <button type="submit" disabled={hasPendingDeposit || cancelSubmitting || !selectedCancelReason || (selectedCancelReason === 'OTHER' && !otherCancelReason.trim())} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50">
                <XCircle className="h-4 w-4" /> {cancelSubmitting ? 'Đang hủy…' : 'Xác nhận hủy booking'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Xác nhận nhận phòng (Check-in) */}
      {checkInModalOpen && (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !checkInSubmitting) {
              setCheckInModalOpen(false);
            }
          }}
        >
          <form
            onSubmit={handleCheckIn}
            role="dialog"
            aria-modal="true"
            aria-labelledby="check-in-modal-title"
            className="w-full max-w-lg space-y-5 rounded-t-2xl bg-white p-5 shadow-[var(--shadow-2)] sm:rounded-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-100 text-emerald-700 shrink-0">
                  <LogIn className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="check-in-modal-title" className="text-lg font-bold text-[var(--color-ink)]">
                    Xác nhận nhận phòng (Check-in)
                  </h3>
                  <p className="text-xs text-[var(--color-muted)]">
                    Ghi nhận khách đã đến và nhận phòng lưu trú tại homestay
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={checkInSubmitting}
                onClick={() => setCheckInModalOpen(false)}
                className="rounded-lg p-1 text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer"
                aria-label="Đóng"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Room and stay information card */}
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-4 space-y-2 text-xs sm:text-sm">
              <div className="flex justify-between items-center text-[var(--color-body)]">
                <span className="text-[var(--color-muted)]">Mã đặt phòng:</span>
                <span className="font-mono font-bold text-[var(--color-ink)]">#{booking.code}</span>
              </div>
              <div className="flex justify-between items-center text-[var(--color-body)]">
                <span className="text-[var(--color-muted)]">Khách liên hệ:</span>
                <span className="font-semibold text-[var(--color-ink)]">{booking.contactName} ({booking.contactPhone})</span>
              </div>
              <div className="flex justify-between items-center text-[var(--color-body)]">
                <span className="text-[var(--color-muted)]">Kỳ lưu trú:</span>
                <span className="font-semibold text-[var(--color-ink)]">
                  {nights} đêm ({formatDate(booking.checkInDate)} – {formatDate(booking.checkOutDate)})
                </span>
              </div>
              <div className="flex justify-between items-start text-[var(--color-body)]">
                <span className="text-[var(--color-muted)] shrink-0">Phòng nhận:</span>
                <span className="font-semibold text-[var(--color-ink)] text-right">
                  {booking.rooms?.map((r) => r.roomName || `Phòng #${r.roomId}`).join(', ') || '—'}
                </span>
              </div>
              {totalRoomsCapacity > 0 && (
                <div className="flex justify-between items-center pt-1 border-t border-[var(--color-border)] text-xs">
                  <span className="text-[var(--color-muted)]">Tổng sức chứa các phòng:</span>
                  <span className="font-bold text-emerald-700">{totalRoomsCapacity} khách</span>
                </div>
              )}
            </div>

            {isLateCheckIn && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
                <p className="font-semibold text-amber-950 flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-amber-600" />
                  <span>Lưu ý nhận phòng muộn:</span>
                </p>
                <p className="text-amber-800 leading-relaxed">
                  Khách đến trễ hơn ngày đặt ban đầu ({formatDate(booking.checkInDate)}). Homestay đã giữ phòng nên toàn bộ tiền phòng ({nights} đêm) vẫn được tính đủ theo cam kết.
                </p>
              </div>
            )}

            {/* Inputs */}
            <div className="space-y-4">
              <div>
                <label htmlFor="actualGuestCountInput" className="block text-xs font-bold uppercase tracking-wider text-[var(--color-ink)] mb-1.5">
                  Số khách thực tế nhận phòng <span className="text-rose-600">*</span>
                </label>
                <input
                  id="actualGuestCountInput"
                  type="number"
                  min={1}
                  max={totalRoomsCapacity > 0 ? totalRoomsCapacity : 99}
                  required
                  value={actualGuestCount}
                  onChange={(e) => setActualGuestCount(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-sm font-semibold text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                />
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Số khách đã đặt ban đầu: <strong>{booking.guestCount}</strong> khách.
                  {totalRoomsCapacity > 0 && ` Tối đa cho phép: ${totalRoomsCapacity} khách.`}
                </p>
              </div>

              <div>
                <label htmlFor="checkInNoteInput" className="block text-xs font-bold uppercase tracking-wider text-[var(--color-ink)] mb-1.5">
                  Ghi chú khi nhận phòng (tùy chọn)
                </label>
                <input
                  id="checkInNoteInput"
                  type="text"
                  maxLength={255}
                  value={checkInNote}
                  onChange={(e) => setCheckInNote(e.target.value)}
                  placeholder="VD: Đã kiểm tra CCCD, nhận phòng đúng giờ, giao 2 chìa khóa..."
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                />
                <p className="mt-1 text-2xs text-[var(--color-muted)] text-right">
                  {checkInNote.length}/255 ký tự
                </p>
              </div>
            </div>

            {checkInError && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-sm text-rose-700">
                {checkInError}
              </div>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-2">
              <button
                type="button"
                disabled={checkInSubmitting}
                onClick={() => setCheckInModalOpen(false)}
                className="min-h-11 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] cursor-pointer transition-colors"
              >
                Quay lại
              </button>
              <button
                type="submit"
                disabled={checkInSubmitting}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50 cursor-pointer transition-all shadow-xs"
              >
                <LogIn className="h-4 w-4" />
                <span>{checkInSubmitting ? 'Đang xử lý…' : 'Xác nhận Check-in'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Đặt dịch vụ hộ khách */}
      {bookServiceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleBookServiceSubmit}
            className="w-full max-w-lg rounded-2xl bg-white p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[var(--color-primary)]" />
                <h4 className="text-base font-bold text-[var(--color-ink)]">Đặt dịch vụ hộ khách</h4>
              </div>
              <button
                type="button"
                onClick={() => setBookServiceModalOpen(false)}
                className="text-[var(--color-muted)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingActiveServices ? (
              <div className="py-8 text-center text-sm text-[var(--color-muted)]">
                Đang tải danh sách dịch vụ của cơ sở...
              </div>
            ) : activeServices.length === 0 ? (
              <div className="py-6 text-center text-sm text-[var(--color-muted)]">
                Cơ sở homestay này hiện chưa có dịch vụ nào đang hoạt động.
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-body)] uppercase mb-1">
                    Chọn phòng phục vụ *
                  </label>
                  <select
                    value={selectedServiceRoomId}
                    onChange={(e) => setSelectedServiceRoomId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                    required
                  >
                    {(booking.rooms || []).map((r) => (
                      <option key={r.roomId} value={r.roomId}>
                        {r.roomName || `Phòng #${r.roomId}`} {r.roomTypeName ? `(${r.roomTypeName})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-body)] uppercase mb-1">
                    Chọn dịch vụ *
                  </label>
                  <select
                    value={selectedServiceId}
                    onChange={(e) => setSelectedServiceId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                    required
                  >
                    {activeServices.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {formatVnd(s.unitPrice)} / {s.unit}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-body)] uppercase mb-1">
                      Số lượng *
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={serviceQuantity}
                      onChange={(e) => setServiceQuantity(e.target.value)}
                      className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none font-medium"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--color-body)] uppercase mb-1">
                      Ngày phục vụ
                    </label>
                    <input
                      type="date"
                      min={booking.checkInDate}
                      max={booking.checkOutDate}
                      value={serviceDate}
                      onChange={(e) => setServiceDate(e.target.value)}
                      className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-body)] uppercase mb-1">
                    Ghi chú yêu cầu của khách
                  </label>
                  <input
                    type="text"
                    maxLength={255}
                    value={serviceNote}
                    onChange={(e) => setServiceNote(e.target.value)}
                    placeholder="VD: Không hành lá, giao phòng lúc 7h30..."
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-primary)] outline-none"
                  />
                </div>

                {/* Tạm tính thành tiền */}
                {(() => {
                  const sel = activeServices.find((s) => String(s.id) === String(selectedServiceId));
                  const unitPrice = sel ? sel.unitPrice : 0;
                  const qty = Number(serviceQuantity) || 0;
                  const total = unitPrice * qty;
                  return (
                    <div className="rounded-xl bg-[var(--color-surface-soft)] p-3 border border-[var(--color-border)] flex items-center justify-between text-sm">
                      <span className="text-[var(--color-muted)] font-medium">Thành tiền tạm tính:</span>
                      <span className="text-base font-bold text-[var(--color-primary)]">
                        {formatVnd(total)}
                      </span>
                    </div>
                  );
                })()}
              </div>
            )}

            {bookServiceError && (
              <p role="alert" className="text-sm text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
                {bookServiceError}
              </p>
            )}

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end pt-2">
              <button
                type="button"
                disabled={bookServiceSubmitting}
                onClick={() => setBookServiceModalOpen(false)}
                className="min-h-10 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={bookServiceSubmitting || loadingActiveServices || activeServices.length === 0}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {bookServiceSubmitting ? 'Đang lưu…' : 'Xác nhận đặt dịch vụ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Xác nhận hủy dịch vụ */}
      {cancelServiceId !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-svc-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-100">
                <XCircle className="h-5 w-5 text-rose-600" />
              </div>
              <div>
                <h4 id="cancel-svc-title" className="text-base font-bold text-[var(--color-ink)]">Xác nhận hủy dịch vụ</h4>
                <p className="text-sm text-[var(--color-body)] mt-1">
                  Dịch vụ sẽ được đánh dấu <strong>Đã hủy</strong> và không thể khôi phục. Bạn chắc chắn muốn tiếp tục?
                </p>
              </div>
            </div>

            {cancelServiceError && (
              <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-sm text-rose-700">{cancelServiceError}</p>
            )}

            <div className="flex gap-2 justify-end pt-1">
              <button
                type="button"
                disabled={cancelServiceSubmitting}
                onClick={() => { setCancelServiceId(null); setCancelServiceError(''); }}
                className="min-h-9 rounded-xl border border-[var(--color-border)] px-4 text-sm font-semibold text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
              >
                Không, giữ lại
              </button>
              <button
                type="button"
                disabled={cancelServiceSubmitting}
                onClick={handleCancelService}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {cancelServiceSubmitting ? 'Đang hủy…' : 'Xác nhận hủy'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ExtendStayModal
        open={extendModalOpen && booking?.status === 'CHECKED_IN'}
        booking={booking}
        onClose={() => setExtendModalOpen(false)}
        onExtended={(result) => {
          setExtendModalOpen(false);
          setAdjustSuccessToast(
            `Đã gia hạn lưu trú đến ${formatDate(result?.newCheckOutDate)} (+${result?.addedNights || 0} đêm, phát sinh ${formatVnd(result?.addedRoomPrice || 0)}).`
          );
          setReloadKey((k) => k + 1);
        }}
      />

    </div>
  );
}
