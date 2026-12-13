package vn.edu.hust.homestay.report.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.booking.entity.Booking;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/**
 * Repository truy vấn tổng hợp cho các báo cáo toàn công ty của Giám đốc (API-REPORT-DIR-01..03).
 * Dùng native SQL với các bảng dẫn xuất độc lập theo homestay_id để tránh nhân bản dòng khi LEFT JOIN.
 */
public interface DirectorReportRepository extends Repository<Booking, Long> {

    /**
     * API-REPORT-DIR-01: Tổng hợp số liệu vận hành theo từng cơ sở trong kỳ [fromDate, toDate].
     * - LEFT JOIN từ bảng homestays để cơ sở không có booking/phòng trong kỳ hoặc đang INACTIVE vẫn hiển thị đủ.
     * - Quy ước đếm bookingCount, checkIns, checkOuts, activeRooms, totalRooms, occupiedRoomNights
     *   đồng bộ 100% với ManagerReportRepository#getOverviewSummary.
     */
    @Query(value = """
            SELECT h.id AS homestayId,
                   h.name AS name,
                   h.province AS province,
                   h.status AS status,
                   COALESCE(bk.bookingCount, 0) AS bookingCount,
                   COALESCE(bk.checkIns, 0) AS checkIns,
                   COALESCE(bk.checkOuts, 0) AS checkOuts,
                   COALESCE(rm.activeRooms, 0) AS activeRooms,
                   COALESCE(rm.totalRooms, 0) AS totalRooms,
                   COALESCE(occ.occupiedRoomNights, 0) AS occupiedRoomNights
            FROM homestays h
            LEFT JOIN (
                SELECT b.homestay_id,
                       SUM(CASE WHEN b.check_in_date <= :toDate AND b.check_out_date > :fromDate THEN 1 ELSE 0 END) AS bookingCount,
                       SUM(CASE WHEN b.check_in_date BETWEEN :fromDate AND :toDate THEN 1 ELSE 0 END) AS checkIns,
                       SUM(CASE WHEN b.check_out_date BETWEEN :fromDate AND :toDate THEN 1 ELSE 0 END) AS checkOuts
                FROM bookings b
                WHERE b.status IN (:reportableStatuses)
                  AND (:homestayId IS NULL OR b.homestay_id = :homestayId)
                  AND (
                        (b.check_in_date <= :toDate AND b.check_out_date > :fromDate)
                        OR (b.check_out_date BETWEEN :fromDate AND :toDate)
                  )
                GROUP BY b.homestay_id
            ) bk ON bk.homestay_id = h.id
            LEFT JOIN (
                SELECT r.homestay_id,
                       SUM(CASE WHEN r.status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeRooms,
                       COUNT(*) AS totalRooms
                FROM rooms r
                WHERE (:homestayId IS NULL OR r.homestay_id = :homestayId)
                GROUP BY r.homestay_id
            ) rm ON rm.homestay_id = h.id
            LEFT JOIN (
                SELECT b.homestay_id,
                       COUNT(*) AS occupiedRoomNights
                FROM booking_room_nights night
                JOIN bookings b ON b.id = night.booking_id
                WHERE b.status IN (:occupiedStatuses)
                  AND night.stay_date BETWEEN :fromDate AND :toDate
                  AND (:homestayId IS NULL OR b.homestay_id = :homestayId)
                GROUP BY b.homestay_id
            ) occ ON occ.homestay_id = h.id
            WHERE (:homestayId IS NULL OR h.id = :homestayId)
            ORDER BY COALESCE(occ.occupiedRoomNights, 0) DESC,
                     COALESCE(bk.bookingCount, 0) DESC,
                     h.name ASC
            """, nativeQuery = true)
    List<DirectorOverviewHomestayProjection> getOverviewByHomestay(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("homestayId") Long homestayId,
            @Param("reportableStatuses") Collection<String> reportableStatuses,
            @Param("occupiedStatuses") Collection<String> occupiedStatuses
    );

