package vn.edu.hust.homestay.booking.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.core.io.Resource;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.hust.homestay.auth.security.UserPrincipal;
import vn.edu.hust.homestay.booking.dto.ManagerAdjustBookingRequest;
import vn.edu.hust.homestay.booking.dto.ManagerAdjustBookingResponse;
import vn.edu.hust.homestay.booking.dto.ManagerBookingDetailResponse;
import vn.edu.hust.homestay.booking.dto.ManagerBookingSummaryResponse;
import vn.edu.hust.homestay.booking.dto.ManagerCreateBookingRequest;
import vn.edu.hust.homestay.booking.dto.ManagerCreateBookingResponse;
import vn.edu.hust.homestay.booking.dto.ManagerCustomerLookupResponse;
import vn.edu.hust.homestay.booking.dto.DepositReviewRequest;
import vn.edu.hust.homestay.booking.dto.DepositReviewResponse;
import vn.edu.hust.homestay.booking.dto.ManagerCancelBookingRequest;
import vn.edu.hust.homestay.booking.dto.ManagerCancelBookingResponse;
import vn.edu.hust.homestay.booking.dto.CheckInBookingRequest;
import vn.edu.hust.homestay.booking.dto.CheckInBookingResponse;
import vn.edu.hust.homestay.booking.dto.CheckOutBookingRequest;
import vn.edu.hust.homestay.booking.dto.CheckOutBookingResponse;
import vn.edu.hust.homestay.booking.dto.BookingBalanceResponse;
import vn.edu.hust.homestay.booking.dto.CustomerDepositProof;
import vn.edu.hust.homestay.booking.dto.ExtendStayPreviewResponse;
import vn.edu.hust.homestay.booking.dto.ExtendStayRequest;
import vn.edu.hust.homestay.booking.dto.ExtendStayResponse;
import vn.edu.hust.homestay.booking.dto.ManagerRecordDepositRequest;
import vn.edu.hust.homestay.booking.dto.ManagerRecordDepositResponse;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.booking.service.ManagerBookingService;
import vn.edu.hust.homestay.service.dto.ManagerBookServiceRequest;
import vn.edu.hust.homestay.service.dto.ManagerBookingServiceResponse;
import vn.edu.hust.homestay.common.exception.BusinessException;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.MAX_PAGE_SIZE;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.MIN_PAGE_SIZE;
import vn.edu.hust.homestay.common.response.ApiResponse;
import vn.edu.hust.homestay.common.response.PageMeta;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * Controller xử lý các API quản lý Booking của Manager:
 * - API-MGR-BOOK-01: GET /api/v1/manager/bookings (Danh sách booking cơ sở)
 */
@Tag(name = "Manager — Bookings", description = "Các API quản lý đơn đặt phòng tại cơ sở homestay")
@RestController
@RequestMapping("/api/v1/manager/bookings")
@PreAuthorize("hasRole('MANAGER')")
public class ManagerBookingController {

    private final ManagerBookingService managerBookingService;

    public ManagerBookingController(ManagerBookingService managerBookingService) {
        this.managerBookingService = managerBookingService;
    }

