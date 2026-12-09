package vn.edu.hust.homestay.auth.dto;

import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_FULL_NAME_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_PHONE_MAX_LENGTH;

/**
 * Mã API: API-ADM-03 (PATCH /api/v1/admin/users/{userId}).
 * DTO cập nhật từng phần thông tin cơ bản (họ tên, số điện thoại) của tài khoản bởi Quản trị viên.
 * - Trường null: giữ nguyên giá trị hiện tại.
 * - phone = "" (chuỗi rỗng): chỉ cho phép xóa SĐT đối với ADMIN/DIRECTOR; MANAGER và CUSTOMER bắt buộc có SĐT.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class UpdateAdminUserRequest {

    @Size(max = USER_FULL_NAME_MAX_LENGTH, message = "Họ và tên không được vượt quá " + USER_FULL_NAME_MAX_LENGTH + " ký tự")
    private String fullName;

    @Size(max = USER_PHONE_MAX_LENGTH, message = "Số điện thoại không được vượt quá " + USER_PHONE_MAX_LENGTH + " ký tự")
    private String phone;
}
