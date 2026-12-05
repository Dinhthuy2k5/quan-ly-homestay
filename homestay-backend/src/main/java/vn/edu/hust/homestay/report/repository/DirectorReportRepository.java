package vn.edu.hust.homestay.report.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.booking.entity.Booking;

import java.time.LocalDate;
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
}
