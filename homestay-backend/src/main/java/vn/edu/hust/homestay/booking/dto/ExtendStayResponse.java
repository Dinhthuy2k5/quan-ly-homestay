package vn.edu.hust.homestay.booking.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import vn.edu.hust.homestay.booking.dto.ExtendStayPreviewResponse.ExtendedNightItem;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;

import java.time.LocalDate;
import java.util.List;

@Schema(description = "Kết quả gia hạn lưu trú thành công cho đơn đang CHECKED_IN")
public record ExtendStayResponse(
        Long bookingId,
        String code,
        BookingStatus status,
        LocalDate oldCheckOutDate,
        LocalDate newCheckOutDate,
        long addedNights,
        long totalNights,
        long addedRoomPrice,
        long roomTotalPrice,
        long grandTotalPrice,
        long paidAmount,
        long outstandingAmount,
        List<ExtendedNightItem> addedNightBreakdown
) {}
