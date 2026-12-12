import React from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DoorOpen,
  FileText,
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
  Wallet,
  X,
} from 'lucide-react';
import HoldCountdown from '../../bookings/components/HoldCountdown';
import { fileUrl } from '../../../lib/api/client';
import { formatDate, formatDateTime, formatVnd } from '../../../lib/format';

const CARD_CLASS =
  'rounded-2xl border border-[var(--color-border)] bg-white p-5 sm:p-6 shadow-[var(--shadow-1)]';

/**
 * Nội dung 4 tab Folio của trang Chi tiết đơn đặt phòng (Manager):
 * - overview: Tổng quan & Phòng (phòng, bảng kê từng đêm, ghi chú, khách hàng, lịch sử vận hành)
 * - services: Dịch vụ (n) (đặt hộ, tổng hợp trạng thái, hủy dịch vụ, điều hướng chốt dịch vụ khi check-out)
 * - folio: Thanh toán & Công nợ (bảng kê Folio, chuyển khoản cọc, duyệt cọc, thu cọc trực tiếp, hoàn tiền, lịch sử giao dịch)
 * - policies: Chính sách áp dụng cho đơn
 */
export default function BookingFolioTabContent({
  activeTab,
  booking,
  balance,
  nights,
  effectivePolicy,
  effectiveRoomTotal,
  effectiveServiceTotal,
  effectiveLateFee,
  effectiveGrandTotal,
  effectivePaidAmount,
  effectiveRefundedAmount,
  effectiveOutstandingAmount,
  allServices,
  registeredServices,
  usedServices,
  cancelledServices,
  totalServicesPrice,
  canManageServices,
  canRecordDirectDeposit,
  onlineDepositMethod,
  copiedKey,
  copiedPaymentId,
  onCopy,
  onCopyPaymentAccount,
  onOpenBookService,
  onRequestCancelService,
  onOpenDirectDeposit,
  onOpenReviewDeposit,
  onOpenConfirmRefund,
  formatPaymentMethodLabel,
  isOnlinePaymentMethod,
  formatLateCheckoutRuleLine,
  formatRefundRuleLine,
}) {
  if (activeTab === 'overview') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Cột trái (8 cols): Danh sách phòng & Bảng kê từng đêm + Ghi chú */}
        <div className="xl:col-span-8 space-y-6">
          <section className={`${CARD_CLASS} space-y-5`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
              <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2">
                <DoorOpen className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
                <span>Phòng đặt ({booking.rooms?.length || 0}) & Bảng kê giá từng đêm</span>
              </h3>
              <span className="text-sm text-[var(--color-muted)]">
                Tổng tiền phòng:{' '}
                <strong className="font-bold tabular-nums text-[var(--color-ink)]">
                  {formatVnd(effectiveRoomTotal)}
                </strong>
              </span>
            </div>

            <div className="space-y-4">
              {booking.rooms && booking.rooms.length > 0 ? (
                booking.rooms.map((room) => {
                  const roomNights = Array.isArray(room.nights) ? room.nights : [];
                  const roomSubtotal = roomNights.reduce(
                    (sum, n) => sum + Number(n.nightlyPrice || 0),
                    0
                  );
                  return (
                    <div
                      key={room.roomId}
                      className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3.5 min-w-0">
                          {room.coverImageUrl ? (
                            <img
                              src={fileUrl(room.coverImageUrl)}
                              alt={room.roomName}
                              className="h-14 w-20 rounded-xl object-cover border border-[var(--color-border)] shrink-0"
                            />
                          ) : (
                            <div className="h-14 w-20 rounded-xl bg-white border border-[var(--color-border)] grid place-items-center shrink-0">
                              <DoorOpen className="h-5 w-5 text-[var(--color-muted)]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <h4 className="font-bold text-base text-[var(--color-ink)] truncate">
                              {room.roomName || room.name}
                            </h4>
                            <p className="text-xs sm:text-sm text-[var(--color-muted)] mt-0.5">
                              {room.roomTypeName ? `${room.roomTypeName} · ` : ''}
                              Tối đa{' '}
                              <span className="font-semibold text-[var(--color-ink)]">
                                {room.maxGuests || 2} khách
                              </span>
                              {roomNights.length > 0 && (
                                <>
                                  {' · '}
                                  <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                                    {formatVnd(roomSubtotal)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <Link
                          to={`/manager/rooms/${room.roomId}`}
                          className="text-xs sm:text-sm font-semibold text-[var(--color-primary)] hover:underline shrink-0"
                          target="_blank"
                          rel="noreferrer"
                        >
                          Xem chi tiết phòng →
                        </Link>
                      </div>

                      {roomNights.length > 0 && (
                        <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-[var(--color-surface-soft)] border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-muted)]">
                              <tr>
                                <th className="px-4 py-2.5">Đêm lưu trú</th>
                                <th className="px-4 py-2.5">Quy tắc giá áp dụng</th>
                                <th className="px-4 py-2.5 text-right">Giá đêm</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--color-border)]">
                              {roomNights.map((night, idx) => (
                                <tr
                                  key={`${room.roomId}-${night.stayDate || idx}`}
                                  className="hover:bg-[var(--color-surface-soft)]/50 transition-colors"
                                >
                                  <td className="px-4 py-3 font-medium tabular-nums text-[var(--color-ink)]">
                                    {formatDate(night.stayDate)}
                                  </td>
                                  <td className="px-4 py-3 text-[var(--color-body)]">
                                    <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] border border-[var(--color-border)]">
                                      <Tag className="h-3 w-3 text-[var(--color-muted)] shrink-0" />
                                      <span>{night.appliedRuleName || 'Giá cơ bản'}</span>
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right font-semibold tabular-nums text-[var(--color-ink)]">
                                    {formatVnd(night.nightlyPrice)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                            {roomNights.length > 1 && (
                              <tfoot className="bg-[var(--color-surface-soft)]/70 border-t border-[var(--color-border)] text-sm font-bold text-[var(--color-ink)]">
                                <tr>
                                  <td colSpan={2} className="px-4 py-2.5 text-xs font-semibold text-[var(--color-muted)]">
                                    Tạm tính phòng ({roomNights.length} đêm)
                                  </td>
                                  <td className="px-4 py-2.5 text-right tabular-nums">
                                    {formatVnd(roomSubtotal)}
                                  </td>
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                <p className="text-sm text-[var(--color-muted)] italic py-6 text-center">
                  Không tìm thấy chi tiết phòng cho đơn này.
                </p>
              )}
            </div>
          </section>

          {/* Ghi chú đơn đặt phòng */}
          {booking.note && (
            <section className="rounded-2xl border border-[var(--color-warning)]/25 bg-[var(--color-warning-soft)]/70 p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[var(--color-warning)]">
                <FileText className="h-4 w-4 shrink-0" />
                <span>Ghi chú đơn đặt phòng</span>
              </div>
              <p className="text-sm text-[var(--color-ink)] leading-relaxed whitespace-pre-line">
                “{booking.note}”
              </p>
            </section>
          )}
        </div>

        {/* Cột phải (4 cols): Thông tin khách hàng & Lịch sử vận hành */}
        <div className="xl:col-span-4 space-y-6">
          <section className={`${CARD_CLASS} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-3.5">
              <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2">
                <User className="h-4.5 w-4.5 text-[var(--color-primary)] shrink-0" />
                <span>Khách hàng & Liên hệ</span>
              </h3>
              {booking.customerId ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-success-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-success)]">
                  <UserCheck className="h-3.5 w-3.5" />
                  <span>Thành viên #{booking.customerId}</span>
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-border)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-muted)]">
                  Khách vãng lai
                </span>
              )}
            </div>

            <div className="space-y-3.5 text-sm">
              <div>
                <span className="block text-xs font-medium text-[var(--color-muted)]">Họ và tên khách liên hệ</span>
                <span className="mt-0.5 block font-bold text-base text-[var(--color-ink)]">
                  {booking.contactName}
                </span>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--color-muted)]">Số điện thoại</span>
                <div className="mt-0.5 flex items-center justify-between gap-2">
                  <a
                    href={`tel:${booking.contactPhone}`}
                    className="inline-flex items-center gap-1.5 font-semibold tabular-nums text-[var(--color-primary)] hover:underline"
                  >
                    <Phone className="h-4 w-4 shrink-0" />
                    <span>{booking.contactPhone}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => onCopy(booking.contactPhone, 'phone')}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-body)] hover:text-[var(--color-ink)] transition-colors cursor-pointer"
                  >
                    {copiedKey === 'phone' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--color-success)]" />
                        <span className="text-[var(--color-success)]">Đã chép</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Chép</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--color-muted)]">Email liên hệ</span>
                {booking.contactEmail ? (
                  <a
                    href={`mailto:${booking.contactEmail}`}
                    className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-body)] hover:text-[var(--color-primary)] hover:underline break-all"
                  >
                    <Mail className="h-4 w-4 shrink-0 text-[var(--color-muted)]" />
                    <span>{booking.contactEmail}</span>
                  </a>
                ) : (
                  <span className="mt-0.5 block text-sm text-[var(--color-muted)] italic">Không cung cấp</span>
                )}
              </div>

              <div className="border-t border-[var(--color-border)] pt-3">
                <span className="block text-xs font-medium text-[var(--color-muted)]">Người tạo đơn</span>
                <span className="mt-0.5 block text-sm font-semibold text-[var(--color-body)]">
                  {booking.createdByName || (booking.source === 'MANAGER' ? 'Quản lý cơ sở' : 'Khách hàng')}{' '}
                  <span className="font-normal text-[var(--color-muted)]">(#{booking.createdBy})</span>
                </span>
              </div>

              {booking.customerId &&
                (booking.customerFullName || booking.customerPhone || booking.customerEmail) && (
                  <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] p-3.5 text-xs sm:text-sm space-y-1.5">
                    <span className="font-semibold text-[var(--color-ink)] block">
                      Tài khoản hệ thống của khách
                    </span>
                    <div className="text-[var(--color-body)]">
                      Họ tên: <strong className="text-[var(--color-ink)]">{booking.customerFullName || '—'}</strong>
                    </div>
                    <div className="text-[var(--color-body)]">
                      SĐT: <strong className="tabular-nums text-[var(--color-ink)]">{booking.customerPhone || '—'}</strong>
                    </div>
                    <div className="text-[var(--color-body)] break-all">
                      Email: <strong className="text-[var(--color-ink)]">{booking.customerEmail || '—'}</strong>
                    </div>
                  </div>
                )}
            </div>
          </section>

          {/* Lịch sử vận hành & Phê duyệt */}
          <section className={`${CARD_CLASS} space-y-4`}>
            <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2 border-b border-[var(--color-border)] pb-3.5">
              <Clock className="h-4.5 w-4.5 text-[var(--color-primary)] shrink-0" />
              <span>Lịch sử vận hành & Phê duyệt</span>
            </h3>

            <ol className="relative border-l border-[var(--color-border)] ml-2 space-y-4 pl-4 text-sm">
              <li className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--color-muted)] ring-4 ring-white" />
                <span className="block text-xs font-medium text-[var(--color-muted)]">Khởi tạo đơn</span>
                <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                  {formatDateTime(booking.createdAt)}
                </span>
              </li>

              {booking.approvedAt && (
                <li className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--color-success)] ring-4 ring-white" />
                  <span className="block text-xs font-semibold text-[var(--color-success)]">
                    Duyệt cọc & Xác nhận
                  </span>
                  <span className="font-semibold text-[var(--color-ink)]">
                    {booking.approvedByName ||
                      (booking.approvedBy
                        ? `Quản lý #${booking.approvedBy}`
                        : onlineDepositMethod
                          ? `Cổng ${formatPaymentMethodLabel(onlineDepositMethod)} (tự động)`
                          : 'Cổng thanh toán (tự động)')}
                  </span>
                  <span className="block text-xs tabular-nums text-[var(--color-muted)] mt-0.5">
                    {formatDateTime(booking.approvedAt)}
                  </span>
                </li>
              )}

              {booking.cancelledAt && (
                <li className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--color-danger)] ring-4 ring-white" />
                  <span className="block text-xs font-semibold text-[var(--color-danger)]">Hủy đơn</span>
                  <span className="font-semibold text-[var(--color-ink)]">
                    {booking.cancelledByName || `Nhân sự #${booking.cancelledBy}`}
                  </span>
                  <span className="block text-xs tabular-nums text-[var(--color-muted)] mt-0.5">
                    {formatDateTime(booking.cancelledAt)}
                  </span>
                  {booking.cancelReason && (
                    <p className="mt-2 rounded-lg border border-[var(--color-danger)]/20 bg-[var(--color-danger-soft)] px-3 py-2 text-xs italic text-[var(--color-danger)]">
                      Lý do: “{booking.cancelReason}”
                    </p>
                  )}
                </li>
              )}

              <li className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--color-ink)] ring-4 ring-white" />
                <span className="block text-xs font-medium text-[var(--color-muted)]">Cập nhật gần nhất</span>
                <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                  {formatDateTime(booking.updatedAt)}
                </span>
              </li>
            </ol>
          </section>
        </div>
      </div>
    );
  }

  if (activeTab === 'services') {
    return (
      <section className={`${CARD_CLASS} space-y-5`}>
        {/* Header & Action */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
              <span>Dịch vụ đi kèm đơn đặt phòng</span>
            </h3>
            <p className="mt-1 text-sm text-[var(--color-muted)]">
              Đặt dịch vụ hộ khách, hủy dịch vụ chưa dùng hoặc chốt số lượng sử dụng thực tế khi Check-out.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {booking.status === 'CHECKED_IN' && registeredServices.length > 0 && (
              <Link
                to={`/manager/bookings/${booking.id}/check-out`}
                state={{ booking }}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white px-3.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-soft)] transition-colors"
              >
                <LogOut className="h-4 w-4 text-[var(--color-muted)]" />
                <span>Chốt dịch vụ khi Check-out ({registeredServices.length})</span>
              </Link>
            )}
            {canManageServices && (
              <button
                type="button"
                onClick={onOpenBookService}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Đặt dịch vụ hộ khách</span>
              </button>
            )}
          </div>
        </div>

        {/* Service KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Đã đăng ký (chờ chốt)</span>
            <strong className="mt-1 block text-xl font-bold tabular-nums text-[var(--color-teal)]">
              {registeredServices.length}
            </strong>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Đã sử dụng</span>
            <strong className="mt-1 block text-xl font-bold tabular-nums text-[var(--color-success)]">
              {usedServices.length}
            </strong>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Đã hủy</span>
            <strong className="mt-1 block text-xl font-bold tabular-nums text-[var(--color-muted)]">
              {cancelledServices.length}
            </strong>
          </div>
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-3.5">
            <span className="text-xs font-medium text-[var(--color-muted)] block">Tổng tiền dịch vụ</span>
            <strong className="mt-1 block text-xl font-bold tabular-nums text-[var(--color-ink)]">
              {formatVnd(totalServicesPrice)}
            </strong>
          </div>
        </div>

        {/* Service Table */}
        {allServices.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-[var(--color-border)] bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-[var(--color-surface-soft)] border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-muted)]">
                  <tr>
                    <th className="px-4 py-3">Dịch vụ</th>
                    <th className="px-4 py-3 whitespace-nowrap">Phòng phục vụ</th>
                    <th className="px-4 py-3 whitespace-nowrap">Ngày phục vụ</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">Số lượng</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Đơn giá</th>
                    <th className="px-4 py-3 text-right whitespace-nowrap">Thành tiền</th>
                    <th className="px-4 py-3 text-center whitespace-nowrap">Trạng thái</th>
                    {canManageServices && (
                      <th className="px-4 py-3 text-center whitespace-nowrap">Thao tác</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {allServices.map((svc) => (
                    <tr key={svc.id} className="hover:bg-[var(--color-surface-soft)]/50 transition-colors">
                      <td className="px-4 py-3 text-[var(--color-ink)]">
                        <div className="font-semibold">{svc.serviceName}</div>
                        {svc.note && (
                          <div className="mt-0.5 text-xs text-[var(--color-muted)] italic">
                            Ghi chú: {svc.note}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-surface-soft)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] border border-[var(--color-border)]">
                          <DoorOpen className="h-3.5 w-3.5 text-[var(--color-muted)] shrink-0" />
                          <span>{svc.roomName || `Phòng #${svc.roomId}`}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-[var(--color-body)] whitespace-nowrap">
                        {svc.serviceDate ? formatDate(svc.serviceDate) : 'Trong kỳ lưu trú'}
                      </td>
                      <td className="px-4 py-3 text-center font-semibold tabular-nums text-[var(--color-ink)] whitespace-nowrap">
                        {svc.quantity} {svc.unit || ''}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-[var(--color-muted)] whitespace-nowrap">
                        {formatVnd(svc.unitPrice)}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-[var(--color-ink)] whitespace-nowrap">
                        {formatVnd(svc.totalPrice)}
                      </td>
                      <td className="px-4 py-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                            svc.status === 'USED'
                              ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                              : svc.status === 'CANCELLED'
                                ? 'bg-[var(--color-surface-soft)] text-[var(--color-muted)] line-through'
                                : 'bg-[var(--color-teal-soft)] text-[var(--color-teal)]'
                          }`}
                        >
                          {svc.status === 'USED'
                            ? 'Đã sử dụng'
                            : svc.status === 'CANCELLED'
                              ? 'Đã hủy'
                              : 'Đã đăng ký'}
                        </span>
                      </td>
                      {canManageServices && (
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          {svc.status === 'REGISTERED' ? (
                            <button
                              type="button"
                              onClick={() => onRequestCancelService(svc.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[var(--color-danger)]/30 text-[var(--color-danger)] bg-white hover:bg-[var(--color-danger-soft)] transition-colors cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Hủy</span>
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
          <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 py-10 px-6 text-center space-y-3">
            <Sparkles className="mx-auto h-8 w-8 text-[var(--color-muted)]/60" />
            <div>
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Chưa có dịch vụ bổ sung nào trên đơn này
              </p>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Bạn có thể đặt thêm dịch vụ ăn uống, thuê xe, BBQ... hộ khách ngay tại đây.
              </p>
            </div>
            {canManageServices && (
              <button
                type="button"
                onClick={onOpenBookService}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Đặt dịch vụ hộ khách</span>
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  if (activeTab === 'folio') {
    return (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Cột trái (5 cols): Bảng kê công nợ Folio + Hạn giữ cọc + Thông tin CK */}
        <div className="xl:col-span-5 space-y-6">
          <section className={`${CARD_CLASS} space-y-4`}>
            <div className="border-b border-[var(--color-border)] pb-3.5">
              <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2">
                <Wallet className="h-4.5 w-4.5 text-[var(--color-primary)] shrink-0" />
                <span>Bảng kê công nợ (Folio)</span>
              </h3>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between text-[var(--color-body)]">
                <span>Tiền phòng ({nights} đêm)</span>
                <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                  {formatVnd(effectiveRoomTotal)}
                </span>
              </div>

              {effectiveServiceTotal > 0 && (
                <div className="flex items-center justify-between text-[var(--color-body)]">
                  <span>
                    Tiền dịch vụ ({booking.status === 'CHECKED_OUT' ? 'đã dùng' : 'đã đăng ký / dùng'})
                  </span>
                  <span className="font-semibold tabular-nums text-[var(--color-ink)]">
                    {formatVnd(effectiveServiceTotal)}
                  </span>
                </div>
              )}

              {effectiveLateFee > 0 && (
                <div className="flex items-center justify-between text-[var(--color-warning)]">
                  <span className="font-medium">Phụ thu trả phòng muộn</span>
                  <span className="font-semibold tabular-nums">{formatVnd(effectiveLateFee)}</span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-dashed border-[var(--color-border)] pt-3 font-bold text-[var(--color-ink)]">
                <span>Tổng phát sinh</span>
                <span className="tabular-nums text-base">{formatVnd(effectiveGrandTotal)}</span>
              </div>

              {(booking.status === 'PENDING_DEPOSIT' || booking.status === 'PENDING_APPROVAL') && (
                <div className="flex items-center justify-between text-[var(--color-body)]">
                  <span>Tiền cọc quy định ({effectivePolicy.depositPercent}%)</span>
                  <span className="font-semibold tabular-nums text-[var(--color-primary)]">
                    {formatVnd(booking.depositAmount)}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between text-[var(--color-body)]">
                <span>Đã thanh toán</span>
                <span className="font-semibold tabular-nums text-[var(--color-success)]">
                  {formatVnd(effectivePaidAmount)}
                </span>
              </div>

              {effectiveRefundedAmount > 0 && (
                <div className="flex items-center justify-between text-[var(--color-danger)]">
                  <span>Đã hoàn tiền</span>
                  <span className="font-semibold tabular-nums">
                    −{formatVnd(effectiveRefundedAmount)}
                  </span>
                </div>
              )}

              <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-4 py-3 flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--color-ink)]">Còn phải thanh toán</span>
                {booking.status === 'CANCELLED' || booking.status === 'EXPIRED' ? (
                  <span className="text-sm font-semibold text-[var(--color-muted)]">
                    0 ₫ (Đơn đã {booking.status === 'CANCELLED' ? 'hủy' : 'hết hạn'})
                  </span>
                ) : (
                  <span
                    className={`font-bold text-lg tabular-nums ${
                      effectiveOutstandingAmount > 0
                        ? 'text-[var(--color-warning)]'
                        : 'text-[var(--color-success)]'
                    }`}
                  >
                    {effectiveOutstandingAmount > 0
                      ? formatVnd(effectiveOutstandingAmount)
                      : '0 ₫ · Đã thu đủ'}
                  </span>
                )}
              </div>

              {balance?.refundPendingAmount != null && balance.refundPendingAmount > 0 ? (
                <div className="rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-4 py-3 flex items-center justify-between text-[var(--color-danger)]">
                  <span className="text-sm font-bold">Tiền hoàn còn chờ chi trả</span>
                  <span className="text-base font-bold tabular-nums">
                    {formatVnd(balance.refundPendingAmount)}
                  </span>
                </div>
              ) : booking.refundAmount != null && booking.refundAmount > 0 ? (
                <div className="rounded-xl border border-[var(--color-danger)]/25 bg-[var(--color-danger-soft)] px-4 py-3 flex items-center justify-between text-[var(--color-danger)]">
                  <span className="text-sm font-bold">Số tiền hoàn (Hủy đơn)</span>
                  <span className="text-base font-bold tabular-nums">
                    {formatVnd(booking.refundAmount)}
                  </span>
                </div>
              ) : null}
            </div>

            {booking.status === 'PENDING_DEPOSIT' && booking.holdExpiresAt && (
              <div className="rounded-xl border border-[var(--color-warning)]/25 bg-[var(--color-warning-soft)]/80 p-4 text-sm text-[var(--color-ink)] space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-semibold text-[var(--color-warning)] flex items-center gap-1.5">
                    <Clock className="h-4 w-4 shrink-0" />
                    Hạn giữ phòng:
                  </span>
                  <HoldCountdown expiresAt={booking.holdExpiresAt} variant="pill" />
                </div>
                <p className="font-semibold tabular-nums text-[var(--color-ink)]">
                  {formatDateTime(booking.holdExpiresAt)}
                </p>
                <p className="text-xs text-[var(--color-body)] leading-relaxed">
                  Đơn tự động hết hạn nếu chưa nhận đủ cọc trước thời điểm này.
                </p>
              </div>
            )}
          </section>

          {/* Hướng dẫn chuyển khoản nộp cọc (nếu có) */}
          {booking.paymentInstruction && (
            <section className={`${CARD_CLASS} bg-[var(--color-surface-soft)]/50 space-y-3.5`}>
              <div className="flex items-center gap-2 border-b border-[var(--color-border)] pb-3">
                <FileText className="h-4.5 w-4.5 text-[var(--color-muted)] shrink-0" />
                <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)]">
                  Thông tin chuyển khoản cọc
                </h3>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <span className="text-xs font-medium text-[var(--color-muted)] block">Ngân hàng thụ hưởng</span>
                  <span className="mt-0.5 block font-semibold text-[var(--color-ink)]">
                    {booking.paymentInstruction.bankName || 'Ngân hàng Quân Đội (MB Bank)'}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-medium text-[var(--color-muted)] block">Số tài khoản</span>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="font-mono font-bold text-base text-[var(--color-ink)]">
                      {booking.paymentInstruction.bankAccountNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopy(booking.paymentInstruction.bankAccountNumber, 'bankAcc')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                    >
                      {copiedKey === 'bankAcc' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>

                <div>
                  <span className="text-xs font-medium text-[var(--color-muted)] block">Chủ tài khoản</span>
                  <span className="mt-0.5 block font-semibold text-[var(--color-ink)]">
                    {booking.paymentInstruction.bankAccountHolder}
                  </span>
                </div>

                <div>
                  <span className="text-xs font-medium text-[var(--color-muted)] block">Cú pháp chuyển khoản</span>
                  <div className="flex items-center justify-between gap-2 mt-1">
                    <span className="font-mono font-semibold text-sm text-[var(--color-ink)] bg-white px-2.5 py-1 rounded-lg border border-[var(--color-border)]">
                      {booking.paymentInstruction.transferContent}
                    </span>
                    <button
                      type="button"
                      onClick={() => onCopy(booking.paymentInstruction.transferContent, 'content')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                    >
                      {copiedKey === 'content' ? 'Đã chép' : 'Sao chép'}
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Cột phải (7 cols): Lịch sử giao dịch cọc, thanh toán & hoàn tiền */}
        <section className={`xl:col-span-7 ${CARD_CLASS} space-y-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
            <div>
              <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-[var(--color-ink)]">
                <CreditCard className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
                <span>Lịch sử giao dịch ({booking.payments?.length || 0})</span>
              </h3>
              <p className="mt-1 text-sm text-[var(--color-muted)]">
                Đối chiếu chứng từ đặt cọc, ghi nhận thu trực tiếp và xác nhận hoàn tiền.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {booking.status === 'PENDING_APPROVAL' && (
                <span className="rounded-full bg-[var(--color-warning-soft)] px-3 py-1 text-xs font-semibold text-[var(--color-warning)]">
                  Chờ duyệt cọc
                </span>
              )}
              {canRecordDirectDeposit && (
                <button
                  type="button"
                  onClick={onOpenDirectDeposit}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] shadow-xs cursor-pointer"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Ghi nhận đặt cọc</span>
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
                  ? isOnlinePaymentMethod(payment.paymentMethod)
                    ? payment.paymentMethod
                    : onlineDepositMethod
                  : null;
                const isOnlineRefund = Boolean(refundOnlineMethod);
                const refundProviderLabel = formatPaymentMethodLabel(refundOnlineMethod);

                const canReview =
                  isDeposit &&
                  !isOnlineDeposit &&
                  payment.status === 'PENDING' &&
                  booking.status === 'PENDING_APPROVAL';
                const canConfirmRefund = isRefund && payment.status === 'PENDING';

                const statusBadgeClass =
                  payment.status === 'CONFIRMED'
                    ? 'bg-[var(--color-success-soft)] text-[var(--color-success)]'
                    : payment.status === 'REJECTED'
                      ? isOnlineDeposit
                        ? 'bg-[var(--color-surface-soft)] text-[var(--color-muted)]'
                        : 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                      : isOnlineDeposit
                        ? 'bg-[var(--color-teal-soft)] text-[var(--color-teal)]'
                        : 'bg-[var(--color-warning-soft)] text-[var(--color-warning)]';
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
                  <div
                    key={payment.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[var(--color-ink)]">
                          {isDeposit ? 'Tiền đặt cọc' : isRefund ? 'Khoản hoàn tiền' : 'Thanh toán trả phòng'}
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadgeClass}`}>
                          {statusBadgeLabel}
                        </span>
                      </div>

                      <p className="text-sm text-[var(--color-body)]">
                        <strong
                          className={`text-base font-bold tabular-nums ${
                            isRefund ? 'text-[var(--color-danger)]' : 'text-[var(--color-ink)]'
                          }`}
                        >
                          {isRefund ? '−' : '+'}
                          {formatVnd(payment.amount)}
                        </strong>
                        <span className="mx-1.5 text-[var(--color-muted)]">·</span>
                        <span className="font-medium">{formatPaymentMethodLabel(payment.paymentMethod)}</span>
                      </p>

                      {isRefund &&
                        (payment.bankAccountNumber || payment.bankName || payment.bankAccountHolder) && (
                          <div className="my-1 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)] px-3 py-2 text-xs text-[var(--color-body)]">
                            <span className="font-semibold text-[var(--color-ink)]">TK nhận hoàn:</span>
                            <span>
                              {payment.bankName || 'Ngân hàng'} —{' '}
                              <strong className="font-mono text-[var(--color-ink)]">
                                {payment.bankAccountNumber}
                              </strong>{' '}
                              ({payment.bankAccountHolder})
                            </span>
                            {payment.bankAccountNumber && (
                              <button
                                type="button"
                                onClick={() => onCopyPaymentAccount(payment.id, payment.bankAccountNumber)}
                                className="inline-flex items-center gap-1 rounded-lg bg-white px-2 py-0.5 text-xs font-semibold text-[var(--color-ink)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-soft)] cursor-pointer"
                              >
                                {copiedPaymentId === payment.id ? 'Đã chép!' : 'Chép STK'}
                              </button>
                            )}
                          </div>
                        )}

                      {isOnlineRefund && payment.status === 'PENDING' && (
                        <p className="text-xs text-[var(--color-teal)]">
                          Đơn cọc gốc qua {refundProviderLabel} — quản lý thực hiện hoàn tiền thủ công (chuyển khoản hoặc tiền mặt) rồi xác nhận.
                        </p>
                      )}

                      {(payment.providerTransId || payment.referenceCode) && (
                        <p className="break-all text-xs text-[var(--color-muted)]">
                          {isOnlinePaymentMethod(payment.paymentMethod)
                            ? isRefund
                              ? `Mã GD hoàn ${formatPaymentMethodLabel(payment.paymentMethod)}:`
                              : `Mã GD ${formatPaymentMethodLabel(payment.paymentMethod)}:`
                            : isDeposit
                              ? 'Nội dung CK:'
                              : 'Mã tham chiếu:'}{' '}
                          <span className="font-mono font-semibold text-[var(--color-ink)]">
                            {payment.providerTransId || payment.referenceCode}
                          </span>
                        </p>
                      )}

                      {payment.note && (
                        <p className="text-xs text-[var(--color-muted)]">Ghi chú: {payment.note}</p>
                      )}

                      {payment.rejectionReason && (
                        <p
                          className={`text-xs ${
                            isOnlineDeposit ? 'text-[var(--color-muted)]' : 'text-[var(--color-danger)] font-medium'
                          }`}
                        >
                          {isOnlineDeposit ? 'Trạng thái phiên:' : 'Lý do từ chối:'} {payment.rejectionReason}
                        </p>
                      )}

                      <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs tabular-nums text-[var(--color-muted)]">
                        {payment.createdAt && <span>Tạo lúc {formatDateTime(payment.createdAt)}</span>}
                        {isRefund && payment.confirmedAt && (
                          <span className="font-medium text-[var(--color-success)]">
                            Đã hoàn lúc {formatDateTime(payment.confirmedAt)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {canReview && (
                        <button
                          type="button"
                          onClick={() => onOpenReviewDeposit(payment)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-3.5 text-xs sm:text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] shadow-xs cursor-pointer"
                        >
                          <UserCheck className="h-4 w-4" />
                          <span>Đối chiếu chứng từ</span>
                        </button>
                      )}
                      {canConfirmRefund && (
                        <button
                          type="button"
                          onClick={() => onOpenConfirmRefund(payment)}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-danger)] px-3.5 text-xs sm:text-sm font-semibold text-white hover:brightness-95 shadow-xs cursor-pointer"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Xác nhận hoàn tiền</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-soft)]/50 py-10 px-6 text-center space-y-2.5">
              <CreditCard className="mx-auto h-7 w-7 text-[var(--color-muted)]/60" />
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Chưa có giao dịch nào được ghi nhận
              </p>
              <p className="text-sm text-[var(--color-muted)]">
                Các khoản đặt cọc, quyết toán trả phòng và hoàn tiền sẽ xuất hiện tại đây.
              </p>
              {canRecordDirectDeposit && (
                <button
                  type="button"
                  onClick={onOpenDirectDeposit}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-semibold text-white hover:bg-[var(--color-primary-hover)] cursor-pointer"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Ghi nhận đặt cọc ngay</span>
                </button>
              )}
            </div>
          )}
        </section>
      </div>
    );
  }

  // Tab 4: policies — Chính sách áp dụng
  return (
    <section className={`${CARD_CLASS} space-y-5`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-4">
        <h3 className="text-base font-bold tracking-tight text-[var(--color-ink)] flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-[var(--color-primary)] shrink-0" />
          <span>Chính sách áp dụng cho đơn đặt phòng</span>
        </h3>
        <span className="rounded-full bg-[var(--color-surface-soft)] border border-[var(--color-border)] px-3 py-1 text-xs font-mono font-semibold text-[var(--color-muted)]">
          Đơn #{booking.code}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm leading-relaxed">
        {/* 1. Giờ nhận & trả phòng */}
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
          <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
            <Clock className="h-4 w-4 text-[var(--color-primary)] shrink-0" />
            <span>Giờ nhận & trả phòng</span>
          </div>
          <ul className="space-y-1.5 pl-5 list-disc text-[var(--color-body)]">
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
        <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
          <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[var(--color-muted)] shrink-0" />
            <span>Đặt cọc & Thanh toán</span>
          </div>
          <ul className="space-y-1.5 pl-5 list-disc text-[var(--color-body)]">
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

        {/* 3. Phụ thu trả phòng muộn */}
        {effectivePolicy.lateCheckoutRules.length > 0 && (
          <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
            <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
              <Clock className="h-4 w-4 text-[var(--color-warning)] shrink-0" />
              <span>Phụ thu trả phòng muộn (tính theo giá đêm cuối)</span>
            </div>
            <ul className="space-y-1.5 pl-5 list-disc text-[var(--color-body)]">
              {effectivePolicy.lateCheckoutRules.map((rule, idx) => (
                <li key={rule.maxOverdueMinutes ?? rule.max_overdue_minutes ?? `late-${idx}`}>
                  {formatLateCheckoutRuleLine(rule, idx, effectivePolicy.lateCheckoutRules)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 4. Chính sách hủy & hoàn tiền */}
        {effectivePolicy.refundRules.length > 0 && (
          <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
            <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-[var(--color-muted)] shrink-0" />
              <span>Chính sách hủy & hoàn tiền</span>
            </div>
            <ul className="space-y-1.5 pl-5 list-disc text-[var(--color-body)]">
              {effectivePolicy.refundRules.map((rule, idx) => (
                <li key={rule.daysBeforeCheckIn ?? rule.days_before_checkin ?? idx}>
                  {formatRefundRuleLine(rule, idx, effectivePolicy.refundRules)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 5. Quy định đặt & điều chỉnh phòng */}
        <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
          <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--color-muted)] shrink-0" />
            <span>Quy định đặt & điều chỉnh phòng</span>
          </div>
          <ul className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[var(--color-body)]">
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

        {/* 6. Nội quy lưu trú */}
        {effectivePolicy.houseRules.length > 0 && (
          <div className="md:col-span-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-soft)]/70 p-4 sm:p-5 space-y-2">
            <div className="font-semibold text-[var(--color-ink)] flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-[var(--color-muted)] shrink-0" />
              <span>Nội quy lưu trú ({effectivePolicy.houseRules.length})</span>
            </div>
            <ul className="space-y-1.5 pl-5 list-disc text-[var(--color-body)]">
              {effectivePolicy.houseRules.map((rule, idx) => (
                <li key={idx}>{rule}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
