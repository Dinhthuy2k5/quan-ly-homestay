package vn.edu.hust.homestay.policy.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.auth.security.UserPrincipal;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.policy.dto.DirectorPolicySettingResponse;
import vn.edu.hust.homestay.policy.dto.UpdateDirectorPolicyRequest;
import vn.edu.hust.homestay.policy.entity.PolicySetting;
import vn.edu.hust.homestay.policy.repository.PolicySettingRepository;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static vn.edu.hust.homestay.common.constant.ValidationConstants.BANK_ACCOUNT_HOLDER_MAX_LENGTH;
import static vn.edu.hust.homestay.common.constant.ValidationConstants.BANK_NAME_MAX_LENGTH;

/**
 * Service quản lý chính sách toàn công ty dành cho Giám đốc (DIRECTOR):
 * - API-DIR-POL-01: GET /api/v1/director/policies — trả danh sách policy_settings đã lưu,
 *   sắp xếp gom nhóm theo policyGroup và thứ tự nghiệp vụ ổn định.
 * - API-DIR-POL-02: PUT /api/v1/director/policies/{group}/{key} — cập nhật giá trị chính sách
 *   kèm khóa ghi đồng thời, giữ valueType bất biến, kiểm tra miền giá trị từng key và ràng buộc chéo liên key.
 */
@Service
public class DirectorPolicyService {

    /** Định dạng chuẩn mã nhóm chính sách (chữ hoa, số, dấu gạch dưới, tối đa 30 ký tự theo DB). */
    private static final Pattern POLICY_GROUP_PATTERN = Pattern.compile("^[A-Z0-9_]{1,30}$");
    /** Định dạng giờ 24h nghiêm ngặt HH:mm (VD: 08:00, 11:00, 14:30). */
    private static final Pattern STRICT_TIME_PATTERN = Pattern.compile("^([01][0-9]|2[0-3]):[0-5][0-9]$");
    private static final DateTimeFormatter TIME_FORMATTER = DateTimeFormatter.ofPattern("HH:mm");
    /** Định dạng số tài khoản ngân hàng: chỉ gồm 6–20 chữ số. */
    private static final Pattern BANK_ACCOUNT_NUMBER_PATTERN = Pattern.compile("^[0-9]{6,20}$");
    /** Định dạng tên chủ tài khoản ngân hàng: chữ cái (hỗ trợ tiếng Việt) và khoảng trắng, 2–50 ký tự. */
    private static final Pattern BANK_ACCOUNT_HOLDER_PATTERN = Pattern.compile("^[\\p{L}\\s]{2,50}$");
    private static final int POLICY_DESCRIPTION_MAX_LENGTH = 255;
    private static final int HOUSE_RULES_MAX_LENGTH = 4000;
    private static final int FINAL_PAYMENT_TIMING_MAX_LENGTH = 255;
    private static final int MAX_REFUND_TIERS = 10;

