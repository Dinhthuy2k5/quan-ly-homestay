package vn.edu.hust.homestay.auth.service;

import jakarta.persistence.EntityManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.auth.dto.AdminResetPasswordResponse;
import vn.edu.hust.homestay.auth.dto.AdminUserSummaryResponse;
import vn.edu.hust.homestay.auth.dto.CreateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.ResetAdminUserPasswordRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserStatusRequest;
import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.auth.repository.PasswordResetTokenRepository;
import vn.edu.hust.homestay.auth.repository.RefreshTokenRepository;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.auth.security.UserPrincipal;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.common.response.PagedResult;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.MAX_PAGE_SIZE;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.MIN_PAGE_SIZE;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.PASSWORD_MIN_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_FULL_NAME_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.USER_PHONE_REGEX;

/**
 * Service quản trị tài khoản hệ thống dành riêng cho Quản trị viên (ADMIN).
 * - API-ADM-01: GET /api/v1/admin/users (Danh sách toàn bộ tài khoản cả 4 vai trò).
 * - API-ADM-02: POST /api/v1/admin/users (Tạo tài khoản nội bộ: MANAGER, ADMIN, DIRECTOR).
 * - API-ADM-03: PATCH /api/v1/admin/users/{userId} (Cập nhật thông tin cơ bản: họ tên, số điện thoại).
 * - API-ADM-04: PATCH /api/v1/admin/users/{userId}/status (Khóa / mở khóa tài khoản và thu hồi refresh token).
 * - API-ADM-05: POST /api/v1/admin/users/{userId}/reset-password (Đặt lại mật khẩu hộ người dùng và thu hồi phiên cũ).
 */
@Service
public class AdminUserService {

    private static final Set<Role> ALLOWED_INTERNAL_ROLES = EnumSet.of(Role.MANAGER, Role.ADMIN, Role.DIRECTOR);
    private static final Pattern PHONE_PATTERN = Pattern.compile(USER_PHONE_REGEX);

    private final UserRepository userRepository;
    private final HomestayRepository homestayRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final EntityManager entityManager;

