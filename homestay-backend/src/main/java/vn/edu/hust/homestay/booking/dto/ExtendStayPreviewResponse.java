package vn.edu.hust.homestay.booking.dto;

import io.swagger.v3.oas.annotations.media.Schema;

import java.time.LocalDate;
import java.util.List;

@Schema(description = "Kết quả xem trước tình trạng phòng trống và chi phí khi gia hạn lưu trú")
public record ExtendStayPreviewResponse(
        boolean available,
        List<String> conflicts,
        LocalDate oldCheckOutDate,
        LocalDate newCheckOutDate,
        long addedNights,
        long totalNightsAfterExtend,
        long addedRoomPrice,
        long newRoomTotalPrice,
        long currentPaidAmount,
        long newOutstandingAmount,
        List<ExtendedNightItem> addedNightBreakdown
) {
    public record ExtendedNightItem(
            Long roomId,
            String roomName,
            LocalDate stayDate,
            Long nightlyPrice,
            String appliedRuleName
    ) {}
}
