package vn.edu.hust.homestay.report.repository;

/**
 * Projection cho API-REPORT-DIR-03 (Phần 2): tổng hợp công suất theo hạng phòng (toàn chuỗi hoặc theo cơ sở).
 */
public interface DirectorOccupancyRoomTypeProjection {
    Long getRoomTypeId();
    String getRoomTypeName();
    Long getHomestayId();
    String getHomestayName();
    Long getHomestayCount();
    Long getActiveRooms();
    Long getTotalRooms();
    Long getOccupiedRoomNights();
    Long getBookedRoomValue();
}
