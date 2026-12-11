import React from 'react';
import {
  Ban,
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  DoorOpen,
  FileCheck2,
  Hourglass,
} from 'lucide-react';
import { formatDateTime, formatVnd } from '../../../lib/format';

const STEPS = [
  { key: 'CREATED', label: 'Tạo đơn', icon: FileCheck2 },
  { key: 'DEPOSIT', label: 'Đặt cọc', icon: CreditCard },
  { key: 'CONFIRMED', label: 'Xác nhận', icon: CalendarCheck },
  { key: 'CHECKED_IN', label: 'Nhận phòng', icon: DoorOpen },
  { key: 'CHECKED_OUT', label: 'Hoàn tất', icon: CheckCircle2 },
];

function getStepperMeta(status) {
  switch (status) {
    case 'PENDING_DEPOSIT':
      return {
        completedUpTo: 0,
        activeIndex: 1,
        waitingApproval: false,
        hintLabel: 'Bước tiếp theo',
        hintText: 'Hoàn tất thanh toán đặt cọc qua VNPay (xác nhận ngay) hoặc chuyển khoản ngân hàng trước khi hết hạn giữ chỗ.',
      };
    case 'PENDING_APPROVAL':
      return {
        completedUpTo: 0,
        activeIndex: 1,
        waitingApproval: true,
        hintLabel: 'Đang xử lý',
        hintText: 'Đã gửi chứng từ cọc — quản lý cơ sở đang đối soát giao dịch và sẽ sớm xác nhận đơn cho bạn.',
      };
    case 'CONFIRMED':
      return {
        completedUpTo: 2,
        activeIndex: 3,
        waitingApproval: false,
        hintLabel: 'Sẵn sàng nhận phòng',
        hintText: 'Đơn đã được xác nhận! Bạn chỉ cần xuất trình mã đặt phòng khi đến nhận phòng tại cơ sở.',
      };
    case 'CHECKED_IN':
      return {
        completedUpTo: 3,
        activeIndex: 4,
        waitingApproval: false,
        hintLabel: 'Đang lưu trú',
        hintText: 'Chúc bạn kỳ nghỉ thật thoải mái! Bạn có thể đăng ký thêm dịch vụ ngay trên trang đơn đặt phòng này và thanh toán quyết toán khi trả phòng.',
      };
    case 'CHECKED_OUT':
      return {
        completedUpTo: 4,
        activeIndex: -1,
        waitingApproval: false,
        hintLabel: 'Hoàn tất',
        hintText: 'Chuyến đi đã hoàn tất và quyết toán xong. Cảm ơn bạn đã lưu trú cùng hệ thống Homestay!',
      };
    default:
      return null;
  }
}

function buildTerminalSummary(booking) {
  const payments = Array.isArray(booking.payments) ? booking.payments : [];
  const hasConfirmedDeposit = payments.some(
    (p) => p.paymentType === 'DEPOSIT' && p.status === 'CONFIRMED'
  );
  const refundPayments = payments.filter((p) => p.paymentType === 'REFUND');
  const confirmedRefund = refundPayments
    .filter((p) => p.status === 'CONFIRMED')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  const pendingRefund = refundPayments
    .filter((p) => p.status === 'PENDING')
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  if (booking.status === 'EXPIRED') {
    const steps = [
      { key: 'CREATED', label: 'Tạo đơn', state: 'done', icon: FileCheck2 },
      { key: 'DEPOSIT', label: 'Đặt cọc', state: 'skipped', icon: CreditCard },
      { key: 'EXPIRED', label: 'Hết hạn giữ phòng', state: 'muted', icon: Clock },
    ];
    let hintText = 'Đơn đã quá thời hạn đặt cọc giữ phòng. Bạn có thể tạo đơn đặt phòng mới nếu vẫn có nhu cầu.';
    if (pendingRefund > 0) {
      hintText = `Đơn hết hạn giữ chỗ. Đang có khoản hoàn ${formatVnd(pendingRefund)} chờ homestay xử lý.`;
    } else if (confirmedRefund > 0) {
      hintText = `Đơn hết hạn giữ chỗ. Homestay đã hoàn lại ${formatVnd(confirmedRefund)}.`;
    } else if (booking.holdExpiresAt) {
      hintText = `Hết hạn đặt cọc lúc ${formatDateTime(booking.holdExpiresAt)}. Phòng đã được mở lại cho các lượt đặt khác.`;
    }
    return { steps, hintLabel: 'Hết hạn', hintText };
  }

  // CANCELLED
  const steps = [
    { key: 'CREATED', label: 'Tạo đơn', state: 'done', icon: FileCheck2 },
    ...(hasConfirmedDeposit
      ? [{ key: 'DEPOSIT', label: 'Đã đặt cọc', state: 'done', icon: CreditCard }]
      : []),
    { key: 'CANCELLED', label: 'Đã hủy', state: 'cancelled', icon: Ban },
  ];

  let hintText = 'Đơn không phát sinh khoản hoàn cọc.';
  if (confirmedRefund > 0 && pendingRefund === 0) {
    hintText = `Homestay đã hoàn lại ${formatVnd(confirmedRefund)} tiền cọc. Bạn có thể xem biên nhận ở mục Lịch sử thanh toán.`;
  } else if (pendingRefund > 0) {
    hintText = `Đang chờ homestay xử lý hoàn cọc ${formatVnd(pendingRefund)} theo chính sách áp dụng.`;
  } else if (hasConfirmedDeposit) {
    hintText = 'Theo chính sách hoàn hủy tại thời điểm hủy, đơn này không có khoản hoàn cọc.';
  } else {
    hintText = 'Đơn được hủy trước khi thanh toán đặt cọc.';
  }

  return { steps, hintLabel: 'Đã hủy', hintText };
}

