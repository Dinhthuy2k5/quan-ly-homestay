package vn.edu.hust.homestay.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MIN_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_EMAIL_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_EMAIL_REGEX;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_FULL_NAME_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_PHONE_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_PHONE_REGEX;

/**
 * Mã API: API-ADM-02 (POST /api/v1/admin/users).
 * DTO tạo tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR) bởi Quản trị viên.
 * Không nhận homestayId — việc phân công cơ sở cho Manager do Giám đốc thực hiện.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CreateAdminUserRequest {

    @NotBlank(message = "Email không được để trống")
    @Size(max = USER_EMAIL_MAX_LENGTH, message = "Email không được vượt quá " + USER_EMAIL_MAX_LENGTH + " ký tự")
    @Pattern(
            regexp = USER_EMAIL_REGEX,
            message = "Email không đúng định dạng (ví dụ: manager.danang@homestay.vn)"
    )
    private String email;

    @NotBlank(message = "Mật khẩu không được để trống")
    @Size(
            min = PASSWORD_MIN_LENGTH,
            max = PASSWORD_MAX_LENGTH,
            message = "Mật khẩu phải từ " + PASSWORD_MIN_LENGTH + " đến " + PASSWORD_MAX_LENGTH + " ký tự"
    )
    private String password;

    @NotBlank(message = "Họ và tên không được để trống")
    @Size(max = USER_FULL_NAME_MAX_LENGTH, message = "Họ và tên không được vượt quá " + USER_FULL_NAME_MAX_LENGTH + " ký tự")
    private String fullName;

    @Size(max = USER_PHONE_MAX_LENGTH, message = "Số điện thoại không được vượt quá " + USER_PHONE_MAX_LENGTH + " ký tự")
    @Pattern(
            regexp = USER_PHONE_REGEX,
            message = "Số điện thoại không đúng định dạng (phải gồm 10 chữ số và bắt đầu bằng số 0, ví dụ: 0901234567)"
    )
    private String phone;

    @NotBlank(message = "Vai trò tài khoản không được để trống")
    private String role;
}
