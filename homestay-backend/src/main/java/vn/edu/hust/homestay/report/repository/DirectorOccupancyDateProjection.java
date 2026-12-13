package vn.edu.hust.homestay.report.repository;

import java.time.LocalDate;

/**
 * Projection cho API-REPORT-DIR-03 (Phần 3): biến động số phòng khai thác và giá trị phòng theo từng ngày lưu trú.
 */
public interface DirectorOccupancyDateProjection {
    LocalDate getStayDate();
    Long getOccupiedRooms();
    Long getBookedRoomValue();
}
