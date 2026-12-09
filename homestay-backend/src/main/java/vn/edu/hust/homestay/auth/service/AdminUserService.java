package vn.edu.hust.homestay.auth.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.auth.dto.AdminUserSummaryResponse;
import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.common.response.PagedResult;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.MAX_PAGE_SIZE;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.MIN_PAGE_SIZE;

/**
 * Service quản trị tài khoản hệ thống dành riêng cho Quản trị viên (ADMIN).
 * - API-ADM-01: GET /api/v1/admin/users (Danh sách toàn bộ tài khoản cả 4 vai trò).
 */
@Service
public class AdminUserService {

    private final UserRepository userRepository;
    private final HomestayRepository homestayRepository;

    public AdminUserService(
            UserRepository userRepository,
            HomestayRepository homestayRepository
    ) {
        this.userRepository = userRepository;
        this.homestayRepository = homestayRepository;
    }

    /**
     * API-ADM-01: Tra cứu danh sách tài khoản toàn hệ thống (CUSTOMER, MANAGER, ADMIN, DIRECTOR),
     * hỗ trợ lọc theo role, status, tìm kiếm theo tên/email/SĐT và phân trang.
     * Đối với tài khoản MANAGER đã được phân công, tải kèm tên & trạng thái cơ sở theo lô (tránh N+1).
     */
    @Transactional(readOnly = true)
    public PagedResult<AdminUserSummaryResponse> listUsers(
            String rawRole,
            String rawStatus,
            String keyword,
            int page,
            int size
    ) {
        Role roleFilter = parseOptionalRole(rawRole);
        UserStatus statusFilter = parseOptionalStatus(rawStatus);
        String normalizedKeyword = normalizeOptionalText(keyword);

        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(MIN_PAGE_SIZE, size), MAX_PAGE_SIZE);
        Pageable pageable = PageRequest.of(safePage, safeSize);

        Page<User> userPage = userRepository.searchUsersForAdmin(
                roleFilter,
                statusFilter,
                normalizedKeyword,
                pageable
        );

        List<User> users = userPage.getContent();
        if (users.isEmpty()) {
            return PagedResult.of(userPage, List.of());
        }

        Set<Long> assignedHomestayIds = users.stream()
                .filter(u -> u.getRole() == Role.MANAGER)
                .map(User::getHomestayId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());

        Map<Long, Homestay> homestayById = assignedHomestayIds.isEmpty()
                ? Map.of()
                : homestayRepository.findAllById(assignedHomestayIds).stream()
                        .collect(Collectors.toMap(Homestay::getId, Function.identity(), (a, b) -> a));

        List<AdminUserSummaryResponse> items = users.stream()
                .map(user -> AdminUserSummaryResponse.from(
                        user,
                        user.getHomestayId() == null ? null : homestayById.get(user.getHomestayId())
                ))
                .toList();

        return PagedResult.of(userPage, items);
    }

    private Role parseOptionalRole(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return Role.valueOf(normalized);
        } catch (IllegalArgumentException exception) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Vai trò tài khoản chỉ hỗ trợ CUSTOMER, MANAGER, ADMIN hoặc DIRECTOR"
            );
        }
    }

    private UserStatus parseOptionalStatus(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        try {
            return UserStatus.valueOf(normalized);
        } catch (IllegalArgumentException exception) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Trạng thái tài khoản chỉ hỗ trợ ACTIVE hoặc LOCKED"
            );
        }
    }

    private String normalizeOptionalText(String raw) {
        if (raw == null) {
            return null;
        }
        String trimmed = raw.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
