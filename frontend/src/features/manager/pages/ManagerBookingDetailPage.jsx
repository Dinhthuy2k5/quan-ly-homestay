import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useOutletContext, useParams } from 'react-router-dom';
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
  Phone,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { bookManagerServiceApi, cancelManagerBookingApi, cancelManagerServiceApi, checkInManagerBookingApi, confirmManagerRefundApi, fetchManagerBookingDetailApi, fetchManagerDepositProofApi, getManagerBookingBalanceApi, getManagerHomestayPoliciesApi, getManagerServicesApi, recordManagerDirectDepositApi, reviewManagerDepositApi } from '../api';
import OptionalNotePicker from '../../../components/ui/OptionalNotePicker';
import ExtendStayModal from '../components/ExtendStayModal';
import BookingFolioInvoiceModal from '../components/BookingFolioInvoiceModal';
import BookingFolioTabContent from '../components/BookingFolioTabContent';
import HoldCountdown from '../../bookings/components/HoldCountdown';
import StatusBadge from '../../../components/ui/StatusBadge';
import BankSelect from '../../../components/ui/BankSelect';
import { formatDate, formatDateTime, formatVnd, nightsBetween } from '../../../lib/format';
import { useToast } from '../../../components/ui/toastContext';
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
  const outletContext = useOutletContext();
  const homestayFromContext = outletContext?.homestay || null;
  const toast = useToast();
  const shownAdjustToastRef = React.useRef('');

  const [activeTab, setActiveTab] = useState(() => {
    const initial = location.state?.initialTab;
    return ['overview', 'services', 'folio', 'policies'].includes(initial) ? initial : 'overview';
  });
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);

  const [booking, setBooking] = useState(null);
  const [balance, setBalance] = useState(null);
  const [homestayPolicies, setHomestayPolicies] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  const setAdjustSuccessToast = React.useCallback(
    (message) => {
      if (message) {
        toast.success({ title: message });
      }
    },
    [toast]
  );

  useEffect(() => {
    const msg = location.state?.adjustSuccessToast;
    if (msg && shownAdjustToastRef.current !== msg) {
      shownAdjustToastRef.current = msg;
      toast.success({ title: msg, duration: 5000 });
      window.history.replaceState({}, document.title);
    }
  }, [location.state?.adjustSuccessToast, toast]);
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
  const [nowDate, setNowDate] = useState(() => new Date());
  const shouldOpenCheckInRef = React.useRef(Boolean(location.state?.openCheckIn));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowDate(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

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

        if (
          bookingData &&
          bookingData.status === 'CONFIRMED' &&
          shouldOpenCheckInRef.current
        ) {
          shouldOpenCheckInRef.current = false;
          const current = new Date();
          const curDt = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}T${String(current.getHours()).padStart(2, '0')}:${String(current.getMinutes()).padStart(2, '0')}`;
          const curDay = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, '0')}-${String(current.getDate()).padStart(2, '0')}`;
          const startStr = bookingData.checkInDate ? `${bookingData.checkInDate}T${CHECK_IN_TIME}` : null;
          const tooEarly = Boolean(startStr && curDt < startStr);
          const expired = Boolean(bookingData.checkOutDate && curDay >= bookingData.checkOutDate);
          if (!tooEarly && !expired) {
            setCheckInError('');
            setCheckInNote('');
            setActualGuestCount(bookingData.guestCount || 1);
            setCheckInModalOpen(true);
          }
          window.history.replaceState({}, document.title);
        }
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

  const allServices = booking?.services || [];
  const registeredServices = allServices.filter((s) => s.status === 'REGISTERED');
  const usedServices = allServices.filter((s) => s.status === 'USED');
  const cancelledServices = allServices.filter((s) => s.status === 'CANCELLED');
  const activeServicesCount = registeredServices.length + usedServices.length;
  const totalServicesPrice = allServices
    .filter((s) => s.status !== 'CANCELLED')
    .reduce((sum, s) => sum + Number(s.totalPrice || 0), 0);
  const totalRoomsCapacity = (booking?.rooms || []).reduce((sum, r) => sum + Number(r.maxGuests || 0), 0);

  const effectiveRoomTotal = Number(balance?.roomTotalPrice ?? booking?.roomTotalPrice ?? 0);
  const effectiveServiceTotal = Number(balance?.serviceTotalPrice ?? totalServicesPrice ?? 0);
  const effectiveLateFee = Number(balance?.lateCheckoutFee ?? booking?.lateCheckoutFee ?? 0);
  const effectivePaidAmount = Number(balance?.paidAmount ?? booking?.paidAmount ?? 0);
  const effectiveRefundedAmount = Number(balance?.refundedAmount ?? 0);
  const effectiveOutstandingAmount = Number(balance?.outstandingAmount ?? booking?.outstandingAmount ?? 0);
  const effectiveGrandTotal = effectiveRoomTotal + effectiveServiceTotal + effectiveLateFee;

  // Các khoản chờ Manager thao tác ngay (để gắn nút hành động trực tiếp trên thanh đầu trang & badge tab Folio)
  const reviewableDepositPayment = (booking?.payments || []).find(
    (p) =>
      p.paymentType === 'DEPOSIT' &&
      !isOnlinePaymentMethod(p.paymentMethod) &&
      p.status === 'PENDING' &&
      booking?.status === 'PENDING_APPROVAL'
  );
  const pendingRefundPayment = (booking?.payments || []).find(
    (p) => p.paymentType === 'REFUND' && p.status === 'PENDING'
  );
  const folioPendingCount = (reviewableDepositPayment ? 1 : 0) + (pendingRefundPayment ? 1 : 0);
  const canRecordDirectDeposit = Boolean(
    booking?.source === 'MANAGER' &&
    booking?.status === 'PENDING_DEPOSIT' &&
    remainingDepositAmount > 0
  );
  const canManageServices = Boolean(
    booking && !['CANCELLED', 'CHECKED_OUT', 'EXPIRED'].includes(booking.status)
  );

  const now = nowDate;
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const currentDateTimeStr = `${todayStr}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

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

  const openDirectDepositModal = () => {
    setDirectDepositAmount(String(remainingDepositAmount));
    setDirectDepositMethod('CASH');
    setDirectDepositRefCode('');
    setDirectDepositNote('');
    setDirectDepositError('');
    setIsDirectDepositOpen(true);
  };

  const openReviewDepositModal = (payment) => {
    if (!payment) return;
    setDepositReviewError('');
    setDepositReviewReason('');
    setReviewingDeposit(payment);
  };

  const openConfirmRefundModal = (payment) => {
    if (!payment) return;
    setRefundReferenceCode(payment.referenceCode || '');
    setRefundNote('');
    setRefundFallbackMethod('BANK_TRANSFER');
    setRefundConfirmError('');
    setConfirmingRefund(payment);
  };

  const openCancelBookingModal = () => {
    setCancelError('');
    setSelectedCancelReason('');
    setOtherCancelReason('');
    setCancelBankName('');
    setCancelBankAccountNumber('');
    setCancelBankAccountHolder('');
    setIsCancelOpen(true);
  };

  const folioTabs = [
    {
      id: 'overview',
      label: 'Tổng quan & Phòng',
      icon: DoorOpen,
      badge: booking.rooms?.length || 0,
      badgeTone: 'neutral',
    },
    {
      id: 'services',
      label: 'Dịch vụ',
      icon: Sparkles,
      badge: activeServicesCount > 0 ? activeServicesCount : allServices.length,
      badgeTone: registeredServices.length > 0 ? 'info' : 'neutral',
    },
    {
      id: 'folio',
      label: 'Thanh toán & Công nợ',
      icon: Wallet,
      badge: folioPendingCount > 0 ? folioPendingCount : null,
      badgeTone: 'urgent',
    },
    {
      id: 'policies',
      label: 'Chính sách áp dụng',
      icon: ShieldCheck,
      badge: null,
      badgeTone: 'neutral',
    },
  ];

  return (
    <div className="w-full space-y-5 pb-12">
      {/* Thanh điều hướng & thao tác nhanh gọn đầu trang theo trạng thái đơn */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Link
          to="/manager/bookings"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-muted)] hover:text-[var(--color-ink)] transition-colors self-start"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Danh sách đơn đặt phòng</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {/* Hành động chính theo đúng trạng thái đơn */}
          {booking.status === 'PENDING_DEPOSIT' && canRecordDirectDeposit && (
            <button
              type="button"
              onClick={openDirectDepositModal}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors shadow-xs cursor-pointer"
            >
              <CreditCard className="h-4 w-4" />
              <span>Ghi nhận đặt cọc</span>
            </button>
          )}

          {booking.status === 'PENDING_APPROVAL' && (
            <button
              type="button"
              onClick={() => {
                if (reviewableDepositPayment) {
                  openReviewDepositModal(reviewableDepositPayment);
                } else {
                  setActiveTab('folio');
                }
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors shadow-xs cursor-pointer"
            >
              <UserCheck className="h-4 w-4" />
              <span>Đối chiếu & Duyệt cọc</span>
            </button>
          )}

          {booking.status === 'CONFIRMED' && (
            canCheckIn ? (
              <button
                type="button"
                onClick={handleOpenCheckInModal}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors shadow-xs cursor-pointer"
              >
                <LogIn className="h-4 w-4" />
                <span>{isLateCheckIn ? 'Nhận phòng (muộn)' : 'Nhận phòng'}</span>
              </button>
            ) : isCheckInTooEarly ? (
              <div
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-3.5 text-xs font-semibold text-[var(--color-body)]"
                title={
                  isBeforeCheckInDate
                    ? `Chưa đến ngày nhận phòng (từ ${CHECK_IN_TIME} ngày ${formatDate(booking.checkInDate)})`
                    : `Chưa đến giờ nhận phòng hôm nay (từ ${CHECK_IN_TIME})`
                }
              >
                <Clock className="h-4 w-4 text-[var(--color-muted)] shrink-0" />
                <span>
                  {isBeforeCheckInDate
                    ? `Nhận phòng từ ${CHECK_IN_TIME} · ${formatDate(booking.checkInDate)}`
                    : `Chờ giờ nhận phòng (${CHECK_IN_TIME})`}
                </span>
              </div>
            ) : isCheckInExpired ? (
              <div
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-3.5 text-xs font-semibold text-[var(--color-danger)]"
                title={`Đã kết thúc kỳ lưu trú (ngày trả phòng: ${formatDate(booking.checkOutDate)})`}
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Đã kết thúc kỳ lưu trú</span>
              </div>
            ) : null
          )}

          {booking.status === 'CHECKED_IN' && canCheckOut && (
            <Link
              to={`/manager/bookings/${booking.id}/check-out`}
              state={{ booking }}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-white transition-colors shadow-xs ${
                isCheckOutExpired
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              <LogOut className="h-4 w-4" />
              <span>{isCheckOutExpired ? 'Trả phòng (muộn)' : 'Trả phòng & Quyết toán'}</span>
            </Link>
          )}

          {booking.status === 'CHECKED_IN' && (
            <>
              <button
                type="button"
                onClick={() => setExtendModalOpen(true)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4 text-[var(--color-muted)]" />
                <span>Gia hạn</span>
              </button>
              <button
                type="button"
                onClick={handleOpenBookServiceModal}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[var(--color-primary)]" />
                <span>Đặt dịch vụ</span>
              </button>
            </>
          )}

          {booking.status === 'CANCELLED' && pendingRefundPayment && (
            <button
              type="button"
              onClick={() => openConfirmRefundModal(pendingRefundPayment)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-danger)] px-4 text-sm font-semibold text-white hover:brightness-95 transition-all shadow-xs cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Xác nhận hoàn tiền</span>
            </button>
          )}

          {/* Hành động thứ cấp: Điều chỉnh / Hủy */}
          {canAdjustBooking && (
            <Link
              to={`/manager/bookings/${booking.id}/adjust`}
              state={{ booking }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors"
              title="Điều chỉnh thời gian, số khách hoặc phòng đặt"
            >
              <Edit3 className="h-4 w-4 text-[var(--color-muted)]" />
              <span>Điều chỉnh</span>
            </Link>
          )}

          {(booking.status === 'PENDING_DEPOSIT' || booking.status === 'CONFIRMED') && (
            <button
              type="button"
              onClick={openCancelBookingModal}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-danger)]/30 bg-white px-3.5 text-sm font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] transition-colors cursor-pointer"
            >
              <XCircle className="h-4 w-4" />
              <span>Hủy đơn</span>
            </button>
          )}

          {/* Nút In hóa đơn / Phiếu quyết toán A4 & A5 */}
          <button
            type="button"
            onClick={() => setInvoiceModalOpen(true)}
            className={
              booking.status === 'CHECKED_OUT'
                ? 'inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] shadow-xs transition-colors cursor-pointer'
                : 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors cursor-pointer'
            }
            title="Xem trước và in hóa đơn / phiếu quyết toán khổ A4"
          >
            <Printer className={`h-4 w-4 ${booking.status === 'CHECKED_OUT' ? 'text-white' : 'text-[var(--color-muted)]'}`} />
            <span>{booking.status === 'CHECKED_OUT' ? 'In hóa đơn / Quyết toán' : 'In phiếu'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setReloadKey((k) => k + 1);
            }}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border)] bg-white text-[var(--color-muted)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
            title="Làm mới dữ liệu"
            aria-label="Làm mới dữ liệu"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Header Folio gọn (Thông tin nhận diện đơn + 4 chỉ số công nợ nhanh) */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-[var(--shadow-1)] space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between border-b border-[var(--color-border)] pb-4">
          <div className="space-y-2 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-mono text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                #{booking.code}
              </h1>

              <button
                type="button"
                onClick={() => handleCopy(booking.code, 'code')}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-surface-soft)] border border-[var(--color-border)] px-2.5 py-1 text-xs font-semibold text-[var(--color-body)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                title="Sao chép mã đơn"
              >
                {copiedKey === 'code' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
                    <span className="text-[var(--color-success)]">Đã chép</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-[var(--color-muted)]" />
                    <span>Chép mã</span>
                  </>
                )}
              </button>

              <StatusBadge type="booking" status={booking.status} />

              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-border)] px-2.5 py-1 text-xs font-medium text-[var(--color-body)]">
                <Tag className="h-3 w-3 text-[var(--color-muted)]" />
                <span>{booking.source === 'MANAGER' ? 'Quản lý đặt hộ' : 'Khách tự đặt'}</span>
              </span>

              {booking.status === 'PENDING_DEPOSIT' && booking.holdExpiresAt && (
                <HoldCountdown expiresAt={booking.holdExpiresAt} variant="pill" />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--color-muted)]">
              <span>
                Khách: <strong className="font-semibold text-[var(--color-ink)]">{booking.contactName}</strong>
              </span>
              <a
                href={`tel:${booking.contactPhone}`}
                className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-[var(--color-primary)] hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                <span>{booking.contactPhone}</span>
              </a>
              <span className="hidden sm:inline text-[var(--color-border-strong)]">·</span>
              <span>
                Cơ sở: <strong className="font-semibold text-[var(--color-ink)]">{booking.homestayName || `Homestay #${booking.homestayId}`}</strong>
              </span>
            </div>
          </div>

          <div className="text-left sm:text-right text-xs sm:text-sm text-[var(--color-muted)] shrink-0 space-y-0.5">
            <div className="tabular-nums">Tạo lúc {formatDateTime(booking.createdAt)}</div>
            {booking.rooms?.length > 0 && (
              <div className="font-medium text-[var(--color-body)] truncate max-w-xs">
                {booking.rooms.map((r) => r.roomName || `Phòng #${r.roomId}`).join(', ')}
              </div>
            )}
          </div>
        </div>

        {/* 4 thẻ KPI Folio đồng bộ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-xl bg-[var(--color-surface-soft)]/70 border border-[var(--color-border)] px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Lịch trình lưu trú</span>
            <strong className="text-lg sm:text-xl font-bold tracking-tight text-[var(--color-ink)] block mt-1">
              {nights} đêm
            </strong>
            <span className="text-xs sm:text-sm tabular-nums text-[var(--color-body)] block mt-0.5">
              {formatDate(booking.checkInDate)} → {formatDate(booking.checkOutDate)}
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)]/70 border border-[var(--color-border)] px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Khách & Phòng</span>
            <strong className="text-lg sm:text-xl font-bold tracking-tight text-[var(--color-ink)] block mt-1">
              {booking.guestCount} khách · {booking.rooms?.length || 0} phòng
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-body)] block mt-0.5">
              {activeServicesCount > 0 ? `${activeServicesCount} dịch vụ đi kèm` : 'Chưa kèm dịch vụ'}
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)]/70 border border-[var(--color-border)] px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Tổng hóa đơn (Folio)</span>
            <strong className="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[var(--color-ink)] block mt-1">
              {formatVnd(effectiveGrandTotal)}
            </strong>
            <span className="text-xs sm:text-sm text-[var(--color-body)] block mt-0.5">
              Cọc quy định:{' '}
              <strong className="font-semibold tabular-nums text-[var(--color-primary)]">
                {formatVnd(booking.depositAmount)}
              </strong>
            </span>
          </div>

          <div className="rounded-xl bg-[var(--color-surface-soft)]/70 border border-[var(--color-border)] px-4 py-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">
              {balance?.refundPendingAmount > 0 ? 'Tiền hoàn chờ chi' : 'Còn phải thu'}
            </span>
            {balance?.refundPendingAmount > 0 ? (
              <strong className="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[var(--color-danger)] block mt-1">
                {formatVnd(balance.refundPendingAmount)}
              </strong>
            ) : booking.status === 'CANCELLED' || booking.status === 'EXPIRED' ? (
              <strong className="text-lg sm:text-xl font-bold tracking-tight tabular-nums text-[var(--color-muted)] block mt-1">
                0 ₫
              </strong>
            ) : (
              <strong
                className={`text-lg sm:text-xl font-bold tracking-tight tabular-nums block mt-1 ${effectiveOutstandingAmount > 0
                    ? 'text-[var(--color-warning)]'
                    : 'text-[var(--color-success)]'
                  }`}
              >
                {effectiveOutstandingAmount > 0 ? formatVnd(effectiveOutstandingAmount) : '0 ₫ · Đủ'}
              </strong>
            )}
            <span className="text-xs sm:text-sm text-[var(--color-body)] block mt-0.5">
              Đã thu:{' '}
              <strong className="font-semibold tabular-nums text-[var(--color-success)]">
                {formatVnd(effectivePaidAmount)}
              </strong>
            </span>
          </div>
        </div>

        {/* Dải thông báo nghiệp vụ gọn (dùng màu token mềm, chỉ hiện khi cần xử lý ngay) */}
        {reviewableDepositPayment && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-primary)]/20 bg-[var(--color-primary-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
            <div className="flex items-center gap-2.5">
              <UserCheck className="h-4.5 w-4.5 text-[var(--color-primary)] shrink-0" />
              <span>
                Khách đã gửi chứng từ chuyển khoản cọc{' '}
                <strong className="font-bold tabular-nums">
                  {formatVnd(reviewableDepositPayment.amount)}
                </strong>{' '}
                — đang chờ đối chiếu để xác nhận đơn.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openReviewDepositModal(reviewableDepositPayment)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] cursor-pointer shrink-0"
            >
              <span>Đối chiếu ngay</span>
            </button>
          </div>
        )}

        {booking.status === 'CHECKED_IN' && isCheckOutExpired && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-warning)]/25 bg-[var(--color-warning-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4.5 w-4.5 text-[var(--color-warning)] shrink-0" />
              <span>
                Đã quá hạn trả phòng (<strong>{effectivePolicy.checkOutDeadline || CHECK_OUT_DEADLINE}</strong> ngày{' '}
                <strong>{formatDate(booking.checkOutDate)}</strong>). Tiến hành Check-out để quyết toán và giải phóng phòng.
              </span>
            </div>
            {canCheckOut && (
              <Link
                to={`/manager/bookings/${booking.id}/check-out`}
                state={{ booking }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-amber-700 transition-colors shrink-0"
              >
                <LogOut className="h-4 w-4" />
                <span>Trả phòng (muộn)</span>
              </Link>
            )}
          </div>
        )}

        {pendingRefundPayment && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="h-4.5 w-4.5 text-[var(--color-danger)] shrink-0" />
              <span>
                Có khoản hoàn tiền{' '}
                <strong className="font-bold tabular-nums text-[var(--color-danger)]">
                  {formatVnd(pendingRefundPayment.amount)}
                </strong>{' '}
                đang chờ xác nhận đã chi trả cho khách.
              </span>
            </div>
            <button
              type="button"
              onClick={() => openConfirmRefundModal(pendingRefundPayment)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-danger)] px-3.5 text-xs sm:text-sm font-semibold text-white hover:brightness-95 cursor-pointer shrink-0"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Xác nhận hoàn tiền</span>
            </button>
          </div>
        )}

        {booking.status === 'CONFIRMED' && canCheckIn && isLateCheckIn && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-success)]/25 bg-[var(--color-success-soft)] px-4 py-3 text-sm text-[var(--color-ink)]">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4.5 w-4.5 text-[var(--color-success)] shrink-0" />
              <span>
                Khách nhận phòng muộn hơn ngày bắt đầu ({formatDate(booking.checkInDate)}) — tiền phòng vẫn tính trọn gói{' '}
                <strong>{nights} đêm</strong> theo cam kết giữ phòng.
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenCheckInModal}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer shrink-0"
            >
              <LogIn className="h-4 w-4" />
              <span>Nhận phòng ngay</span>
            </button>
          </div>
        )}
      </div>

      {/* Thanh chuyển 4 tab Folio gọn */}
      <div
        role="tablist"
        aria-label="Các mục chi tiết đơn đặt phòng"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-1)] scrollbar-none"
      >
        {folioTabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer ${isActive
                  ? 'bg-[var(--color-ink)] text-white shadow-xs'
                  : 'text-[var(--color-body)] hover:bg-[var(--color-surface-soft)] hover:text-[var(--color-ink)]'
                }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-white' : 'text-[var(--color-muted)]'}`} />
              <span>{tab.label}</span>
              {tab.badge !== null && tab.badge > 0 && (
                <span
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums ${tab.badgeTone === 'urgent'
                      ? isActive
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                      : tab.badgeTone === 'info'
                        ? isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--color-teal-soft)] text-[var(--color-teal)]'
                        : isActive
                          ? 'bg-white/20 text-white'
                          : 'bg-[var(--color-surface-soft)] text-[var(--color-ink)]'
                    }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Nội dung của tab đang chọn */}
      <BookingFolioTabContent
        activeTab={activeTab}
        booking={booking}
        balance={balance}
        nights={nights}
        effectivePolicy={effectivePolicy}
        effectiveRoomTotal={effectiveRoomTotal}
        effectiveServiceTotal={effectiveServiceTotal}
        effectiveLateFee={effectiveLateFee}
        effectiveGrandTotal={effectiveGrandTotal}
        effectivePaidAmount={effectivePaidAmount}
        effectiveRefundedAmount={effectiveRefundedAmount}
        effectiveOutstandingAmount={effectiveOutstandingAmount}
        allServices={allServices}
        registeredServices={registeredServices}
        usedServices={usedServices}
        cancelledServices={cancelledServices}
        totalServicesPrice={totalServicesPrice}
        canManageServices={canManageServices}
        canRecordDirectDeposit={canRecordDirectDeposit}
        onlineDepositMethod={onlineDepositMethod}
        copiedKey={copiedKey}
        copiedPaymentId={copiedPaymentId}
        onCopy={handleCopy}
        onCopyPaymentAccount={(paymentId, accNumber) => {
          navigator.clipboard?.writeText(accNumber);
          setCopiedPaymentId(paymentId);
          setTimeout(() => setCopiedPaymentId(null), 2000);
        }}
        onOpenBookService={handleOpenBookServiceModal}
        onRequestCancelService={(svcId) => {
          setCancelServiceId(svcId);
          setCancelServiceError('');
        }}
        onOpenDirectDeposit={openDirectDepositModal}
        onOpenReviewDeposit={openReviewDepositModal}
        onOpenConfirmRefund={openConfirmRefundModal}
        formatPaymentMethodLabel={formatPaymentMethodLabel}
        isOnlinePaymentMethod={isOnlinePaymentMethod}
        formatLateCheckoutRuleLine={formatLateCheckoutRuleLine}
        formatRefundRuleLine={formatRefundRuleLine}
      />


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
                          className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-colors ${checked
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

      <BookingFolioInvoiceModal
        open={invoiceModalOpen}
        onClose={() => setInvoiceModalOpen(false)}
        booking={booking}
        balance={balance}
        homestay={homestayFromContext}
        effectivePolicy={effectivePolicy}
      />

    </div>
  );
}
