package vn.edu.hust.homestay.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MIN_LENGTH;

/**
 * Mã API: API-ADM-05 (POST /api/v1/admin/users/{userId}/reset-password).
 * DTO cấp lại mật khẩu mới cho tài khoản người dùng bởi Quản trị viên.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ResetAdminUserPasswordRequest {

    @NotBlank(message = "Mật khẩu mới không được để trống")
    @Size(
            min = PASSWORD_MIN_LENGTH,
            max = PASSWORD_MAX_LENGTH,
            message = "Mật khẩu mới phải từ " + PASSWORD_MIN_LENGTH + " đến " + PASSWORD_MAX_LENGTH + " ký tự"
    )
    private String newPassword;
}