    /** Các nhóm có ràng buộc chéo giữa các key nên cần khóa ghi toàn bộ nhóm khi cập nhật. */
    private static final Set<String> CROSS_KEY_LOCK_GROUPS = Set.of("BOOKING", "STAY");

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
            Map.entry("BOOKING.max_pending_deposit_bookings", 4),
            Map.entry("PAYMENT.deposit_percent", 0),
            Map.entry("PAYMENT.hold_hours", 1),
            Map.entry("PAYMENT.final_payment_timing", 2),
            Map.entry("PAYMENT.bank_name", 3),
            Map.entry("PAYMENT.bank_account_number", 4),
            Map.entry("PAYMENT.bank_account_holder", 5),
            Map.entry("STAY.check_in_time", 0),
            Map.entry("STAY.check_out_deadline", 1),
            Map.entry("STAY.late_checkout_rules", 2),
            Map.entry("STAY.house_rules", 3),
            Map.entry("CANCELLATION.refund_rules", 0),
            Map.entry("CANCELLATION.refund_processing_days", 1)
    );

    private final PolicySettingRepository policySettingRepository;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public DirectorPolicyService(PolicySettingRepository policySettingRepository) {
        this.policySettingRepository = policySettingRepository;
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

        // Bộ so sánh gom nhóm theo policyGroup trước, sau đó sắp xếp theo thứ tự key nghiệp vụ
        Comparator<PolicySetting> comparator = Comparator
                .comparingInt((PolicySetting s) -> GROUP_ORDER.getOrDefault(s.getPolicyGroup(), Integer.MAX_VALUE))
                .thenComparing(PolicySetting::getPolicyGroup, Comparator.nullsLast(String::compareTo))
                .thenComparingInt(s -> KEY_ORDER.getOrDefault(s.getPolicyGroup() + "." + s.getPolicyKey(), Integer.MAX_VALUE))
                .thenComparing(PolicySetting::getPolicyKey, Comparator.nullsLast(String::compareTo))
                .thenComparing(PolicySetting::getId, Comparator.nullsLast(Long::compareTo));

        return rows.stream()
                .sorted(comparator)
                .map(this::toResponse)
                .toList();
    }

    /**
     * API-DIR-POL-02: Cập nhật giá trị và mô tả (tùy chọn) cho một chính sách đã tồn tại trong policy_settings.
     * - Không cho phép đổi valueType (nếu client có gửi phải khớp valueType trong DB).
     * - Kiểm tra chặt miền giá trị theo từng key và ràng buộc chéo liên key (min_nights <= max_nights,
     *   check_out_deadline < check_in_time, deposit_percent 1..100, refund_rules có mốc 0 và đơn điệu).
     * - Lưu updated_by & updated_at (UTC) trong transaction có khóa ghi PESSIMISTIC_WRITE.
     */
    @Transactional
    public DirectorPolicySettingResponse updatePolicy(
            UserPrincipal principal,
            String rawGroup,
            String rawKey,
            UpdateDirectorPolicyRequest request
    ) {
        if (principal == null || principal.getId() == null) {
            throw BusinessException.unauthorized("UNAUTHORIZED", "Vui lòng đăng nhập bằng tài khoản Giám đốc");
        }

        // Chuẩn hóa cặp khóa tự nhiên (policyGroup viết hoa, policyKey viết thường)
        String policyGroup = rawGroup == null ? "" : rawGroup.trim().toUpperCase(Locale.ROOT);
        String policyKey = rawKey == null ? "" : rawKey.trim().toLowerCase(Locale.ROOT);
        if (policyGroup.isEmpty() || policyKey.isEmpty()) {
            throw BusinessException.notFound("POLICY_NOT_FOUND", "Không tìm thấy chính sách được yêu cầu");
        }

        if (request == null || request.policyValue() == null) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Giá trị chính sách (policyValue) không được để trống"
            );
        }

        // Khóa ghi: với nhóm BOOKING / STAY khóa toàn bộ nhóm để đảm bảo an toàn khi kiểm tra ràng buộc chéo
        PolicySetting target;
        // Map: policyKey -> bản ghi PolicySetting trong cùng nhóm (dùng đối chiếu ràng buộc chéo)
        Map<String, PolicySetting> peerByKey;
        // chỉ dành cho group BOOKING và STAY
        if (CROSS_KEY_LOCK_GROUPS.contains(policyGroup)) {
            List<PolicySetting> groupRows = policySettingRepository.findByPolicyGroupForUpdate(policyGroup);
            peerByKey = groupRows.stream()
                    .collect(Collectors.toMap(PolicySetting::getPolicyKey, s -> s, (a, b) -> a));
            target = peerByKey.get(policyKey);
            if (target == null) {
                throw BusinessException.notFound(
                        "POLICY_NOT_FOUND",
                        "Không tìm thấy chính sách " + policyGroup + "." + policyKey
                );
            }
        } else {
            target = policySettingRepository.findByPolicyGroupAndPolicyKeyForUpdate(policyGroup, policyKey)
                    .orElseThrow(() -> BusinessException.notFound(
                            "POLICY_NOT_FOUND",
                            "Không tìm thấy chính sách " + policyGroup + "." + policyKey
                    ));
            peerByKey = Map.of(policyKey, target);
        }

        // Kiểm tra bất biến kiểu dữ liệu: nếu client có gửi valueType thì bắt buộc phải khớp với DB
        String storedType = target.getValueType().trim().toUpperCase(Locale.ROOT);
        if (request.valueType() != null && !request.valueType().isBlank()) {
            String submittedType = request.valueType().trim().toUpperCase(Locale.ROOT);
            if (!storedType.equals(submittedType)) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Không thể thay đổi kiểu dữ liệu (valueType) của chính sách "
                                + policyGroup + "." + policyKey + ". Kiểu hợp lệ: " + storedType
                );
            }
        }

        // Kiểm tra miền giá trị chi tiết theo từng chính sách + ràng buộc chéo liên key
        String normalizedValue = validateAndNormalizePolicyValue(
                policyGroup,
                policyKey,
                storedType,
                request.policyValue(),
                peerByKey
        );

        // Nếu có gửi description thì kiểm tra độ dài tối đa 255 ký tự; nếu null thì giữ nguyên mô tả hiện tại
        if (request.description() != null) {
            String trimmedDescription = request.description().trim();
            if (trimmedDescription.length() > POLICY_DESCRIPTION_MAX_LENGTH) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mô tả chính sách không được vượt quá " + POLICY_DESCRIPTION_MAX_LENGTH + " ký tự"
                );
            }
            target.setDescription(trimmedDescription.isEmpty() ? null : trimmedDescription);
        }

        target.setPolicyValue(normalizedValue);
        target.setUpdatedBy(principal.getId());
        target.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));

        PolicySetting saved = policySettingRepository.saveAndFlush(target);
        return toResponse(saved);
    }

    /**
     * Kiểm tra kiểu dữ liệu, miền giá trị hợp lệ và ràng buộc chéo theo từng khóa chính sách.
     * Trả về chuỗi giá trị đã chuẩn hóa để lưu xuống DB.
     */
    private String validateAndNormalizePolicyValue(
            String policyGroup,
            String policyKey,
            String valueType,
            String rawValue,
            Map<String, PolicySetting> peerByKey
    ) {
        String compositeKey = policyGroup + "." + policyKey;
        return switch (compositeKey) {
            case "BOOKING.min_nights" -> {
                int minNights = parseStrictIntInRange(rawValue, 1, 365, "Số đêm lưu trú tối thiểu");
                PolicySetting maxSetting = peerByKey.get("max_nights");
                if (maxSetting != null && maxSetting.getPolicyValue() != null) {
                    int currentMax = parseIntSafely(maxSetting.getPolicyValue(), 365);
                    if (minNights > currentMax) {
                        throw BusinessException.badRequest(
                                "INVALID_POLICY_VALUE",
                                "Số đêm tối thiểu (" + minNights + ") không được lớn hơn số đêm tối đa hiện tại (" + currentMax + ")"
                        );
                    }
                }
                yield String.valueOf(minNights);
            }
            case "BOOKING.max_nights" -> {
                int maxNights = parseStrictIntInRange(rawValue, 1, 365, "Số đêm lưu trú tối đa");
                PolicySetting minSetting = peerByKey.get("min_nights");
                if (minSetting != null && minSetting.getPolicyValue() != null) {
                    int currentMin = parseIntSafely(minSetting.getPolicyValue(), 1);
                    if (maxNights < currentMin) {
                        throw BusinessException.badRequest(
                                "INVALID_POLICY_VALUE",
                                "Số đêm tối đa (" + maxNights + ") không được nhỏ hơn số đêm tối thiểu hiện tại (" + currentMin + ")"
                        );
                    }
                }
                yield String.valueOf(maxNights);
            }
            case "BOOKING.max_advance_days" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 1, 1095, "Thời gian đặt trước tối đa (ngày)"));
            case "BOOKING.adjust_min_days_before" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 0, 365, "Số ngày tối thiểu trước nhận phòng được điều chỉnh đơn"));
            case "BOOKING.max_pending_deposit_bookings" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 1, 20, "Số đơn chờ đặt cọc tối đa mỗi khách"));
            case "PAYMENT.deposit_percent" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 1, 100, "Tỷ lệ đặt cọc bắt buộc (%)"));
            case "PAYMENT.hold_hours" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 1, 168, "Thời hạn giữ chỗ chờ nộp cọc (giờ)"));
            case "PAYMENT.final_payment_timing" ->
                    validateRequiredText(rawValue, FINAL_PAYMENT_TIMING_MAX_LENGTH, "Thời điểm thanh toán phần còn lại");
            case "PAYMENT.bank_name" ->
                    validateRequiredText(rawValue, BANK_NAME_MAX_LENGTH, "Tên ngân hàng nhận đặt cọc");
            case "PAYMENT.bank_account_number" -> validateBankAccountNumber(rawValue);
            case "PAYMENT.bank_account_holder" -> validateBankAccountHolder(rawValue);
            case "STAY.check_in_time" -> {
                LocalTime newCheckIn = parseStrictTime(rawValue, "Giờ nhận phòng tiêu chuẩn");
                PolicySetting checkOutSetting = peerByKey.get("check_out_deadline");
                if (checkOutSetting != null && checkOutSetting.getPolicyValue() != null) {
                    LocalTime currentCheckOut = tryParseTime(checkOutSetting.getPolicyValue());
                    if (currentCheckOut != null && !currentCheckOut.isBefore(newCheckIn)) {
                        throw BusinessException.badRequest(
                                "INVALID_POLICY_VALUE",
                                "Giờ nhận phòng (" + newCheckIn.format(TIME_FORMATTER)
                                        + ") phải sau hạn trả phòng hiện tại (" + currentCheckOut.format(TIME_FORMATTER)
                                        + ") để đảm bảo thời gian dọn phòng"
                        );
                    }
                }
                yield newCheckIn.format(TIME_FORMATTER);
            }
            case "STAY.check_out_deadline" -> {
                LocalTime newCheckOut = parseStrictTime(rawValue, "Hạn trả phòng tiêu chuẩn");
                PolicySetting checkInSetting = peerByKey.get("check_in_time");
                if (checkInSetting != null && checkInSetting.getPolicyValue() != null) {
                    LocalTime currentCheckIn = tryParseTime(checkInSetting.getPolicyValue());
                    if (currentCheckIn != null && !newCheckOut.isBefore(currentCheckIn)) {
                        throw BusinessException.badRequest(
                                "INVALID_POLICY_VALUE",
                                "Hạn trả phòng (" + newCheckOut.format(TIME_FORMATTER)
                                        + ") phải trước giờ nhận phòng hiện tại (" + currentCheckIn.format(TIME_FORMATTER)
                                        + ") để đảm bảo thời gian dọn phòng"
                        );
                    }
                }
                yield newCheckOut.format(TIME_FORMATTER);
            }
            case "STAY.late_checkout_rules" -> validateAndNormalizeLateCheckoutRules(rawValue);
            case "STAY.house_rules" -> validateHouseRules(rawValue);
            case "CANCELLATION.refund_rules" -> validateAndNormalizeRefundRules(rawValue);
            case "CANCELLATION.refund_processing_days" ->
                    String.valueOf(parseStrictIntInRange(rawValue, 1, 30, "Thời hạn xử lý hoàn tiền cọc (ngày làm việc)"));
            default -> validateGenericByType(valueType, rawValue);
        };
    }

    /** Kiểm tra số nguyên hợp lệ nằm trong [min, max]. */
    private int parseStrictIntInRange(String rawValue, int min, int max, String label) {
        String trimmed = rawValue.trim();
        if (trimmed.isEmpty()) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", label + " không được để trống");
        }
        int parsed;
        try {
            parsed = Integer.parseInt(trimmed);
        } catch (NumberFormatException exception) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", label + " phải là số nguyên hợp lệ");
        }
        if (parsed < min || parsed > max) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    label + " phải nằm trong khoảng từ " + min + " đến " + max
            );
        }
        return parsed;
    }

    /** Kiểm tra chuỗi văn bản bắt buộc khác rỗng và không vượt quá maxLength ký tự. */
    private String validateRequiredText(String rawValue, int maxLength, String label) {
        String trimmed = rawValue.trim();
        if (trimmed.isEmpty()) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", label + " không được để trống");
        }
        if (trimmed.length() > maxLength) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    label + " không được vượt quá " + maxLength + " ký tự"
            );
        }
        return trimmed;
    }

    /** Kiểm tra số tài khoản ngân hàng nhận cọc (6–20 chữ số 0-9). */
    private String validateBankAccountNumber(String rawValue) {
        String trimmed = rawValue.trim();
        if (!BANK_ACCOUNT_NUMBER_PATTERN.matcher(trimmed).matches()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Số tài khoản ngân hàng phải gồm từ 6 đến 20 chữ số và chỉ chứa ký tự 0–9"
            );
        }
        return trimmed;
    }

    /** Kiểm tra và chuẩn hóa tên chủ tài khoản ngân hàng (2–50 ký tự chữ cái và khoảng trắng). */
    private String validateBankAccountHolder(String rawValue) {
        String normalized = rawValue.trim().replaceAll("\\s+", " ");
        if (normalized.isEmpty()) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Tên chủ tài khoản không được để trống");
        }
        if (normalized.length() > BANK_ACCOUNT_HOLDER_MAX_LENGTH
                || !BANK_ACCOUNT_HOLDER_PATTERN.matcher(normalized).matches()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Tên chủ tài khoản phải từ 2 đến " + BANK_ACCOUNT_HOLDER_MAX_LENGTH
                            + " ký tự chữ cái, không chứa số hoặc ký tự đặc biệt"
            );
        }
        return normalized;
    }

    /** Kiểm tra định dạng giờ 24h HH:mm (VD: 08:00, 11:00). */
    private LocalTime parseStrictTime(String rawValue, String label) {
        String trimmed = rawValue.trim();
        if (!STRICT_TIME_PATTERN.matcher(trimmed).matches()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    label + " phải theo định dạng 24 giờ HH:mm (ví dụ: 08:00 hoặc 11:00)"
            );
        }
        try {
            return LocalTime.parse(trimmed, TIME_FORMATTER);
        } catch (DateTimeParseException exception) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    label + " không phải mốc thời gian hợp lệ"
            );
        }
    }

    /** Chuẩn hóa nội quy lưu trú: cho phép chuỗi rỗng (dùng mặc định hệ thống), tối đa 4.000 ký tự. */
    private String validateHouseRules(String rawValue) {
        String normalized = rawValue.replace("\r\n", "\n").replace("\r", "\n").trim();
        if (normalized.length() > HOUSE_RULES_MAX_LENGTH) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Nội quy lưu trú không được vượt quá " + HOUSE_RULES_MAX_LENGTH + " ký tự"
            );
        }
        return normalized;
    }

    /**
     * Kiểm tra toàn diện JSON CANCELLATION.refund_rules:
     * - Mảng JSON 1..10 mốc, mỗi mốc có days_before_checkin (nguyên 0..365, không trùng) và refund_percent (nguyên 0..100).
     * - Bắt buộc có mốc days_before_checkin = 0 để không gây lỗi CANCELLATION_POLICY_INVALID khi khách hủy sát ngày.
     * - Tỷ lệ hoàn phải đơn điệu không giảm theo số ngày trước nhận phòng (hủy càng sớm, % hoàn càng cao hoặc bằng).
     * - Trả chuỗi JSON chuẩn hóa sắp giảm dần theo days_before_checkin.
     */
    private String validateAndNormalizeRefundRules(String rawJson) {
        String trimmed = rawJson.trim();
        if (trimmed.isEmpty()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Quy tắc hoàn tiền cọc (refund_rules) không được để trống"
            );
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(trimmed);
        } catch (JsonProcessingException exception) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Quy tắc hoàn tiền cọc phải là chuỗi JSON mảng hợp lệ"
            );
        }

        if (root == null || !root.isArray() || root.isEmpty()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Quy tắc hoàn tiền cọc phải là mảng JSON gồm ít nhất 1 mốc hoàn tiền"
            );
        }
        if (root.size() > MAX_REFUND_TIERS) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Quy tắc hoàn tiền cọc chỉ hỗ trợ tối đa " + MAX_REFUND_TIERS + " mốc"
            );
        }

        List<RefundTier> tiers = new ArrayList<>(root.size());
        Set<Integer> seenDays = new HashSet<>();
        boolean hasZeroDayTier = false;

        for (JsonNode node : root) {
            if (!node.isObject()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mỗi mốc hoàn tiền phải là đối tượng JSON chứa days_before_checkin và refund_percent"
                );
            }
            JsonNode daysNode = node.get("days_before_checkin");
            JsonNode percentNode = node.get("refund_percent");
            if (daysNode == null || !daysNode.isIntegralNumber()
                    || percentNode == null || !percentNode.isIntegralNumber()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mỗi mốc hoàn tiền phải có days_before_checkin và refund_percent là số nguyên"
                );
            }
            int days = daysNode.asInt();
            int percent = percentNode.asInt();
            if (days < 0 || days > 365) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Số ngày trước nhận phòng (days_before_checkin) phải nằm trong khoảng 0 đến 365"
                );
            }
            if (percent < 0 || percent > 100) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Tỷ lệ hoàn tiền cọc (refund_percent) phải nằm trong khoảng 0 đến 100%"
                );
            }
            if (!seenDays.add(days)) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mốc số ngày trước nhận phòng (" + days + " ngày) bị trùng lặp"
                );
            }
            if (days == 0) {
                hasZeroDayTier = true;
            }
            tiers.add(new RefundTier(days, percent));
        }

        if (!hasZeroDayTier) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Quy tắc hoàn tiền bắt buộc phải có mốc 0 ngày (days_before_checkin = 0) để xử lý các trường hợp hủy sát ngày"
            );
        }

        // Kiểm tra tính đơn điệu không giảm: sắp tăng dần theo days_before_checkin, tỷ lệ hoàn không được giảm khi hủy sớm hơn
        tiers.sort(Comparator.comparingInt(RefundTier::days));
        for (int i = 1; i < tiers.size(); i++) {
            RefundTier earlierCancel = tiers.get(i);
            RefundTier closerCancel = tiers.get(i - 1);
            if (earlierCancel.percent() < closerCancel.percent()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Tỷ lệ hoàn cọc không hợp lý: hủy sớm hơn (≥ " + earlierCancel.days() + " ngày: "
                                + earlierCancel.percent() + "%) không được thấp hơn hủy sát ngày hơn (≥ "
                                + closerCancel.days() + " ngày: " + closerCancel.percent() + "%)"
                );
            }
        }

        // Lưu chuẩn hóa theo thứ tự giảm dần số ngày trước nhận phòng (khớp định dạng dữ liệu seed)
        tiers.sort(Comparator.comparingInt(RefundTier::days).reversed());
        ArrayNode normalizedArray = objectMapper.createArrayNode();
        for (RefundTier tier : tiers) {
            ObjectNode obj = objectMapper.createObjectNode();
            obj.put("days_before_checkin", tier.days());
            obj.put("refund_percent", tier.percent());
            normalizedArray.add(obj);
        }
        try {
            return objectMapper.writeValueAsString(normalizedArray);
        } catch (JsonProcessingException exception) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Không thể chuẩn hóa dữ liệu JSON hoàn tiền");
        }
    }

    /**
     * Kiểm tra toàn diện JSON STAY.late_checkout_rules:
     * - Mảng JSON 1..10 mốc, mỗi mốc có max_overdue_minutes (null hoặc số nguyên 1..1440 phút) và surcharge_percent (0..100%).
     * - Bắt buộc có đúng 1 mốc catch-all (max_overdue_minutes = null) cho trường hợp trễ vượt mốc cao nhất.
     * - Các mốc số phút hữu hạn không trùng lặp; tỷ lệ phụ thu phải đơn điệu không giảm khi trễ lâu hơn.
     * - Trả chuỗi JSON chuẩn hóa sắp tăng dần theo max_overdue_minutes, mốc null đặt cuối cùng.
     */
    private String validateAndNormalizeLateCheckoutRules(String rawJson) {
        String trimmed = rawJson.trim();
        if (trimmed.isEmpty()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Biểu phụ thu trả phòng muộn (late_checkout_rules) không được để trống"
            );
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(trimmed);
        } catch (JsonProcessingException exception) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Biểu phụ thu trả phòng muộn phải là chuỗi JSON mảng hợp lệ"
            );
        }

        if (root == null || !root.isArray() || root.isEmpty()) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Biểu phụ thu trả phòng muộn phải là mảng JSON gồm ít nhất 1 mốc"
            );
        }
        if (root.size() > MAX_REFUND_TIERS) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Biểu phụ thu trả phòng muộn chỉ hỗ trợ tối đa " + MAX_REFUND_TIERS + " mốc"
            );
        }

        List<LateCheckoutTier> finiteTiers = new ArrayList<>();
        LateCheckoutTier catchAllTier = null;
        Set<Integer> seenMinutes = new HashSet<>();

        for (JsonNode node : root) {
            if (!node.isObject()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mỗi mốc phụ thu phải là đối tượng JSON chứa max_overdue_minutes và surcharge_percent"
                );
            }
            if (!node.has("max_overdue_minutes")) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Mỗi mốc phụ thu phải khai báo trường max_overdue_minutes (số phút hoặc null)"
                );
            }
            JsonNode minutesNode = node.get("max_overdue_minutes");
            JsonNode percentNode = node.get("surcharge_percent");
            if (percentNode == null || !percentNode.isIntegralNumber()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Tỷ lệ phụ thu (surcharge_percent) phải là số nguyên từ 0 đến 100%"
                );
            }
            int percent = percentNode.asInt();
            if (percent < 0 || percent > 100) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Tỷ lệ phụ thu (surcharge_percent) phải nằm trong khoảng 0 đến 100%"
                );
            }

            if (minutesNode == null || minutesNode.isNull()) {
                if (catchAllTier != null) {
                    throw BusinessException.badRequest(
                            "INVALID_POLICY_VALUE",
                            "Chỉ được có duy nhất 1 mốc vượt ngưỡng cao nhất (max_overdue_minutes = null)"
                    );
                }
                catchAllTier = new LateCheckoutTier(null, percent);
            } else {
                if (!minutesNode.isIntegralNumber()) {
                    throw BusinessException.badRequest(
                            "INVALID_POLICY_VALUE",
                            "Ngưỡng số phút trễ (max_overdue_minutes) phải là số nguyên dương từ 1 đến 1440 hoặc null"
                    );
                }
                int minutes = minutesNode.asInt();
                if (minutes < 1 || minutes > 1440) {
                    throw BusinessException.badRequest(
                            "INVALID_POLICY_VALUE",
                            "Ngưỡng số phút trễ (max_overdue_minutes) phải nằm trong khoảng 1 đến 1440 phút (24 giờ)"
                    );
                }
                if (!seenMinutes.add(minutes)) {
                    throw BusinessException.badRequest(
                            "INVALID_POLICY_VALUE",
                            "Ngưỡng trễ " + minutes + " phút đang bị trùng lặp"
                    );
                }
                finiteTiers.add(new LateCheckoutTier(minutes, percent));
            }
        }

        if (catchAllTier == null) {
            throw BusinessException.badRequest(
                    "INVALID_POLICY_VALUE",
                    "Biểu phụ thu bắt buộc phải có 1 mốc vượt ngưỡng cao nhất (max_overdue_minutes = null)"
            );
        }

        // Sắp tăng dần các mốc hữu hạn rồi gắn mốc catch-all (null) ở cuối
        finiteTiers.sort(Comparator.comparingInt(LateCheckoutTier::maxOverdueMinutes));
        List<LateCheckoutTier> ordered = new ArrayList<>(finiteTiers.size() + 1);
        ordered.addAll(finiteTiers);
        ordered.add(catchAllTier);

        // Kiểm tra tính đơn điệu không giảm: trễ càng lâu, % phụ thu phải >= mốc ngắn hơn
        for (int i = 1; i < ordered.size(); i++) {
            LateCheckoutTier longer = ordered.get(i);
            LateCheckoutTier shorter = ordered.get(i - 1);
            if (longer.surchargePercent() < shorter.surchargePercent()) {
                throw BusinessException.badRequest(
                        "INVALID_POLICY_VALUE",
                        "Tỷ lệ phụ thu không hợp lý: mức trễ lâu hơn (" + longer.surchargePercent()
                                + "%) không được thấp hơn mức trễ ngắn hơn (" + shorter.surchargePercent() + "%)"
                );
            }
        }

        ArrayNode normalizedArray = objectMapper.createArrayNode();
        for (LateCheckoutTier tier : ordered) {
            ObjectNode obj = objectMapper.createObjectNode();
            if (tier.maxOverdueMinutes() == null) {
                obj.putNull("max_overdue_minutes");
            } else {
                obj.put("max_overdue_minutes", tier.maxOverdueMinutes());
            }
            obj.put("surcharge_percent", tier.surchargePercent());
            normalizedArray.add(obj);
        }
        try {
            return objectMapper.writeValueAsString(normalizedArray);
        } catch (JsonProcessingException exception) {
            throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Không thể chuẩn hóa dữ liệu JSON phụ thu trả muộn");
        }
    }

    /** Kiểm tra tổng quát theo valueType cho các khóa chính sách mở rộng trong tương lai. */
    private String validateGenericByType(String valueType, String rawValue) {
        String trimmed = rawValue.trim();
        return switch (valueType) {
            case "INT" -> {
                try {
                    yield String.valueOf(Integer.parseInt(trimmed));
                } catch (NumberFormatException exception) {
                    throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Giá trị chính sách phải là số nguyên (INT)");
                }
            }
            case "BOOL" -> {
                String lower = trimmed.toLowerCase(Locale.ROOT);
                if (!"true".equals(lower) && !"false".equals(lower)) {
                    throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Giá trị chính sách kiểu BOOL chỉ nhận true hoặc false");
                }
                yield lower;
            }
            case "TIME" -> parseStrictTime(trimmed, "Giá trị thời gian").format(TIME_FORMATTER);
            case "JSON" -> {
                if (trimmed.isEmpty()) {
                    throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Giá trị JSON không được để trống");
                }
                try {
                    objectMapper.readTree(trimmed);
                    yield trimmed;
                } catch (JsonProcessingException exception) {
                    throw BusinessException.badRequest("INVALID_POLICY_VALUE", "Giá trị chính sách phải là chuỗi JSON hợp lệ");
                }
            }
            default -> {
                if (trimmed.length() > HOUSE_RULES_MAX_LENGTH) {
                    throw BusinessException.badRequest(
                            "INVALID_POLICY_VALUE",
                            "Giá trị chính sách không được vượt quá " + HOUSE_RULES_MAX_LENGTH + " ký tự"
                    );
                }
                yield trimmed;
            }
        };
    }

    private int parseIntSafely(String raw, int fallback) {
        try {
            return Integer.parseInt(raw.trim());
        } catch (Exception ignored) {
            return fallback;
        }
    }

    private LocalTime tryParseTime(String raw) {
        try {
            return LocalTime.parse(raw.trim());
        } catch (Exception ignored) {
            return null;
        }
    }

    /** Chuyển đổi một bản ghi PolicySetting sang DTO, quy đổi updatedAt (DATETIME UTC) sang Instant chuẩn ISO-8601. */
    private DirectorPolicySettingResponse toResponse(PolicySetting setting) {
        Instant updatedAtUtc = setting.getUpdatedAt() == null
                ? null
                : setting.getUpdatedAt().toInstant(ZoneOffset.UTC);

        return new DirectorPolicySettingResponse(
                setting.getId(),
                setting.getPolicyGroup(),
                setting.getPolicyKey(),
                setting.getValueType(),
                setting.getPolicyValue(),
                setting.getDescription(),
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

    /** Một bậc hoàn tiền cọc (số ngày trước nhận phòng -> tỷ lệ hoàn %). */
    private record RefundTier(int days, int percent) {}

    /** Một bậc phụ thu trả phòng muộn (ngưỡng số phút trễ tối đa hoặc null -> tỷ lệ phụ thu % giá đêm cuối). */
    private record LateCheckoutTier(Integer maxOverdueMinutes, int surchargePercent) {}
}