    public AdminUserService(
            UserRepository userRepository,
            HomestayRepository homestayRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordResetTokenRepository passwordResetTokenRepository,
            PasswordEncoder passwordEncoder,
            EntityManager entityManager
    ) {
        this.userRepository = userRepository;
        this.homestayRepository = homestayRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordResetTokenRepository = passwordResetTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.entityManager = entityManager;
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

    /**
     * API-ADM-02: Tạo mới tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR).
     * - Từ chối tạo tài khoản CUSTOMER (khách tự đăng ký công khai).
     * - Bắt buộc có SĐT hợp lệ khi vai trò là MANAGER (khớp constraint ck_users_manager_phone).
     * - Không gán homestayId trong API này (Director phân công Manager ở API quản lý homestay).
     */
    @Transactional
    public AdminUserSummaryResponse createInternalUser(CreateAdminUserRequest request) {
        Role targetRole = parseInternalRole(request.getRole());

        String cleanEmail = request.getEmail().trim().toLowerCase(Locale.ROOT);
        String cleanFullName = request.getFullName().trim();
        String rawPassword = request.getPassword();
        if (rawPassword == null || rawPassword.length() < PASSWORD_MIN_LENGTH || rawPassword.length() > PASSWORD_MAX_LENGTH) {
            throw BusinessException.badRequest(
                    "PASSWORD_POLICY_VIOLATION",
                    "Mật khẩu phải từ " + PASSWORD_MIN_LENGTH + " đến " + PASSWORD_MAX_LENGTH + " ký tự"
            );
        }

        String normalizedPhone = normalizeAndValidatePhone(request.getPhone(), targetRole == Role.MANAGER);

        if (userRepository.existsByEmail(cleanEmail)) {
            throw BusinessException.conflict(
                    "EMAIL_ALREADY_EXISTS",
                    "Email này đã được sử dụng bởi một tài khoản khác"
            );
        }

        User user = User.builder()
                .email(cleanEmail)
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName(cleanFullName)
                .phone(normalizedPhone)
                .role(targetRole)
                .status(UserStatus.ACTIVE)
                .homestayId(null)
                .build();

        User saved = saveWithUniqueEmailGuard(user);
        entityManager.refresh(saved);
        return AdminUserSummaryResponse.from(saved, null);
    }

    /**
     * API-ADM-03: Cập nhật thông tin cơ bản (họ tên, số điện thoại) cho bất kỳ tài khoản nào.
     * - Không thay đổi email, vai trò, trạng thái hay homestayId.
     * - Bắt buộc giữ SĐT hợp lệ đối với MANAGER và CUSTOMER (khớp constraint ck_users_manager_phone / ck_users_customer_phone).
     * - Cho phép xóa SĐT (gửi chuỗi rỗng "") đối với ADMIN và DIRECTOR.
     */
    @Transactional
    public AdminUserSummaryResponse updateUserBasicInfo(Long userId, UpdateAdminUserRequest request) {
        if (userId == null || userId <= 0) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Mã tài khoản không hợp lệ");
        }
        if (request == null || (request.getFullName() == null && request.getPhone() == null)) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Cần cung cấp ít nhất một thông tin (họ tên hoặc số điện thoại) để cập nhật"
            );
        }

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> BusinessException.notFound(
                        "USER_NOT_FOUND",
                        "Không tìm thấy tài khoản người dùng"
                ));

        if (request.getFullName() != null) {
            String trimmedName = request.getFullName().trim();
            if (trimmedName.isEmpty()) {
                throw BusinessException.badRequest("VALIDATION_ERROR", "Họ và tên không được để trống");
            }
            if (trimmedName.length() > USER_FULL_NAME_MAX_LENGTH) {
                throw BusinessException.badRequest(
                        "VALIDATION_ERROR",
                        "Họ và tên không được vượt quá " + USER_FULL_NAME_MAX_LENGTH + " ký tự"
                );
            }
            user.setFullName(trimmedName);
        }

        if (request.getPhone() != null) {
            boolean phoneRequired = user.getRole() == Role.MANAGER || user.getRole() == Role.CUSTOMER;
            String normalizedPhone = normalizeAndValidatePhone(request.getPhone(), phoneRequired);
            user.setPhone(normalizedPhone);
        }

        User saved = userRepository.saveAndFlush(user);
        entityManager.refresh(saved);

        Homestay assignedHomestay = (saved.getRole() == Role.MANAGER && saved.getHomestayId() != null)
                ? homestayRepository.findById(saved.getHomestayId()).orElse(null)
                : null;

        return AdminUserSummaryResponse.from(saved, assignedHomestay);
    }

    /**
     * API-ADM-04: Khóa hoặc mở khóa bất kỳ tài khoản nào (cả nội bộ lẫn CUSTOMER).
     * - Chặn khóa tài khoản ADMIN đang hoạt động cuối cùng (CANNOT_LOCK_LAST_ADMIN) với khóa ghi nhóm chống Write Skew.
     * - Chặn Admin tự khóa chính tài khoản đang đăng nhập (CANNOT_LOCK_SELF).
     * - Khi chuyển sang LOCKED: thu hồi ngay toàn bộ refresh_tokens còn hiệu lực của tài khoản đó.
     * - Không tự ý gỡ homestay_id của Manager (Giám đốc sẽ điều chuyển/gỡ tại màn hình quản lý cơ sở).
     */
    @Transactional
    public AdminUserSummaryResponse updateUserStatus(
            UserPrincipal principal,
            Long userId,
            UpdateAdminUserStatusRequest request
    ) {
        if (principal == null || principal.getId() == null) {
            throw BusinessException.unauthorized("UNAUTHORIZED", "Vui lòng đăng nhập bằng tài khoản Quản trị viên");
        }
        if (userId == null || userId <= 0) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Mã tài khoản không hợp lệ");
        }
        if (request == null || request.getStatus() == null || request.getStatus().isBlank()) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Trạng thái tài khoản chỉ hỗ trợ ACTIVE hoặc LOCKED"
            );
        }

        UserStatus nextStatus = parseRequiredStatus(request.getStatus());

        User user;
        if (nextStatus == UserStatus.LOCKED) {
            User probe = userRepository.findById(userId)
                    .orElseThrow(() -> BusinessException.notFound(
                            "USER_NOT_FOUND",
                            "Không tìm thấy tài khoản người dùng"
                    ));
            if (probe.getRole() == Role.ADMIN) {
                // Khóa toàn bộ các dòng ADMIN đang ACTIVE theo thứ tự ID tăng dần TRƯỚC khi khóa riêng lẻ
                // để vừa chống Write Skew vừa đảm bảo thứ tự khóa thống nhất tránh Deadlock.
                List<User> activeAdmins = userRepository.findByRoleAndStatusForUpdate(Role.ADMIN, UserStatus.ACTIVE);
                user = activeAdmins.stream()
                        .filter(a -> Objects.equals(a.getId(), userId))
                        .findFirst()
                        .orElseGet(() -> userRepository.findByIdForUpdate(userId)
                                .orElseThrow(() -> BusinessException.notFound(
                                        "USER_NOT_FOUND",
                                        "Không tìm thấy tài khoản người dùng"
                                )));
                if (user.getStatus() == UserStatus.ACTIVE && activeAdmins.size() <= 1) {
                    throw BusinessException.conflict(
                            "CANNOT_LOCK_LAST_ADMIN",
                            "Không thể khóa tài khoản Quản trị viên hoạt động cuối cùng của hệ thống"
                    );
                }
            } else {
                user = userRepository.findByIdForUpdate(userId)
                        .orElseThrow(() -> BusinessException.notFound(
                                "USER_NOT_FOUND",
                                "Không tìm thấy tài khoản người dùng"
                        ));
            }
            if (Objects.equals(principal.getId(), user.getId())) {
                throw BusinessException.conflict(
                        "CANNOT_LOCK_SELF",
                        "Bạn không thể tự khóa tài khoản Quản trị viên đang đăng nhập"
                );
            }
        } else {
            user = userRepository.findByIdForUpdate(userId)
                    .orElseThrow(() -> BusinessException.notFound(
                            "USER_NOT_FOUND",
                            "Không tìm thấy tài khoản người dùng"
                    ));
        }

        user.setStatus(nextStatus);
        User saved = userRepository.saveAndFlush(user);
        entityManager.refresh(saved);

        if (nextStatus == UserStatus.LOCKED) {
            refreshTokenRepository.revokeAllByUserId(saved.getId(), LocalDateTime.now(ZoneOffset.UTC));
        }

        Homestay assignedHomestay = (saved.getRole() == Role.MANAGER && saved.getHomestayId() != null)
                ? homestayRepository.findById(saved.getHomestayId()).orElse(null)
                : null;

        return AdminUserSummaryResponse.from(saved, assignedHomestay);
    }

    /**
     * API-ADM-05: Quản trị viên đặt lại mật khẩu tạm thời cho tài khoản người dùng khác.
     * - Chặn tự đặt lại mật khẩu chính mình (CANNOT_RESET_OWN_PASSWORD) — tự đổi qua trang Tài khoản cá nhân.
     * - Băm BCrypt mật khẩu mới, thu hồi toàn bộ refresh_tokens cũ và vô hiệu hóa mọi password_reset_tokens chưa dùng.
     */
    @Transactional
    public AdminResetPasswordResponse resetUserPassword(
            UserPrincipal principal,
            Long userId,
            ResetAdminUserPasswordRequest request
    ) {
        if (principal == null || principal.getId() == null) {
            throw BusinessException.unauthorized("UNAUTHORIZED", "Vui lòng đăng nhập bằng tài khoản Quản trị viên");
        }
        if (userId == null || userId <= 0) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "Mã tài khoản không hợp lệ");
        }
        if (Objects.equals(principal.getId(), userId)) {
            throw BusinessException.conflict(
                    "CANNOT_RESET_OWN_PASSWORD",
                    "Vui lòng sử dụng chức năng Đổi mật khẩu tại trang Tài khoản cá nhân để đổi mật khẩu của chính mình"
            );
        }

        String newPassword = request == null ? null : request.getNewPassword();
        if (newPassword == null || newPassword.length() < PASSWORD_MIN_LENGTH || newPassword.length() > PASSWORD_MAX_LENGTH) {
            throw BusinessException.badRequest(
                    "PASSWORD_POLICY_VIOLATION",
                    "Mật khẩu mới phải từ " + PASSWORD_MIN_LENGTH + " đến " + PASSWORD_MAX_LENGTH + " ký tự"
            );
        }

        User user = userRepository.findByIdForUpdate(userId)
                .orElseThrow(() -> BusinessException.notFound(
                        "USER_NOT_FOUND",
                        "Không tìm thấy tài khoản người dùng"
                ));

        LocalDateTime nowUtc = LocalDateTime.now(ZoneOffset.UTC);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        User saved = userRepository.saveAndFlush(user);
        entityManager.refresh(saved);

        refreshTokenRepository.revokeAllByUserId(saved.getId(), nowUtc);
        passwordResetTokenRepository.invalidateAllUnusedByUserId(saved.getId(), nowUtc);

        return AdminResetPasswordResponse.from(saved);
    }

    private UserStatus parseRequiredStatus(String raw) {
        UserStatus parsed = parseOptionalStatus(raw);
        if (parsed == null) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Trạng thái tài khoản chỉ hỗ trợ ACTIVE hoặc LOCKED"
            );
        }
        return parsed;
    }

    private Role parseInternalRole(String raw) {
        if (raw == null || raw.isBlank()) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Vai trò tài khoản không được để trống"
            );
        }
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        Role parsed;
        try {
            parsed = Role.valueOf(normalized);
        } catch (IllegalArgumentException exception) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Vai trò tài khoản không hợp lệ. Chỉ hỗ trợ MANAGER, ADMIN hoặc DIRECTOR"
            );
        }
        if (!ALLOWED_INTERNAL_ROLES.contains(parsed)) {
            throw BusinessException.badRequest(
                    "INVALID_INTERNAL_ROLE",
                    "Chỉ cho phép tạo tài khoản nội bộ (MANAGER, ADMIN, DIRECTOR). Tài khoản khách hàng được đăng ký công khai"
            );
        }
        return parsed;
    }

    private String normalizeAndValidatePhone(String rawPhone, boolean required) {
        String normalized = normalizeOptionalText(rawPhone);
        if (normalized == null) {
            if (required) {
                throw BusinessException.badRequest(
                        "VALIDATION_ERROR",
                        "Số điện thoại là bắt buộc đối với tài khoản Quản lý cơ sở (MANAGER) và Khách hàng (CUSTOMER)"
                );
            }
            return null;
        }
        if (!PHONE_PATTERN.matcher(normalized).matches()) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Số điện thoại không đúng định dạng (phải gồm 10 chữ số và bắt đầu bằng số 0, ví dụ: 0901234567)"
            );
        }
        return normalized;
    }

    private User saveWithUniqueEmailGuard(User user) {
        try {
            return userRepository.saveAndFlush(user);
        } catch (DataIntegrityViolationException exception) {
            String detail = exception.getMostSpecificCause() != null
                    ? exception.getMostSpecificCause().getMessage()
                    : exception.getMessage();
            if (detail != null && detail.toLowerCase(Locale.ROOT).contains("uq_users_email")) {
                throw BusinessException.conflict(
                        "EMAIL_ALREADY_EXISTS",
                        "Email này đã được sử dụng bởi một tài khoản khác"
                );
            }
            throw exception;
        }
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
