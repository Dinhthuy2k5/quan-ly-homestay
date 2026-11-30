package vn.edu.hust.homestay.payment.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.payment.entity.Payment;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.Optional;
import java.util.List;
import java.util.Set;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findTopByBookingIdAndTypeOrderByCreatedAtDesc(Long bookingId, Payment.PaymentType type);

    List<Payment> findByBookingIdAndTypeInOrderByCreatedAtDesc(
            Long bookingId,
            List<Payment.PaymentType> types
    );

    Optional<Payment> findByIdAndBookingIdAndHomestayId(Long paymentId, Long bookingId, Long homestayId);

    Optional<Payment> findByProviderOrderId(String providerOrderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT payment FROM Payment payment WHERE payment.providerOrderId = :providerOrderId")
    Optional<Payment> findByProviderOrderIdForUpdate(@Param("providerOrderId") String providerOrderId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT payment FROM Payment payment WHERE payment.id = :paymentId AND payment.bookingId = :bookingId")
    Optional<Payment> findByIdAndBookingIdForUpdate(
            @Param("paymentId") Long paymentId,
            @Param("bookingId") Long bookingId
    );

    /** Tìm giao dịch đặt cọc gốc đã xác nhận theo tập phương thức trực tuyến (VNPAY) để gọi API hoàn tiền. */
    Optional<Payment> findTopByBookingIdAndTypeAndStatusAndMethodInAndProviderTransIdIsNotNullOrderByConfirmedAtDesc(
            Long bookingId,
            Payment.PaymentType type,
            Payment.PaymentStatus status,
            Collection<Payment.PaymentMethod> methods
    );

    /** Tìm giao dịch đặt cọc gốc đã xác nhận theo một phương thức cụ thể. */
    Optional<Payment> findTopByBookingIdAndTypeAndStatusAndMethodOrderByConfirmedAtDesc(
            Long bookingId,
            Payment.PaymentType type,
            Payment.PaymentStatus status,
            Payment.PaymentMethod method
    );

    /** Kiểm tra nhanh xem booking có đặt cọc online qua cổng (có provider_trans_id) hay không. */
    boolean existsByBookingIdAndTypeAndStatusAndMethodAndProviderTransIdIsNotNull(
            Long bookingId,
            Payment.PaymentType type,
            Payment.PaymentStatus status,
            Payment.PaymentMethod method
    );

    /** Lấy các khoản thanh toán đang PENDING theo loại để dọn dẹp/từ chối khi một khoản cọc khác đã xác nhận thành công. */
    List<Payment> findByBookingIdAndTypeAndStatus(
            Long bookingId,
            Payment.PaymentType type,
            Payment.PaymentStatus status
    );

    /** Kiểm tra booking có đang tồn tại khoản thanh toán ở trạng thái chỉ định (VD: DEPOSIT PENDING chặn hủy đơn). */
    boolean existsByBookingIdAndTypeAndStatus(
            Long bookingId,
            Payment.PaymentType type,
            Payment.PaymentStatus status
    );

    /** Quét theo lô các phiên đặt cọc trực tuyến (VNPAY) còn PENDING nhưng đã quá thời hạn thanh toán. */
    List<Payment> findTop100ByTypeAndMethodAndStatusAndCreatedAtLessThanEqualOrderByIdAsc(
            Payment.PaymentType type,
            Payment.PaymentMethod method,
            Payment.PaymentStatus status,
            LocalDateTime cutoffUtc
    );

    /** Lấy tập bookingId đang có khoản thanh toán ở trạng thái chỉ định (dùng tạm hoãn EXPIRED khi đang có phiên cọc PENDING). */
    @Query("""
            SELECT DISTINCT payment.bookingId
            FROM Payment payment
            WHERE payment.bookingId IN :bookingIds
              AND payment.type = :type
              AND payment.status = :status
            """)
    Set<Long> findBookingIdsWithPaymentTypeAndStatus(
            @Param("bookingIds") Collection<Long> bookingIds,
            @Param("type") Payment.PaymentType type,
            @Param("status") Payment.PaymentStatus status
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT payment FROM Payment payment WHERE payment.id = :paymentId")
    Optional<Payment> findByIdForUpdate(@Param("paymentId") Long paymentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT payment FROM Payment payment WHERE payment.id = :paymentId AND payment.bookingId = :bookingId AND payment.homestayId = :homestayId")
    Optional<Payment> findByIdAndBookingIdAndHomestayIdForUpdate(
            @Param("paymentId") Long paymentId,
            @Param("bookingId") Long bookingId,
            @Param("homestayId") Long homestayId
    );

    // nếu ko có bản ghi nào, coalesce(sum(), 0) trả về 0
    @Query("""
            SELECT COALESCE(SUM(payment.amount), 0)
            FROM Payment payment
            WHERE payment.bookingId = :bookingId
              AND payment.type = :type
              AND payment.status = :status
            """)
    long sumConfirmedDeposits(
            @Param("bookingId") Long bookingId,
            @Param("type") Payment.PaymentType type,
            @Param("status") Payment.PaymentStatus status
    );

    @Query("""
            SELECT COALESCE(SUM(payment.amount), 0)
            FROM Payment payment
            WHERE payment.bookingId = :bookingId
              AND payment.type IN :types
              AND payment.status = :status
            """)
    long sumConfirmedAmounts(
            @Param("bookingId") Long bookingId,
            @Param("types") List<Payment.PaymentType> types,
            @Param("status") Payment.PaymentStatus status
    );
}
