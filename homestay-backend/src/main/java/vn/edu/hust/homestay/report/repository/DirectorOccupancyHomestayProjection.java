package vn.edu.hust.homestay.report.repository;

/**
 * Projection cho API-REPORT-DIR-03 (Phần 1): tổng hợp quỹ phòng, đêm khai thác và giá trị đặt phòng theo từng cơ sở.
 */
public interface DirectorOccupancyHomestayProjection {
    Long getHomestayId();
    String getName();
    String getProvince();
    String getStatus();
    Long getActiveRooms();
    Long getTotalRooms();
    Long getOccupiedRoomNights();
    Long getBookedRoomValue();
}