    /**
     * API-REPORT-DIR-02 (Phần 1 - Tài chính theo từng cơ sở):
     * Kết hợp dòng thu đã xác nhận (payments.status = 'CONFIRMED') theo mốc confirmed_at (UTC)
     * và chi phí hiệu lực (expenses.cancelled_at IS NULL) theo expense_date.
     * LEFT JOIN từ bảng homestays để hiển thị đủ mọi cơ sở trong phạm vi, kể cả cơ sở chưa phát sinh thu/chi.
     */
    @Query(value = """
            SELECT h.id AS homestayId,
                   h.name AS name,
                   h.status AS status,
                   COALESCE(pay.grossReceipts, 0) AS grossReceipts,
                   COALESCE(pay.depositReceipts, 0) AS depositReceipts,
                   COALESCE(pay.settlementReceipts, 0) AS settlementReceipts,
                   COALESCE(pay.refunds, 0) AS refunds,
                   COALESCE(pay.receiptCount, 0) AS receiptCount,
                   COALESCE(pay.refundCount, 0) AS refundCount,
                   COALESCE(exp.totalExpense, 0) AS expense,
                   COALESCE(exp.expenseCount, 0) AS expenseCount
            FROM homestays h
            LEFT JOIN (
                SELECT p.homestay_id,
                       COALESCE(SUM(CASE WHEN p.type IN ('DEPOSIT', 'PAYMENT') THEN p.amount ELSE 0 END), 0) AS grossReceipts,
                       COALESCE(SUM(CASE WHEN p.type = 'DEPOSIT' THEN p.amount ELSE 0 END), 0) AS depositReceipts,
                       COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount ELSE 0 END), 0) AS settlementReceipts,
                       COALESCE(SUM(CASE WHEN p.type = 'REFUND' THEN p.amount ELSE 0 END), 0) AS refunds,
                       COALESCE(SUM(CASE WHEN p.type IN ('DEPOSIT', 'PAYMENT') THEN 1 ELSE 0 END), 0) AS receiptCount,
                       COALESCE(SUM(CASE WHEN p.type = 'REFUND' THEN 1 ELSE 0 END), 0) AS refundCount
                FROM payments p
                WHERE p.status = 'CONFIRMED'
                  AND p.confirmed_at >= :confirmedFromUtc
                  AND p.confirmed_at < :confirmedToExclusiveUtc
                  AND (:homestayId IS NULL OR p.homestay_id = :homestayId)
                GROUP BY p.homestay_id
            ) pay ON pay.homestay_id = h.id
            LEFT JOIN (
                SELECT e.homestay_id,
                       COALESCE(SUM(e.amount), 0) AS totalExpense,
                       COUNT(*) AS expenseCount
                FROM expenses e
                WHERE e.cancelled_at IS NULL
                  AND e.expense_date BETWEEN :fromDate AND :toDate
                  AND (:homestayId IS NULL OR e.homestay_id = :homestayId)
                  AND (:categoryId IS NULL OR e.category_id = :categoryId)
                GROUP BY e.homestay_id
            ) exp ON exp.homestay_id = h.id
            WHERE (:homestayId IS NULL OR h.id = :homestayId)
            ORDER BY ((COALESCE(pay.grossReceipts, 0) - COALESCE(pay.refunds, 0)) - COALESCE(exp.totalExpense, 0)) DESC,
                     (COALESCE(pay.grossReceipts, 0) - COALESCE(pay.refunds, 0)) DESC,
                     h.name ASC
            """, nativeQuery = true)
    List<DirectorFinanceHomestayProjection> getFinanceByHomestay(
            @Param("confirmedFromUtc") LocalDateTime confirmedFromUtc,
            @Param("confirmedToExclusiveUtc") LocalDateTime confirmedToExclusiveUtc,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("homestayId") Long homestayId,
            @Param("categoryId") Long categoryId
    );

