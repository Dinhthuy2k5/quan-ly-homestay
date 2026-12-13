package vn.edu.hust.homestay.report.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.common.response.ApiResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportFinanceResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportOccupancyResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportOverviewResponse;
import vn.edu.hust.homestay.report.service.DirectorReportService;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;

/**
 * Controller cung cấp các API báo cáo hoạt động toàn công ty dành riêng cho Giám đốc (DIRECTOR).
 */
@RestController
@RequestMapping("/api/v1/director/reports")
@PreAuthorize("hasRole('DIRECTOR')")
@Tag(name = "Director Reports")
public class DirectorReportController {

    private final DirectorReportService directorReportService;

    public DirectorReportController(DirectorReportService directorReportService) {
        this.directorReportService = directorReportService;
    }

    /**
     * API-REPORT-DIR-01: Báo cáo tổng quan toàn công ty theo khoảng ngày [fromDate, toDate],
     * hỗ trợ lọc tùy chọn theo một cơ sở homestayId cụ thể.
     */
    @GetMapping("/overview")
    @Operation(summary = "API-REPORT-DIR-01: Báo cáo tổng quan toàn công ty")
    public ResponseEntity<ApiResponse<DirectorReportOverviewResponse>> getOverview(
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String homestayId
    ) {
        return ResponseEntity.ok(ApiResponse.ok(directorReportService.getOverviewReport(
                parseDate(fromDate),
                parseDate(toDate),
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ")
        )));
    }

    /**
     * API-REPORT-DIR-02: Báo cáo tài chính toàn công ty theo khoảng ngày [fromDate, toDate].
     * Hỗ trợ lọc tùy chọn theo cơ sở (homestayId) và danh mục chi phí (categoryId).
     */
    @GetMapping("/finance")
    @Operation(summary = "API-REPORT-DIR-02: Báo cáo tài chính toàn công ty")
    public ResponseEntity<ApiResponse<DirectorReportFinanceResponse>> getFinance(
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String homestayId,
            @RequestParam(required = false) String categoryId
    ) {
        return ResponseEntity.ok(ApiResponse.ok(directorReportService.getFinanceReport(
                parseDate(fromDate),
                parseDate(toDate),
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ"),
                parseOptionalId(categoryId, "INVALID_CATEGORY_ID", "categoryId phải là số nguyên hợp lệ")
        )));
    }

    /**
     * API-REPORT-DIR-03: Báo cáo công suất theo ngày, theo hạng phòng và theo từng cơ sở toàn chuỗi.
     * Hỗ trợ lọc tùy chọn theo cơ sở (homestayId) và hạng phòng (roomTypeId).
     */
    @GetMapping("/occupancy")
    @Operation(summary = "API-REPORT-DIR-03: Báo cáo công suất theo ngày & theo hạng phòng toàn chuỗi")
    public ResponseEntity<ApiResponse<DirectorReportOccupancyResponse>> getOccupancy(
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(required = false) String homestayId,
            @RequestParam(required = false) String roomTypeId
    ) {
        return ResponseEntity.ok(ApiResponse.ok(directorReportService.getOccupancyReport(
                parseDate(fromDate),
                parseDate(toDate),
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ"),
                parseOptionalId(roomTypeId, "INVALID_ROOM_TYPE_ID", "roomTypeId phải là số nguyên hợp lệ")
        )));
    }

    /** Chuyển chuỗi YYYY-MM-DD sang LocalDate; trả mã lỗi chuẩn INVALID_DATE_RANGE nếu sai định dạng. */
    private LocalDate parseDate(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException exception) {
            throw BusinessException.badRequest("INVALID_DATE_RANGE", "Ngày phải theo định dạng YYYY-MM-DD");
        }
    }

    /** Chuyển chuỗi ID tùy chọn sang Long; báo lỗi theo mã chỉ định nếu không phải số nguyên. */
    private Long parseOptionalId(String value, String errorCode, String errorMessage) {
        if (value == null || value.isBlank()) {
            return null;
        }
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException exception) {
            throw BusinessException.badRequest(errorCode, errorMessage);
        }
    }
}
