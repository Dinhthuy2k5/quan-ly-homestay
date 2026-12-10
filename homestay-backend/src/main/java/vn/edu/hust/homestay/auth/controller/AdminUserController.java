package vn.edu.hust.homestay.auth.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.hust.homestay.auth.dto.AdminResetPasswordResponse;
import vn.edu.hust.homestay.auth.dto.AdminUserSummaryResponse;
import vn.edu.hust.homestay.auth.dto.CreateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.ResetAdminUserPasswordRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserStatusRequest;
import vn.edu.hust.homestay.auth.security.UserPrincipal;
import vn.edu.hust.homestay.auth.service.AdminUserService;
import vn.edu.hust.homestay.common.response.ApiResponse;
import vn.edu.hust.homestay.common.response.PageMeta;
import vn.edu.hust.homestay.common.response.PagedResult;

import java.util.List;

/**
 * Controller quản trị tài khoản toàn hệ thống dành riêng cho Quản trị viên (ADMIN):
 * - API-ADM-01: GET /api/v1/admin/users
 * - API-ADM-02: POST /api/v1/admin/users
 * - API-ADM-03: PATCH /api/v1/admin/users/{userId}
 * - API-ADM-04: PATCH /api/v1/admin/users/{userId}/status
 * - API-ADM-05: POST /api/v1/admin/users/{userId}/reset-password
 */
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Admin — Users", description = "Các API quản trị tài khoản người dùng toàn hệ thống")
public class AdminUserController {

    private final AdminUserService adminUserService;

    public AdminUserController(AdminUserService adminUserService) {
        this.adminUserService = adminUserService;
    }

    /** API-ADM-01: Danh sách toàn bộ tài khoản (4 vai trò), hỗ trợ lọc role, status, tìm kiếm và phân trang. */
    @GetMapping
    @Operation(summary = "API-ADM-01: Danh sách tài khoản toàn hệ thống")
    public ResponseEntity<ApiResponse<List<AdminUserSummaryResponse>>> listUsers(
            @RequestParam(required = false) String role,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String keyword,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        PagedResult<AdminUserSummaryResponse> result = adminUserService.listUsers(
                role, status, keyword, page, size);

        PageMeta meta = PageMeta.builder()
                .page(result.getPage())
                .size(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .first(result.getPage() == 0)
                .last(result.getTotalPages() == 0 || result.getPage() >= result.getTotalPages() - 1)
                .build();

        return ResponseEntity.ok(ApiResponse.ok(result.getItems(), meta));
    }

    /** API-ADM-02: Tạo mới tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR), không gán homestay. */
    @PostMapping
    @Operation(summary = "API-ADM-02: Tạo tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR)")
    public ResponseEntity<ApiResponse<AdminUserSummaryResponse>> createInternalUser(
            @Valid @RequestBody CreateAdminUserRequest request
    ) {
        AdminUserSummaryResponse created = adminUserService.createInternalUser(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.ok(created));
    }

    /** API-ADM-03: Cập nhật thông tin cơ bản (họ tên, số điện thoại) của tài khoản. */
    @PatchMapping("/{userId}")
    @Operation(summary = "API-ADM-03: Cập nhật thông tin cơ bản của tài khoản")
    public ResponseEntity<ApiResponse<AdminUserSummaryResponse>> updateUserBasicInfo(
            @PathVariable Long userId,
            @Valid @RequestBody UpdateAdminUserRequest request
    ) {
        AdminUserSummaryResponse updated = adminUserService.updateUserBasicInfo(userId, request);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    /** API-ADM-04: Khóa hoặc mở khóa tài khoản (áp dụng cho cả nội bộ và CUSTOMER, tự thu hồi refresh token khi khóa). */
    @PatchMapping("/{userId}/status")
    @Operation(summary = "API-ADM-04: Khóa hoặc mở khóa tài khoản")
    public ResponseEntity<ApiResponse<AdminUserSummaryResponse>> updateUserStatus(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long userId,
            @Valid @RequestBody UpdateAdminUserStatusRequest request
    ) {
        AdminUserSummaryResponse updated = adminUserService.updateUserStatus(principal, userId, request);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }

    /** API-ADM-05: Đặt lại mật khẩu hộ người dùng và thu hồi toàn bộ phiên đăng nhập cũ. */
    @PostMapping("/{userId}/reset-password")
    @Operation(summary = "API-ADM-05: Đặt lại mật khẩu cho người dùng")
    public ResponseEntity<ApiResponse<AdminResetPasswordResponse>> resetUserPassword(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable Long userId,
            @Valid @RequestBody ResetAdminUserPasswordRequest request
    ) {
        AdminResetPasswordResponse response = adminUserService.resetUserPassword(principal, userId, request);
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
