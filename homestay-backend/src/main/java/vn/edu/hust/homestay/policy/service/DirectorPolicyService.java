package vn.edu.hust.homestay.policy.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.policy.dto.DirectorPolicySettingResponse;
import vn.edu.hust.homestay.policy.entity.PolicySetting;
import vn.edu.hust.homestay.policy.repository.PolicySettingRepository;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Service quản lý chính sách toàn công ty dành cho Giám đốc (DIRECTOR):
 * - API-DIR-POL-01: GET /api/v1/director/policies — trả danh sách policy_settings đã lưu,
 *   sắp xếp gom nhóm theo policyGroup và thứ tự nghiệp vụ ổn định, kèm thông tin người cập nhật cuối.
 */
@Service
public class DirectorPolicyService {

    /** Định dạng chuẩn mã nhóm chính sách (chữ hoa, số, dấu gạch dưới, tối đa 30 ký tự theo DB). */
    private static final Pattern POLICY_GROUP_PATTERN = Pattern.compile("^[A-Z0-9_]{1,30}$");

    /**
     * Thứ tự hiển thị chuẩn của các nhóm chính sách:
     * Map: policyGroup -> vị trí ưu tiên sắp xếp (nhóm chưa khai báo xếp cuối theo alphabet).
     */
    private static final Map<String, Integer> GROUP_ORDER = Map.of(
            "BOOKING", 0,
            "PAYMENT", 1,
            "STAY", 2,
            "CANCELLATION", 3
    );

    /**
     * Thứ tự hiển thị mạch lạc cho từng khóa chính sách trong nhóm:
     * Map: "POLICY_GROUP.policy_key" -> vị trí ưu tiên sắp xếp.
     */
    private static final Map<String, Integer> KEY_ORDER = Map.ofEntries(
            Map.entry("BOOKING.min_nights", 0),
            Map.entry("BOOKING.max_nights", 1),
            Map.entry("BOOKING.max_advance_days", 2),
            Map.entry("BOOKING.adjust_min_days_before", 3),
            Map.entry("PAYMENT.deposit_percent", 0),
            Map.entry("PAYMENT.hold_hours", 1),
            Map.entry("PAYMENT.final_payment_timing", 2),
            Map.entry("PAYMENT.bank_name", 3),
            Map.entry("PAYMENT.bank_account_number", 4),
            Map.entry("PAYMENT.bank_account_holder", 5),
            Map.entry("STAY.check_in_time", 0),
            Map.entry("STAY.check_out_deadline", 1),
            Map.entry("STAY.house_rules", 2),
            Map.entry("CANCELLATION.refund_rules", 0)
    );

    private final PolicySettingRepository policySettingRepository;
    private final UserRepository userRepository;

    public DirectorPolicyService(
            PolicySettingRepository policySettingRepository,
            UserRepository userRepository
    ) {
        this.policySettingRepository = policySettingRepository;
        this.userRepository = userRepository;
    }

    /**
     * API-DIR-POL-01: Lấy danh sách chính sách toàn công ty, hỗ trợ lọc tùy chọn theo policyGroup.
     * Trả mảng phẳng đã sắp xếp gom nhóm theo policyGroup và thứ tự khóa nghiệp vụ ổn định.
     */
    @Transactional(readOnly = true)
    public List<DirectorPolicySettingResponse> listPolicies(String rawPolicyGroup) {
        // Nhóm chính sách cần lọc đã chuẩn hóa viết hoa (null = lấy toàn bộ chính sách)
        String groupFilter = normalizeOptionalPolicyGroup(rawPolicyGroup);

        // Danh sách bản ghi policy_settings thô từ DB
        List<PolicySetting> rows = groupFilter == null
                ? policySettingRepository.findAll()
                : policySettingRepository.findByPolicyGroup(groupFilter);

        if (rows.isEmpty()) {
            return List.of();
        }

        // Tập userId của người cập nhật gần nhất để nạp batch họ tên (tránh truy vấn N+1)
        Set<Long> updaterIds = new HashSet<>();
        for (PolicySetting setting : rows) {
            if (setting.getUpdatedBy() != null) {
                updaterIds.add(setting.getUpdatedBy());
            }
        }

        // Map: userId -> họ tên tài khoản đã cập nhật chính sách gần nhất
        Map<Long, String> updaterNameById = updaterIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(updaterIds).stream()
                        .collect(Collectors.toMap(User::getId, User::getFullName, (a, b) -> a));

        // Bộ so sánh gom nhóm theo policyGroup trước, sau đó sắp xếp theo thứ tự key nghiệp vụ
        Comparator<PolicySetting> comparator = Comparator
                .comparingInt((PolicySetting s) -> GROUP_ORDER.getOrDefault(s.getPolicyGroup(), Integer.MAX_VALUE))
                .thenComparing(PolicySetting::getPolicyGroup, Comparator.nullsLast(String::compareTo))
                .thenComparingInt(s -> KEY_ORDER.getOrDefault(s.getPolicyGroup() + "." + s.getPolicyKey(), Integer.MAX_VALUE))
                .thenComparing(PolicySetting::getPolicyKey, Comparator.nullsLast(String::compareTo))
                .thenComparing(PolicySetting::getId, Comparator.nullsLast(Long::compareTo));

        return rows.stream()
                .sorted(comparator)
                .map(setting -> toResponse(setting, updaterNameById))
                .toList();
    }

    /** Chuyển đổi một bản ghi PolicySetting sang DTO, quy đổi updatedAt (DATETIME UTC) sang Instant chuẩn ISO-8601. */
    private DirectorPolicySettingResponse toResponse(
            PolicySetting setting,
            Map<Long, String> updaterNameById
    ) {
        Instant updatedAtUtc = setting.getUpdatedAt() == null
                ? null
                : setting.getUpdatedAt().toInstant(ZoneOffset.UTC);
        String updaterName = setting.getUpdatedBy() == null
                ? null
                : updaterNameById.get(setting.getUpdatedBy());

        return new DirectorPolicySettingResponse(
                setting.getId(),
                setting.getPolicyGroup(),
                setting.getPolicyKey(),
                setting.getValueType(),
                setting.getPolicyValue(),
                setting.getDescription(),
                setting.getUpdatedBy(),
                updaterName,
                updatedAtUtc
        );
    }

    /** Chuẩn hóa tham số lọc policyGroup tùy chọn; ném 400 VALIDATION_ERROR nếu chứa ký tự không hợp lệ. */
    private String normalizeOptionalPolicyGroup(String rawPolicyGroup) {
        if (rawPolicyGroup == null || rawPolicyGroup.isBlank()) {
            return null;
        }
        String normalized = rawPolicyGroup.trim().toUpperCase(Locale.ROOT);
        if (!POLICY_GROUP_PATTERN.matcher(normalized).matches()) {
            throw BusinessException.badRequest(
                    "VALIDATION_ERROR",
                    "Mã nhóm chính sách (policyGroup) chỉ gồm chữ cái, chữ số và dấu gạch dưới (tối đa 30 ký tự)"
            );
        }
        return normalized;
    }
}