    /**
     * API-REPORT-DIR-02 (Phần 2 - Dòng thu & hoàn tiền theo phương thức thanh toán).
     */
    @Query(value = """
            SELECT p.method AS paymentMethod,
                   COALESCE(SUM(CASE WHEN p.type IN ('DEPOSIT', 'PAYMENT') THEN p.amount ELSE 0 END), 0) AS grossReceipts,
                   COALESCE(SUM(CASE WHEN p.type = 'DEPOSIT' THEN p.amount ELSE 0 END), 0) AS depositReceipts,
                   COALESCE(SUM(CASE WHEN p.type = 'PAYMENT' THEN p.amount ELSE 0 END), 0) AS settlementReceipts,
                   COALESCE(SUM(CASE WHEN p.type = 'REFUND' THEN p.amount ELSE 0 END), 0) AS refunds,
                   COALESCE(SUM(CASE WHEN p.type IN ('DEPOSIT', 'PAYMENT') THEN 1 ELSE 0 END), 0) AS receiptCount,
                   COALESCE(SUM(CASE WHEN p.type = 'REFUND' THEN 1 ELSE 0 END), 0) AS refundCount
            FROM payments p
            WHERE p.status = 'CONFIRMED'
              AND p.confirmed_at >= :confirmedFromUtc
              AND p.confirmed_at < :confirmedToExclusiveUtc
              AND (:homestayId IS NULL OR p.homestay_id = :homestayId)
            GROUP BY p.method
            ORDER BY FIELD(p.method, 'CASH', 'BANK_TRANSFER', 'VNPAY'), p.method ASC
            """, nativeQuery = true)
    List<ManagerFinancePaymentMethodProjection> getFinanceReceiptsByPaymentMethod(
            @Param("confirmedFromUtc") LocalDateTime confirmedFromUtc,
            @Param("confirmedToExclusiveUtc") LocalDateTime confirmedToExclusiveUtc,
            @Param("homestayId") Long homestayId
    );

