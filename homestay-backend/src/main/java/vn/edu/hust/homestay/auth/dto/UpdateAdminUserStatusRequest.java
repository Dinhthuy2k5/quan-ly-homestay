package vn.edu.hust.homestay.auth.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Mã API: API-ADM-04 (PATCH /api/v1/admin/users/{userId}/status).
 * DTO chuyển trạng thái khóa/mở khóa (ACTIVE / LOCKED) của tài khoản bởi Quản trị viên.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdateAdminUserStatusRequest {

    @NotBlank(message = "Trạng thái tài khoản không được để trống")
    private String status;
}