/**
 * Thanh tiến trình vòng đời đơn đặt phòng giúp khách hàng nhận biết trạng thái hiện tại gọn gàng, đồng bộ.
 */
export default function BookingStatusStepper({ booking }) {
  if (!booking?.status) return null;

  if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') {
    const { steps, hintLabel, hintText } = buildTerminalSummary(booking);
    return (
      <section
        aria-label="Tiến trình đơn đặt phòng"
        className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)] sm:p-5"
      >
        <ol
          className={`grid gap-2 ${
            steps.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {steps.map((step, index) => {
            const Icon = step.icon;
            const isDone = step.state === 'done';
            const isCancelled = step.state === 'cancelled';

            return (
              <li key={step.key} className="relative flex flex-col items-center text-center">
                {index > 0 && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-[-50%] top-4.5 h-0.5 w-full -translate-y-1/2 ${
                      isCancelled ? 'bg-rose-200' : isDone ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border)]'
                    }`}
                  />
                )}
                <span
                  className={`relative z-10 grid h-9 w-9 place-items-center rounded-full border-2 ${
                    isDone
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                      : isCancelled
                        ? 'border-rose-500 bg-rose-50 text-rose-600'
                        : 'border-[var(--color-border-strong)] bg-[var(--color-surface-soft)] text-[var(--color-muted)]'
                  }`}
                >
                  {isDone ? (
                    <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
                <span
                  className={`mt-2 text-[11px] leading-tight sm:text-xs ${
                    isCancelled
                      ? 'font-bold text-rose-700'
                      : isDone
                        ? 'font-bold text-[var(--color-ink)]'
                        : 'font-medium text-[var(--color-muted)]'
                  }`}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ol>

        <p className="mt-4 rounded-xl bg-[var(--color-surface-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-body)]">
          <strong className="text-[var(--color-ink)]">{hintLabel}: </strong>
          {hintText}
        </p>
      </section>
    );
  }

  const meta = getStepperMeta(booking.status);
  if (!meta) return null;

  return (
    <section
      aria-label="Tiến trình đơn đặt phòng"
      className="rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-[var(--shadow-1)] sm:p-5"
    >
      <ol className="grid grid-cols-5 gap-1 sm:gap-2">
        {STEPS.map((step, index) => {
          const isCompleted = index <= meta.completedUpTo;
          const isCurrent = index === meta.activeIndex;
          const isWaitingApprovalStep = isCurrent && meta.waitingApproval;
          const Icon = step.icon;

          return (
            <li key={step.key} className="relative flex flex-col items-center text-center">
              {/* Đường nối ngang tới bước trước */}
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-[-50%] top-4.5 h-0.5 w-full -translate-y-1/2 ${
                    index <= meta.completedUpTo || isCurrent
                      ? 'bg-[var(--color-primary)]'
                      : 'bg-[var(--color-border)]'
                  }`}
                />
              )}

              <span
                className={`relative z-10 grid h-9 w-9 place-items-center rounded-full border-2 transition-colors ${
                  isCompleted
                    ? 'border-[var(--color-primary)] bg-[var(--color-primary)] text-white'
                    : isWaitingApprovalStep
                      ? 'border-sky-600 bg-sky-50 text-sky-700'
                      : isCurrent
                        ? 'border-[var(--color-primary)] bg-[var(--color-primary-soft)] text-[var(--color-primary)]'
                        : 'border-[var(--color-border)] bg-white text-[var(--color-muted)]'
                }`}
              >
                {isCompleted ? (
                  <Check className="h-4 w-4 stroke-[2.75]" aria-hidden="true" />
                ) : isWaitingApprovalStep ? (
                  <Hourglass className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Icon className="h-4 w-4" aria-hidden="true" />
                )}
              </span>

              <span
                className={`mt-2 text-[11px] leading-tight sm:text-xs ${
                  isCompleted || isCurrent
                    ? 'font-bold text-[var(--color-ink)]'
                    : 'font-medium text-[var(--color-muted)]'
                }`}
              >
                {isWaitingApprovalStep ? 'Chờ duyệt cọc' : step.label}
              </span>
            </li>
          );
        })}
      </ol>

      <p className="mt-4 rounded-xl bg-[var(--color-surface-soft)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-body)]">
        <strong className="text-[var(--color-ink)]">{meta.hintLabel}: </strong>
        {meta.hintText}
      </p>
    </section>
  );
}
