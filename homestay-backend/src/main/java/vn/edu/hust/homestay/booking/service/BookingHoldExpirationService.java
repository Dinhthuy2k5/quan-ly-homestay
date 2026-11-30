package vn.edu.hust.homestay.booking.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.booking.entity.Booking;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.booking.repository.BookingRepository;
import vn.edu.hust.homestay.booking.repository.BookingRoomNightRepository;
import vn.edu.hust.homestay.payment.entity.Payment;
import vn.edu.hust.homestay.payment.entity.Payment.PaymentMethod;
import vn.edu.hust.homestay.payment.entity.Payment.PaymentStatus;
import vn.edu.hust.homestay.payment.entity.Payment.PaymentType;
import vn.edu.hust.homestay.payment.gateway.VnPayProperties;
import vn.edu.hust.homestay.payment.repository.PaymentRepository;
import vn.edu.hust.homestay.service.service.CustomerBookingServiceService;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Set;

/**
 * Tự động dọn dẹp định kỳ theo đúng thứ tự an toàn cho quyền lợi khách hàng:
 * 1. Đóng các phiên đặt cọc trực tuyến VNPay (PENDING) đã quá hạn thanh toán (mặc định 20 phút) sang REJECTED.
 * 2. Chuyển EXPIRED các đơn PENDING_DEPOSIT quá hạn giữ phòng và giải phóng đêm phòng,
 *    nhưng TẠM HOÃN với đơn vẫn đang có phiên đặt cọc PENDING còn hiệu lực để khách đang thanh toán không bị mất phòng.
 */
@Service
public class BookingHoldExpirationService {

    private static final Logger log = LoggerFactory.getLogger(BookingHoldExpirationService.class);

    private final BookingRepository bookingRepository;
    private final BookingRoomNightRepository bookingRoomNightRepository;
    private final CustomerBookingServiceService bookingServiceOperations;
    private final PaymentRepository paymentRepository;
    private final VnPayProperties vnPayProperties;

    public BookingHoldExpirationService(
            BookingRepository bookingRepository,
            BookingRoomNightRepository bookingRoomNightRepository,
            CustomerBookingServiceService bookingServiceOperations,
            PaymentRepository paymentRepository,
            VnPayProperties vnPayProperties
    ) {
        this.bookingRepository = bookingRepository;
        this.bookingRoomNightRepository = bookingRoomNightRepository;
        this.bookingServiceOperations = bookingServiceOperations;
        this.paymentRepository = paymentRepository;
        this.vnPayProperties = vnPayProperties;
    }

    /** Dọn dẹp các phiên VNPay quá hạn và đơn giữ chỗ quá hạn còn tồn đọng khi ứng dụng khởi chạy. */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void expireOverdueHoldsOnStartup() {
        runExpirationCycle();
    }

    /** Quét định kỳ thường xuyên vì hạn phiên VNPay và hạn giữ phòng có thể kết thúc ở bất kỳ thời điểm nào. */
    @Scheduled(fixedDelayString = "${app.booking.hold-expiration.fixed-delay-ms:30000}")
    @Transactional
    public void expireOverdueHoldsPeriodically() {
        runExpirationCycle();
    }

    /** Thực thi đầy đủ 1 chu kỳ hết hạn: Bước 1 đóng phiên VNPay quá hạn -> Bước 2 hết hạn booking không còn cọc PENDING. */
    @Transactional
    public void runExpirationCycle() {
        expireStalePendingOnlineDeposits();
        expireOverdueHolds();
    }

    /**
     * Bước 1: Tự động đóng các phiên đặt cọc trực tuyến (VNPAY) còn PENDING nhưng đã quá pendingExpireMinutes (mặc định 20 phút).
     * Chỉ tác động lên method = VNPAY, không chạm vào BANK_TRANSFER PENDING đang chờ quản lý đối chiếu chứng từ.
     */
    @Transactional
    public int expireStalePendingOnlineDeposits() {
        long expireMinutes = Math.max(1L, vnPayProperties.getPendingExpireMinutes());
        LocalDateTime cutoffUtc = LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC)
                .minusMinutes(expireMinutes);

        List<Payment> stalePayments = paymentRepository
                .findTop100ByTypeAndMethodAndStatusAndCreatedAtLessThanEqualOrderByIdAsc(
                        PaymentType.DEPOSIT,
                        PaymentMethod.VNPAY,
                        PaymentStatus.PENDING,
                        cutoffUtc
                );
        if (stalePayments.isEmpty()) {
            return 0;
        }

        String reason = "Phiên thanh toán VNPay đã hết hiệu lực (quá " + expireMinutes + " phút chưa hoàn tất)";
        for (Payment payment : stalePayments) {
            payment.setStatus(PaymentStatus.REJECTED);
            payment.setRejectionReason(reason);
        }
        paymentRepository.saveAllAndFlush(stalePayments);

        log.info("Expired {} stale PENDING VNPAY deposit sessions older than {} minutes",
                stalePayments.size(), expireMinutes);
        return stalePayments.size();
    }

    /**
     * Bước 2: Hết hạn các đơn PENDING_DEPOSIT đã quá holdExpiresAt và giải phóng đêm phòng.
     * Nếu đơn vẫn đang có ít nhất 1 khoản DEPOSIT PENDING còn hiệu lực (khách mở VNPay trước hạn giữ phòng và đang trong cửa sổ thanh toán),
     * tạm hoãn chuyển EXPIRED để tránh nhả phòng khi khách đang nhập OTP/thanh toán.
     */
    @Transactional
    public int expireOverdueHolds() {
        LocalDateTime nowUtc = LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC);
        List<Booking> overdueCandidates = bookingRepository
                .findTop100ByStatusAndHoldExpiresAtLessThanEqualOrderByIdAsc(
                        BookingStatus.PENDING_DEPOSIT,
                        nowUtc
                );
        if (overdueCandidates.isEmpty()) {
            return 0;
        }

        List<Long> candidateIds = overdueCandidates.stream().map(Booking::getId).toList();
        Set<Long> deferredBookingIds = paymentRepository.findBookingIdsWithPaymentTypeAndStatus(
                candidateIds,
                PaymentType.DEPOSIT,
                PaymentStatus.PENDING
        );

        List<Booking> expiredBookings = overdueCandidates.stream()
                .filter(booking -> !deferredBookingIds.contains(booking.getId()))
                .toList();

        if (!deferredBookingIds.isEmpty()) {
            log.debug("Deferred EXPIRED transition for {} overdue bookings that still have active PENDING deposits: {}",
                    deferredBookingIds.size(), deferredBookingIds);
        }
        if (expiredBookings.isEmpty()) {
            return 0;
        }

        expiredBookings.forEach(booking -> booking.setStatus(BookingStatus.EXPIRED));
        expiredBookings.forEach(booking -> bookingServiceOperations.cancelRegisteredServices(booking.getId()));
        bookingRepository.saveAllAndFlush(expiredBookings);

        List<Long> expiredBookingIds = expiredBookings.stream().map(Booking::getId).toList();
        int releasedRoomNights = bookingRoomNightRepository.deleteAllByBookingIdIn(expiredBookingIds);

        log.info("Expired {} overdue PENDING_DEPOSIT bookings and released {} room nights",
                expiredBookings.size(), releasedRoomNights);
        return expiredBookings.size();
    }
}
