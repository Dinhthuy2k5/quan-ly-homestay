package vn.edu.hust.homestay.booking.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

@Schema(description = "Yêu cầu gia hạn lưu trú cho đơn đang CHECKED_IN")
public record ExtendStayRequest(
        @NotNull(message = "Ngày trả phòng mới không được để trống")
        @Schema(description = "Ngày trả phòng mới (phải sau ngày trả phòng hiện tại và sau hôm nay)", example = "2026-12-08")
        LocalDate newCheckOutDate,

        @Size(max = 255, message = "Ghi chú gia hạn tối đa 255 ký tự")
        @Schema(description = "Ghi chú gia hạn lưu trú", example = "Khách xin ở thêm 2 đêm")
        String note
) {}
