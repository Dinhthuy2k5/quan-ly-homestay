package vn.edu.hust.homestay.policy.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.hust.homestay.auth.security.UserPrincipal;
import vn.edu.hust.homestay.common.response.ApiResponse;
import vn.edu.hust.homestay.policy.dto.DirectorPolicySettingResponse;
import vn.edu.hust.homestay.policy.dto.UpdateDirectorPolicyRequest;
import vn.edu.hust.homestay.policy.service.DirectorPolicyService;

import java.util.List;

/**
 * Controller quản lý chính sách toàn công ty dành cho Giám đốc (DIRECTOR):
 * - API-DIR-POL-01: GET /api/v1/director/policies
 * - API-DIR-POL-02: PUT /api/v1/director/policies/{group}/{key}
 */
@RestController
@RequestMapping("/api/v1/director/policies")
@PreAuthorize("hasRole('DIRECTOR')")
@Tag(name = "Director — Policies", description = "Các API xem và cấu hình chính sách toàn công ty")
public class DirectorPolicyController {

    private final DirectorPolicyService directorPolicyService;

    public DirectorPolicyController(DirectorPolicyService directorPolicyService) {
        this.directorPolicyService = directorPolicyService;
    }

    /** API-DIR-POL-01: Xem danh sách chính sách toàn công ty, gom nhóm theo policyGroup (hỗ trợ lọc ?policyGroup=...). */
    @GetMapping
    @Operation(summary = "API-DIR-POL-01: Xem chính sách toàn công ty")
    public ResponseEntity<ApiResponse<List<DirectorPolicySettingResponse>>> listPolicies(
            @RequestParam(required = false) String policyGroup
    ) {
        List<DirectorPolicySettingResponse> policies = directorPolicyService.listPolicies(policyGroup);
        return ResponseEntity.ok(ApiResponse.ok(policies));
    }

    /**
     * API-DIR-POL-02: Cập nhật giá trị (và mô tả tùy chọn) cho một chính sách toàn công ty.
     * Backend giữ valueType bất biến và kiểm tra miền giá trị cùng các ràng buộc chéo liên key.
     */
    @PutMapping("/{group}/{key}")
    @Operation(summary = "API-DIR-POL-02: Cập nhật chính sách toàn công ty")
    public ResponseEntity<ApiResponse<DirectorPolicySettingResponse>> updatePolicy(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable String group,
            @PathVariable String key,
            @RequestBody(required = false) UpdateDirectorPolicyRequest body
    ) {
        DirectorPolicySettingResponse updated =
                directorPolicyService.updatePolicy(principal, group, key, body);
        return ResponseEntity.ok(ApiResponse.ok(updated));
    }
}
