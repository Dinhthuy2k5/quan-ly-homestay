package vn.edu.hust.homestay.booking.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.booking.entity.BookingRoom;

import java.util.Collection;
import java.util.List;

public interface BookingRoomRepository extends JpaRepository<BookingRoom, Long> {

    List<BookingRoom> findByBookingIdIn(Collection<Long> bookingIds);

    List<BookingRoom> findByBookingId(Long bookingId);

    boolean existsByBookingIdAndRoomId(Long bookingId, Long roomId);

    /**
     * Tìm các phòng trong danh sách hiện vẫn còn thuộc một đơn đặt phòng khác đang ở trạng thái CHECKED_IN
     * (chưa hoàn tất check-out) để ngăn 2 booking cùng ở trong 1 phòng vật lý.
     */
    @Query("""
        SELECT DISTINCT r.name AS roomName, b.code AS bookingCode
        FROM BookingRoom br
        JOIN Booking b ON b.id = br.bookingId
        JOIN Room r ON r.id = br.roomId
        WHERE br.roomId IN :roomIds
          AND b.status = :status
          AND b.id <> :excludeBookingId
        ORDER BY r.name ASC, b.code ASC
    """)
    List<OccupiedRoomConflictProjection> findOccupiedRoomConflicts(
            @Param("roomIds") Collection<Long> roomIds,
            @Param("status") BookingStatus status,
            @Param("excludeBookingId") Long excludeBookingId
    );

    interface OccupiedRoomConflictProjection {
        String getRoomName();
        String getBookingCode();
    }
}
