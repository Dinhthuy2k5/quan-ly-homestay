package vn.edu.hust.homestay.expense.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.common.response.ApiResponse;
import vn.edu.hust.homestay.common.response.PageMeta;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseCategoryOptionResponse;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseListItemResponse;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseSummaryResponse;
import vn.edu.hust.homestay.expense.dto.ExpenseAuditLogResponse;
import vn.edu.hust.homestay.expense.service.DirectorExpenseAuditService;
import vn.edu.hust.homestay.expense.service.DirectorExpenseAuditService.ExpenseStatusFilter;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Locale;
import java.util.Set;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.MAX_PAGE_SIZE;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.MIN_PAGE_SIZE;

/**
 * Controller kiểm toán chi phí toàn chuỗi (chỉ đọc) dành riêng cho Giám đốc (DIRECTOR).
 * Bao gồm: danh sách khoản chi, tổng hợp hiệu lực / đã hủy, danh mục lọc và lịch sử audit log từng khoản chi.
 */
@RestController
@RequestMapping("/api/v1/director/expenses")
@PreAuthorize("hasRole('DIRECTOR')")
@Tag(name = "Director Expense Audit")
public class DirectorExpenseAuditController {

    private static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "expenseDate", "amount", "createdAt", "updatedAt", "id"
    );

    private final DirectorExpenseAuditService auditService;

    public DirectorExpenseAuditController(DirectorExpenseAuditService auditService) {
        this.auditService = auditService;
    }

    /**
     * API-DIR-EXP-01: Danh sách khoản chi toàn chuỗi (chỉ đọc), lọc theo cơ sở, danh mục, trạng thái
     * và khoảng ngày chi.
     */
    @GetMapping
    @Operation(summary = "API-DIR-EXP-01: Danh sách khoản chi toàn chuỗi (chỉ đọc)")
    public ResponseEntity<ApiResponse<List<DirectorExpenseListItemResponse>>> listExpenses(
            @RequestParam(required = false) String homestayId,
            @RequestParam(required = false) String categoryId,
            @RequestParam(required = false, defaultValue = "ALL") String status,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size,
            @RequestParam(defaultValue = "expenseDate,desc") String sort
    ) {
        int safePage = Math.max(0, page);
        int safeSize = Math.max(MIN_PAGE_SIZE, Math.min(MAX_PAGE_SIZE, size));
        Pageable pageable = PageRequest.of(safePage, safeSize, parseSort(sort));

        Page<DirectorExpenseListItemResponse> result = auditService.listExpenses(
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ"),
                parseOptionalId(categoryId, "INVALID_CATEGORY_ID", "categoryId phải là số nguyên hợp lệ"),
                parseStatus(status),
                parseOptionalDate(fromDate),
                parseOptionalDate(toDate),
                pageable
        );

        PageMeta meta = PageMeta.builder()
                .page(result.getNumber())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .first(result.isFirst())
                .last(result.isLast())
                .build();

        return ResponseEntity.ok(ApiResponse.ok(result.getContent(), meta));
    }

    /**
     * API-DIR-EXP-02: Tổng hợp số lượng và số tiền hiệu lực / đã hủy theo phạm vi lọc kiểm toán hiện tại.
     */
    @GetMapping("/summary")
    @Operation(summary = "API-DIR-EXP-02: Tổng hợp kiểm toán chi phí toàn chuỗi")
    public ResponseEntity<ApiResponse<DirectorExpenseSummaryResponse>> getExpensesSummary(
            @RequestParam(required = false) String homestayId,
            @RequestParam(required = false) String categoryId,
            @RequestParam(required = false) String fromDate,
            @RequestParam(required = false) String toDate
    ) {
        DirectorExpenseSummaryResponse summary = auditService.getExpensesSummary(
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ"),
                parseOptionalId(categoryId, "INVALID_CATEGORY_ID", "categoryId phải là số nguyên hợp lệ"),
                parseOptionalDate(fromDate),
                parseOptionalDate(toDate)
        );
        return ResponseEntity.ok(ApiResponse.ok(summary));
    }

    /**
     * API-DIR-EXP-03: Danh sách danh mục chi phí theo cơ sở (hoặc toàn chuỗi) để lọc kiểm toán.
     */
    @GetMapping("/categories")
    @Operation(summary = "API-DIR-EXP-03: Danh mục chi phí toàn chuỗi phục vụ bộ lọc kiểm toán")
    public ResponseEntity<ApiResponse<List<DirectorExpenseCategoryOptionResponse>>> getExpenseCategories(
            @RequestParam(required = false) String homestayId
    ) {
        List<DirectorExpenseCategoryOptionResponse> categories = auditService.getExpenseCategories(
                parseOptionalId(homestayId, "INVALID_HOMESTAY_ID", "homestayId phải là số nguyên hợp lệ")
        );
        return ResponseEntity.ok(ApiResponse.ok(categories));
    }

    /**
     * API-DIR-EXP-AUDIT-01: Xem lịch sử tạo / sửa / hủy (chỉ đọc) của một khoản chi bất kỳ.
     */
    @GetMapping("/{expenseId}/history")
    @Operation(summary = "API-DIR-EXP-AUDIT-01: Xem lịch sử khoản chi (chỉ đọc)")
    public ResponseEntity<ApiResponse<List<ExpenseAuditLogResponse>>> getExpenseHistory(
            @PathVariable Long expenseId
    ) {
        return ResponseEntity.ok(ApiResponse.ok(auditService.getExpenseHistory(expenseId)));
    }

    private Long parseOptionalId(String value, String errorCode, String message) {
        if (value == null || value.isBlank()) return null;
        try {
            return Long.parseLong(value.trim());
        } catch (NumberFormatException exception) {
            throw BusinessException.badRequest(errorCode, message);
        }
    }

    private LocalDate parseOptionalDate(String value) {
        if (value == null || value.isBlank()) return null;
        try {
            return LocalDate.parse(value.trim());
        } catch (DateTimeParseException exception) {
            throw BusinessException.badRequest("INVALID_DATE_RANGE", "Ngày phải theo định dạng YYYY-MM-DD");
        }
    }

    private ExpenseStatusFilter parseStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return ExpenseStatusFilter.ALL;
        }
        try {
            return ExpenseStatusFilter.valueOf(rawStatus.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw BusinessException.badRequest("INVALID_STATUS", "status chỉ nhận ALL, ACTIVE hoặc CANCELLED");
        }
    }

    private Sort parseSort(String sort) {
        String[] parts = sort == null ? new String[0] : sort.trim().split(",", 2);
        String property = parts.length > 0 && !parts[0].trim().isEmpty() ? parts[0].trim() : "expenseDate";
        if (!ALLOWED_SORT_FIELDS.contains(property)) {
            throw BusinessException.badRequest("INVALID_SORT", "Trường sort không được hỗ trợ");
        }
        Sort.Direction direction = Sort.Direction.DESC;
        if (parts.length > 1) {
            try {
                direction = Sort.Direction.fromString(parts[1].trim());
            } catch (IllegalArgumentException exception) {
                throw BusinessException.badRequest("INVALID_SORT", "Chiều sort chỉ nhận asc hoặc desc");
            }
        }
        // Thêm id DESC làm tiêu chí phụ để thứ tự phân trang ổn định khi trùng ngày chi
        return Sort.by(direction, property).and(Sort.by(Sort.Direction.DESC, "id"));
    }
}
