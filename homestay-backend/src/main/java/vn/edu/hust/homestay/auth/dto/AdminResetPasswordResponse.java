package vn.edu.hust.homestay.auth.dto;

import vn.edu.hust.homestay.auth.entity.User;

import java.time.Instant;
import java.time.ZoneOffset;

/**
 * Mã API: API-ADM-05 (POST /api/v1/admin/users/{userId}/reset-password).
 * Phản hồi xác nhận đã đặt lại mật khẩu và thu hồi toàn bộ phiên đăng nhập cũ (không trả mật khẩu dạng văn bản).
 */
public record AdminResetPasswordResponse(
        Long userId,
        String email,
        boolean passwordReset,
        boolean sessionsRevoked,
        Instant updatedAt
) {
    public static AdminResetPasswordResponse from(User user) {
        return new AdminResetPasswordResponse(
                user.getId(),
                user.getEmail(),
                true,
                true,
                user.getUpdatedAt() == null ? null : user.getUpdatedAt().toInstant(ZoneOffset.UTC)
        );
    }
}
