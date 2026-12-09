package vn.edu.hust.homestay.auth.dto;

import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * Mã API: API-ADM-01 (GET /api/v1/admin/users).
 * Thông tin tóm tắt tài khoản trả về cho Quản trị viên (Admin),
 * kèm thông tin cơ sở đang phụ trách (chỉ đọc) đối với tài khoản MANAGER.
 */
public record AdminUserSummaryResponse(
        Long id,
        String email,
        String fullName,
        String phone,
        Role role,
        UserStatus status,
        Long homestayId,
        String homestayName,
        HomestayStatus homestayStatus,
        Instant createdAt,
        Instant updatedAt
) {
    public static AdminUserSummaryResponse from(User user, Homestay assignedHomestay) {
        Long homestayId = user.getRole() == Role.MANAGER ? user.getHomestayId() : null;
        String homestayName = (homestayId != null && assignedHomestay != null)
                ? assignedHomestay.getName()
                : null;
        HomestayStatus homestayStatus = (homestayId != null && assignedHomestay != null)
                ? assignedHomestay.getStatus()
                : null;

        return new AdminUserSummaryResponse(
                user.getId(),
                user.getEmail(),
                user.getFullName(),
                user.getPhone(),
                user.getRole(),
                user.getStatus(),
                homestayId,
                homestayName,
                homestayStatus,
                toUtcInstant(user.getCreatedAt()),
                toUtcInstant(user.getUpdatedAt())
        );
    }

    private static Instant toUtcInstant(LocalDateTime dateTime) {
        return dateTime == null ? null : dateTime.toInstant(ZoneOffset.UTC);
    }
}