    /**
     * API-REPORT-DIR-02 (Phần 3a - Chi phí theo danh mục cấp toàn công ty):
     * Gom theo tên danh mục chuẩn hóa giữa các cơ sở (trả categoryId = NULL).
     */
    @Query(value = """
            SELECT NULL AS categoryId,
                   MIN(TRIM(c.name)) AS categoryName,
                   COALESCE(SUM(e.amount), 0) AS totalAmount,
                   COUNT(*) AS expenseCount
            FROM expenses e
            JOIN expense_categories c
              ON c.id = e.category_id AND c.homestay_id = e.homestay_id
            WHERE e.cancelled_at IS NULL
              AND e.expense_date BETWEEN :fromDate AND :toDate
            GROUP BY LOWER(TRIM(c.name))
            ORDER BY totalAmount DESC, categoryName ASC
            """, nativeQuery = true)
    List<ManagerFinanceExpenseCategoryProjection> getFinanceExpensesByCategoryCompanyWide(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    /**
     * API-REPORT-DIR-02 (Phần 3b - Chi phí theo danh mục khi lọc theo homestayId hoặc categoryId):
     * Giữ nguyên categoryId thực tế của từng danh mục trong cơ sở.
     */
    @Query(value = """
            SELECT e.category_id AS categoryId,
                   c.name AS categoryName,
                   COALESCE(SUM(e.amount), 0) AS totalAmount,
                   COUNT(*) AS expenseCount
            FROM expenses e
            JOIN expense_categories c
              ON c.id = e.category_id AND c.homestay_id = e.homestay_id
            WHERE e.cancelled_at IS NULL
              AND e.expense_date BETWEEN :fromDate AND :toDate
              AND (:homestayId IS NULL OR e.homestay_id = :homestayId)
              AND (:categoryId IS NULL OR e.category_id = :categoryId)
            GROUP BY e.category_id, c.name
            ORDER BY totalAmount DESC, c.name ASC
            """, nativeQuery = true)
    List<ManagerFinanceExpenseCategoryProjection> getFinanceExpensesByCategoryScoped(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("homestayId") Long homestayId,
            @Param("categoryId") Long categoryId
    );

    /**
     * API-REPORT-DIR-03 (Phần 1 - Công suất theo từng cơ sở homestay):
     * Dùng bảng dẫn xuất độc lập cho rooms và booking_room_nights để tránh nhân bản dòng khi LEFT JOIN.
     */
    @Query(value = """
            SELECT h.id AS homestayId,
                   h.name AS name,
                   h.province AS province,
                   h.status AS status,
                   COALESCE(rm.activeRooms, 0) AS activeRooms,
                   COALESCE(rm.totalRooms, 0) AS totalRooms,
                   COALESCE(occ.occupiedRoomNights, 0) AS occupiedRoomNights,
                   COALESCE(occ.bookedRoomValue, 0) AS bookedRoomValue
            FROM homestays h
            LEFT JOIN (
                SELECT r.homestay_id,
                       SUM(CASE WHEN r.status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeRooms,
                       COUNT(*) AS totalRooms
                FROM rooms r
                WHERE (:effectiveHomestayId IS NULL OR r.homestay_id = :effectiveHomestayId)
                  AND (:roomTypeId IS NULL OR r.room_type_id = :roomTypeId)
                GROUP BY r.homestay_id
            ) rm ON rm.homestay_id = h.id
            LEFT JOIN (
                SELECT b.homestay_id,
                       COUNT(*) AS occupiedRoomNights,
                       COALESCE(SUM(n.nightly_price), 0) AS bookedRoomValue
                FROM booking_room_nights n
                JOIN bookings b ON b.id = n.booking_id
                JOIN rooms r ON r.id = n.room_id
                WHERE b.status IN (:occupiedStatuses)
                  AND n.stay_date BETWEEN :fromDate AND :toDate
                  AND (:effectiveHomestayId IS NULL OR b.homestay_id = :effectiveHomestayId)
                  AND (:roomTypeId IS NULL OR r.room_type_id = :roomTypeId)
                GROUP BY b.homestay_id
            ) occ ON occ.homestay_id = h.id
            WHERE (:effectiveHomestayId IS NULL OR h.id = :effectiveHomestayId)
            ORDER BY COALESCE(occ.occupiedRoomNights, 0) DESC,
                     COALESCE(rm.totalRooms, 0) DESC,
                     h.name ASC
            """, nativeQuery = true)
    List<DirectorOccupancyHomestayProjection> getOccupancyByHomestay(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("effectiveHomestayId") Long effectiveHomestayId,
            @Param("roomTypeId") Long roomTypeId,
            @Param("occupiedStatuses") Collection<String> occupiedStatuses
    );

    /**
     * API-REPORT-DIR-03 (Phần 2a - Công suất theo hạng phòng toàn chuỗi):
     * Gom nhóm theo tên hạng phòng chuẩn hóa LOWER(TRIM(name)) giữa các cơ sở (roomTypeId = NULL).
     */
    @Query(value = """
            SELECT NULL AS roomTypeId,
                   MIN(TRIM(rt_stats.roomTypeName)) AS roomTypeName,
                   NULL AS homestayId,
                   NULL AS homestayName,
                   COUNT(DISTINCT rt_stats.homestayId) AS homestayCount,
                   COALESCE(SUM(rt_stats.activeRooms), 0) AS activeRooms,
                   COALESCE(SUM(rt_stats.totalRooms), 0) AS totalRooms,
                   COALESCE(SUM(rt_stats.occupiedRoomNights), 0) AS occupiedRoomNights,
                   COALESCE(SUM(rt_stats.bookedRoomValue), 0) AS bookedRoomValue
            FROM (
                SELECT rt.id AS roomTypeId,
                       rt.name AS roomTypeName,
                       rt.homestay_id AS homestayId,
                       COALESCE(rm.activeRooms, 0) AS activeRooms,
                       COALESCE(rm.totalRooms, 0) AS totalRooms,
                       COALESCE(occ.occupiedRoomNights, 0) AS occupiedRoomNights,
                       COALESCE(occ.bookedRoomValue, 0) AS bookedRoomValue
                FROM room_types rt
                LEFT JOIN (
                    SELECT r.room_type_id,
                           SUM(CASE WHEN r.status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeRooms,
                           COUNT(*) AS totalRooms
                    FROM rooms r
                    GROUP BY r.room_type_id
                ) rm ON rm.room_type_id = rt.id
                LEFT JOIN (
                    SELECT r.room_type_id,
                           COUNT(*) AS occupiedRoomNights,
                           COALESCE(SUM(n.nightly_price), 0) AS bookedRoomValue
                    FROM booking_room_nights n
                    JOIN bookings b ON b.id = n.booking_id
                    JOIN rooms r ON r.id = n.room_id
                    WHERE b.status IN (:occupiedStatuses)
                      AND n.stay_date BETWEEN :fromDate AND :toDate
                    GROUP BY r.room_type_id
                ) occ ON occ.room_type_id = rt.id
            ) rt_stats
            GROUP BY LOWER(TRIM(rt_stats.roomTypeName))
            ORDER BY occupiedRoomNights DESC, totalRooms DESC, roomTypeName ASC
            """, nativeQuery = true)
    List<DirectorOccupancyRoomTypeProjection> getOccupancyByRoomTypeCompanyWide(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("occupiedStatuses") Collection<String> occupiedStatuses
    );

    /**
     * API-REPORT-DIR-03 (Phần 2b - Công suất theo hạng phòng khi lọc theo homestayId hoặc roomTypeId):
     * Giữ nguyên roomTypeId và homestayId thực tế để hỗ trợ lọc sâu từng hạng phòng.
     */
    @Query(value = """
            SELECT rt.id AS roomTypeId,
                   rt.name AS roomTypeName,
                   rt.homestay_id AS homestayId,
                   h.name AS homestayName,
                   1 AS homestayCount,
                   COALESCE(rm.activeRooms, 0) AS activeRooms,
                   COALESCE(rm.totalRooms, 0) AS totalRooms,
                   COALESCE(occ.occupiedRoomNights, 0) AS occupiedRoomNights,
                   COALESCE(occ.bookedRoomValue, 0) AS bookedRoomValue
            FROM room_types rt
            JOIN homestays h ON h.id = rt.homestay_id
            LEFT JOIN (
                SELECT r.room_type_id,
                       SUM(CASE WHEN r.status = 'ACTIVE' THEN 1 ELSE 0 END) AS activeRooms,
                       COUNT(*) AS totalRooms
                FROM rooms r
                WHERE (:effectiveHomestayId IS NULL OR r.homestay_id = :effectiveHomestayId)
                  AND (:roomTypeId IS NULL OR r.room_type_id = :roomTypeId)
                GROUP BY r.room_type_id
            ) rm ON rm.room_type_id = rt.id
            LEFT JOIN (
                SELECT r.room_type_id,
                       COUNT(*) AS occupiedRoomNights,
                       COALESCE(SUM(n.nightly_price), 0) AS bookedRoomValue
                FROM booking_room_nights n
                JOIN bookings b ON b.id = n.booking_id
                JOIN rooms r ON r.id = n.room_id
                WHERE b.status IN (:occupiedStatuses)
                  AND n.stay_date BETWEEN :fromDate AND :toDate
                  AND (:effectiveHomestayId IS NULL OR b.homestay_id = :effectiveHomestayId)
                  AND (:roomTypeId IS NULL OR r.room_type_id = :roomTypeId)
                GROUP BY r.room_type_id
            ) occ ON occ.room_type_id = rt.id
            WHERE (:effectiveHomestayId IS NULL OR rt.homestay_id = :effectiveHomestayId)
              AND (:roomTypeId IS NULL OR rt.id = :roomTypeId)
            ORDER BY COALESCE(occ.occupiedRoomNights, 0) DESC,
                     COALESCE(rm.totalRooms, 0) DESC,
                     rt.name ASC
            """, nativeQuery = true)
    List<DirectorOccupancyRoomTypeProjection> getOccupancyByRoomTypeScoped(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("effectiveHomestayId") Long effectiveHomestayId,
            @Param("roomTypeId") Long roomTypeId,
            @Param("occupiedStatuses") Collection<String> occupiedStatuses
    );

    /**
     * API-REPORT-DIR-03 (Phần 3 - Biến động công suất theo từng ngày lưu trú trong kỳ).
     */
    @Query(value = """
            SELECT n.stay_date AS stayDate,
                   COUNT(*) AS occupiedRooms,
                   COALESCE(SUM(n.nightly_price), 0) AS bookedRoomValue
            FROM booking_room_nights n
            JOIN bookings b ON b.id = n.booking_id
            JOIN rooms r ON r.id = n.room_id
            WHERE b.status IN (:occupiedStatuses)
              AND n.stay_date BETWEEN :fromDate AND :toDate
              AND (:effectiveHomestayId IS NULL OR b.homestay_id = :effectiveHomestayId)
              AND (:roomTypeId IS NULL OR r.room_type_id = :roomTypeId)
            GROUP BY n.stay_date
            ORDER BY n.stay_date ASC
            """, nativeQuery = true)
    List<DirectorOccupancyDateProjection> getOccupancyByDate(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            @Param("effectiveHomestayId") Long effectiveHomestayId,
            @Param("roomTypeId") Long roomTypeId,
            @Param("occupiedStatuses") Collection<String> occupiedStatuses
    );
}
