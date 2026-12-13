package vn.edu.hust.homestay.report.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Dữ liệu trả về cho API-REPORT-DIR-03 (Báo cáo công suất theo ngày & theo hạng phòng toàn chuỗi).
 * Quy ước công suất đồng bộ tuyệt đối với API-REPORT-MGR-03 và API-REPORT-DIR-01:
 * - Chỉ tính đêm-phòng của booking ở trạng thái CONFIRMED, CHECKED_IN, CHECKED_OUT.
 * - Công suất khả dụng = tổng số phòng mọi trạng thái thuộc phạm vi lọc × số ngày trong kỳ.
 * - ADR = bookedRoomValue / occupiedRoomNights (làm tròn VND); RevPAR = bookedRoomValue / capacityRoomNights.
 */
public record DirectorReportOccupancyResponse(
        LocalDate fromDate,
        LocalDate toDate,
        Long homestayId,
        Long roomTypeId,
        long periodDays,
        long homestayCount,
        long activeHomestays,
        long activeRooms,
        long totalRooms,
        long capacityRoomNights,
        long occupiedRoomNights,
        long vacantRoomNights,
        double occupancyRate,
        long bookedRoomValue,
        long adr,
        long revPar,
        List<HomestayOccupancyItem> byHomestay,
        List<RoomTypeOccupancyItem> byRoomType,
        List<DailyOccupancyItem> byDate
) {
    /** Công suất khai thác chi tiết của từng cơ sở homestay trong kỳ. */
    public record HomestayOccupancyItem(
            Long homestayId,
            String name,
            String province,
            String status,
            long activeRooms,
            long totalRooms,
            long capacityRoomNights,
            long occupiedRoomNights,
            long vacantRoomNights,
            double occupancyRate,
            long bookedRoomValue,
            long adr,
            long revPar
    ) {}

    /**
     * Công suất khai thác theo hạng phòng (loại phòng):
     * - Khi xem toàn chuỗi (homestayId == null && roomTypeId == null): gom nhóm theo tên hạng phòng chuẩn hóa (roomTypeId = null).
     * - Khi lọc 1 cơ sở hoặc 1 roomTypeId: giữ nguyên roomTypeId & homestayId thực tế để hỗ trợ lọc sâu.
     */
    public record RoomTypeOccupancyItem(
            Long roomTypeId,
            String roomTypeName,
            Long homestayId,
            String homestayName,
            long homestayCount,
            long activeRooms,
            long totalRooms,
            long capacityRoomNights,
            long occupiedRoomNights,
            long vacantRoomNights,
            double occupancyRate,
            long bookedRoomValue,
            long adr,
            long revPar
    ) {}

    /** Biến động công suất toàn phạm vi theo từng ngày lưu trú (phục vụ biểu đồ xu hướng). */
    public record DailyOccupancyItem(
            LocalDate stayDate,
            long occupiedRooms,
            long activeRooms,
            long totalRooms,
            double occupancyRate,
            long bookedRoomValue
    ) {}
}
