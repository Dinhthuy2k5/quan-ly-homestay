package vn.edu.hust.homestay.report.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Dữ liệu trả về cho API-REPORT-DIR-01 (Báo cáo tổng quan toàn công ty theo kỳ).
 * Số liệu tổng hợp toàn công ty luôn bằng tổng các phần tử trong {@code byHomestay}
 * và khớp tuyệt đối với API-REPORT-MGR-01 của từng cơ sở.
 */
public record DirectorReportOverviewResponse(
        LocalDate fromDate,                    // Ngày bắt đầu kỳ báo cáo (bao gồm, giờ Việt Nam GMT+7)
        LocalDate toDate,                      // Ngày kết thúc kỳ báo cáo (bao gồm, giờ Việt Nam GMT+7)
        Long homestayId,                       // Mã homestay đang lọc (null nếu xem toàn công ty)
        long homestayCount,                    // Tổng số cơ sở homestay thuộc phạm vi báo cáo
        long activeHomestays,                  // Số cơ sở đang hoạt động (status = ACTIVE)
        long bookingCount,                     // Tổng số đơn đặt phòng hợp lệ giao với kỳ báo cáo
        long checkIns,                         // Tổng số lượt nhận phòng dự kiến trong kỳ
        long checkOuts,                        // Tổng số lượt trả phòng dự kiến trong kỳ
        long activeRooms,                      // Tổng số phòng đang mở bán (ACTIVE)
        long totalRooms,                       // Tổng số phòng mọi trạng thái (mẫu số công suất đồng nhất với MGR-01/03)
        long occupiedRoomNights,               // Tổng số đêm-phòng đã khai thác trong kỳ
        List<HomestayOverviewItem> byHomestay  // Phân rã chi tiết theo từng cơ sở (kể cả cơ sở có 0 đơn trong kỳ)
) {
    /** Tổng quan vận hành trong kỳ của một cơ sở homestay. */
    public record HomestayOverviewItem(
            Long homestayId,         // Mã homestay
            String name,             // Tên cơ sở homestay
            String province,         // Tỉnh/thành phố
            String status,           // Trạng thái cơ sở: ACTIVE hoặc INACTIVE
            long bookingCount,       // Số đơn hợp lệ có đêm lưu trú giao với kỳ báo cáo
            long checkIns,           // Số lượt nhận phòng trong kỳ
            long checkOuts,          // Số lượt trả phòng trong kỳ
            long activeRooms,        // Số phòng đang mở bán (ACTIVE)
            long totalRooms,         // Tổng số phòng mọi trạng thái của cơ sở
            long occupiedRoomNights  // Số đêm-phòng đã khai thác trong kỳ
    ) {}
}