    /**
     * API-MGR-BOOK-01 — Danh sách booking cơ sở
     */
    @Operation(summary = "API-MGR-BOOK-01: Danh sách booking cơ sở")
    @GetMapping
    public ResponseEntity<ApiResponse<List<ManagerBookingSummaryResponse>>> getHomestayBookings(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) BookingStatus status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate toDate,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(defaultValue = "createdAt,desc") String sort
    ) {
        int validPage = Math.max(0, page);
        int boundedSize = Math.max(MIN_PAGE_SIZE, Math.min(MAX_PAGE_SIZE, size));
        Page<ManagerBookingSummaryResponse> result = managerBookingService.getHomestayBookings(
                principal,
                status,
                fromDate,
                toDate,
                keyword,
                PageRequest.of(validPage, boundedSize, parseSort(sort))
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
     * API-MGR-BOOK-02 — Đặt phòng hộ khách
     */
    @Operation(summary = "API-MGR-BOOK-02: Đặt phòng hộ khách")
    @PostMapping
    public ResponseEntity<ApiResponse<ManagerCreateBookingResponse>> createBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody ManagerCreateBookingRequest request
    ) {
        ManagerCreateBookingResponse response = managerBookingService.createBooking(principal, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(response));
    }

    @Operation(summary = "Tra cứu tài khoản khách hàng theo SĐT hoặc Email")
    @GetMapping("/customer-lookup")
    public ResponseEntity<ApiResponse<ManagerCustomerLookupResponse>> lookupCustomer(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String phone,
            @RequestParam(required = false) String email
    ) {
        return ResponseEntity.ok(ApiResponse.ok(managerBookingService.lookupCustomer(principal, phone, email)));
    }

    /**
     * API-MGR-BOOK-03 — Chi tiết booking
     */
    @Operation(summary = "API-MGR-BOOK-03: Chi tiết booking")
    @GetMapping("/{bookingId}")
    public ResponseEntity<ApiResponse<ManagerBookingDetailResponse>> getBookingDetail(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId
    ) {
        ManagerBookingDetailResponse response = managerBookingService.getBookingDetail(principal, bookingId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * API-MGR-BOOK-04 — Điều chỉnh booking
     */
    @Operation(summary = "API-MGR-BOOK-04: Điều chỉnh booking")
    @PatchMapping("/{bookingId}")
    public ResponseEntity<ApiResponse<ManagerAdjustBookingResponse>> adjustBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody ManagerAdjustBookingRequest request
    ) {
        ManagerAdjustBookingResponse response = managerBookingService.adjustBooking(principal, bookingId, request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @Operation(summary = "API-MGR-BOOK-05: Duyệt hoặc từ chối chứng từ đặt cọc")
    @PostMapping("/{bookingId}/deposit-review")
    public ResponseEntity<ApiResponse<DepositReviewResponse>> reviewDeposit(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody DepositReviewRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok(managerBookingService.reviewDeposit(principal, bookingId, request)));
    }

    /** API-PAY-02 — Ghi nhận khoản đặt cọc cho đơn do quản lý đặt hộ */
    @Operation(summary = "API-PAY-02: Ghi nhận khoản đặt cọc cho đơn do quản lý đặt hộ (tiền mặt hoặc chuyển khoản)")
    @PostMapping("/{bookingId}/payments")
    public ResponseEntity<ApiResponse<ManagerRecordDepositResponse>> recordDirectDeposit(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody ManagerRecordDepositRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok(managerBookingService.recordDirectDeposit(principal, bookingId, request)));
    }

    @Operation(summary = "API-MGR-BOOK-06: Hủy booking và tính khoản hoàn theo chính sách")
    @PostMapping("/{bookingId}/cancel")
    public ResponseEntity<ApiResponse<ManagerCancelBookingResponse>> cancelBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody ManagerCancelBookingRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok(managerBookingService.cancelBooking(principal, bookingId, request)));
    }

    @Operation(summary = "API-MGR-STAY-01: Ghi nhận khách check-in (nhận phòng)")
    @PostMapping("/{bookingId}/check-in")
    public ResponseEntity<ApiResponse<CheckInBookingResponse>> checkIn(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody(required = false) CheckInBookingRequest request
    ) {
        CheckInBookingResponse response = managerBookingService.checkIn(principal, bookingId, request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @Operation(summary = "API-MGR-STAY-02: Xác nhận khách trả phòng (Check-out) và quyết toán")
    @PostMapping("/{bookingId}/check-out")
    public ResponseEntity<ApiResponse<CheckOutBookingResponse>> checkOut(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody(required = false) CheckOutBookingRequest request
    ) {
        CheckOutBookingResponse response = managerBookingService.checkOut(principal, bookingId, request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @Operation(summary = "API-MGR-STAY-03 (Preview): Xem trước tình trạng phòng trống và chi phí khi gia hạn lưu trú")
    @GetMapping("/{bookingId}/extend-preview")
    public ResponseEntity<ApiResponse<ExtendStayPreviewResponse>> previewExtendStay(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @RequestParam String newCheckOutDate
    ) {
        LocalDate parsedDate;
        try {
            parsedDate = LocalDate.parse(newCheckOutDate.trim());
        } catch (Exception exception) {
            throw BusinessException.badRequest("INVALID_DATE_RANGE", "Ngày trả phòng mới phải theo định dạng YYYY-MM-DD");
        }
        return ResponseEntity.ok(ApiResponse.ok(
                managerBookingService.previewExtendStay(principal, bookingId, parsedDate)));
    }

    @Operation(summary = "API-MGR-STAY-03: Gia hạn lưu trú cho đơn đang CHECKED_IN")
    @PostMapping("/{bookingId}/extend")
    public ResponseEntity<ApiResponse<ExtendStayResponse>> extendStay(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody ExtendStayRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                managerBookingService.extendStay(principal, bookingId, request)));
    }

    @Operation(summary = "API-MGR-BOOK-07: Xem cân đối tài chính booking phục vụ check-out và quản lý lưu trú")
    @GetMapping("/{bookingId}/balance")
    public ResponseEntity<ApiResponse<BookingBalanceResponse>> getBookingBalance(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId
    ) {
        BookingBalanceResponse response = managerBookingService.getBookingBalance(principal, bookingId);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    @Operation(summary = "API-MGR-SVC-05: Đặt dịch vụ hộ khách")
    @PostMapping("/{bookingId}/services")
    public ResponseEntity<ApiResponse<ManagerBookingServiceResponse>> bookServiceForGuest(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @Valid @RequestBody ManagerBookServiceRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(
                managerBookingService.bookServiceForGuest(principal, bookingId, request)));
    }

    @Operation(summary = "API-MGR-SVC-06: Hủy dịch vụ hộ khách")
    @DeleteMapping("/{bookingId}/services/{bookingServiceId}")
    public ResponseEntity<ApiResponse<ManagerBookingServiceResponse>> cancelBookingServiceForGuest(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @PathVariable Long bookingServiceId
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                managerBookingService.cancelBookingServiceForGuest(principal, bookingId, bookingServiceId)));
    }

    @Operation(summary = "Lấy chứng từ đặt cọc của booking để Manager đối chiếu")
    @GetMapping("/{bookingId}/payments/{paymentId}/proof")
    public ResponseEntity<Resource> getDepositProof(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long bookingId,
            @PathVariable Long paymentId
    ) {
        CustomerDepositProof proof = managerBookingService.getDepositProof(principal, bookingId, paymentId);
        return ResponseEntity.ok()
                .contentType(proof.mediaType())
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        org.springframework.http.ContentDisposition.inline().filename(proof.filename()).build().toString())
                .body(proof.resource());
    }

    private Sort parseSort(String sort) {
        String[] parts = sort == null ? new String[0] : sort.trim().split(",", 2);
        String property = parts.length > 0 ? parts[0].trim() : "";
        if (!Set.of("createdAt", "checkInDate", "checkOutDate", "roomTotalPrice", "status", "id").contains(property)) {
            throw BusinessException.badRequest("INVALID_SORT", "Trường sort không được hỗ trợ");
        }

        Sort.Direction direction;
        try {
            direction = parts.length > 1 ? Sort.Direction.fromString(parts[1].trim()) : Sort.Direction.DESC;
        } catch (IllegalArgumentException e) {
            throw BusinessException.badRequest("INVALID_SORT", "Chiều sort chỉ nhận asc hoặc desc");
        }
        return Sort.by(direction, property);
    }
}
