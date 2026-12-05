package vn.edu.hust.homestay.report.repository;

/**
 * Projection kết quả tổng hợp vận hành theo từng cơ sở cho API-REPORT-DIR-01.
 */
public interface DirectorOverviewHomestayProjection {
    Long getHomestayId();
    String getName();
    String getProvince();
    String getStatus();
    Long getBookingCount();
    Long getCheckIns();
    Long getCheckOuts();
    Long getActiveRooms();
    Long getTotalRooms();
    Long getOccupiedRoomNights();
}
