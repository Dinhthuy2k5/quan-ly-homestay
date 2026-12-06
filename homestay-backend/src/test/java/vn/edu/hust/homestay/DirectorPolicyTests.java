package vn.edu.hust.homestay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.auth.security.JwtService;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;
import vn.edu.hust.homestay.policy.entity.PolicySetting;
import vn.edu.hust.homestay.policy.repository.PolicySettingRepository;
import vn.edu.hust.homestay.policy.service.HomestayPolicyService;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.endsWith;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kiểm thử tích hợp cho API-DIR-POL-01 (GET /api/v1/director/policies)
 * và API-DIR-POL-02 (PUT /api/v1/director/policies/{group}/{key}) của Giám đốc.
 */
@SpringBootTest
@Transactional
class DirectorPolicyTests {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private HomestayRepository homestayRepository;
    @Autowired private PolicySettingRepository policySettingRepository;
    @Autowired private HomestayPolicyService homestayPolicyService;
    @Autowired private JwtService jwtService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private Homestay homestay;
    private User director;
    private String directorToken;
    private String lockedDirectorToken;
    private String adminToken;
    private String managerToken;
    private String customerToken;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        String tag = UUID.randomUUID().toString().substring(0, 6);
        Homestay hs = new Homestay();
        hs.setName("Policy Test HS " + tag);
        hs.setProvince("Hòa Bình");
        hs.setAddress("Mai Châu");
        hs.setHotlinePhone("02183889999");
        hs.setStatus(HomestayStatus.ACTIVE);
        homestay = homestayRepository.saveAndFlush(hs);

        director = createUser(Role.DIRECTOR, UserStatus.ACTIVE, null, "Giám Đốc Chính Sách " + tag);
        User lockedDirector = createUser(Role.DIRECTOR, UserStatus.LOCKED, null, "Giám Đốc Khóa " + tag);
        User admin = createUser(Role.ADMIN, UserStatus.ACTIVE, null, "Admin " + tag);
        User manager = createUser(Role.MANAGER, UserStatus.ACTIVE, homestay.getId(), "Quản Lý " + tag);
        User customer = createUser(Role.CUSTOMER, UserStatus.ACTIVE, null, "Khách Hàng " + tag);

        directorToken = jwtService.generateAccessToken(director);
        lockedDirectorToken = jwtService.generateAccessToken(lockedDirector);
        adminToken = jwtService.generateAccessToken(admin);
        managerToken = jwtService.generateAccessToken(manager);
        customerToken = jwtService.generateAccessToken(customer);
    }

    @Test
    @DisplayName("API-DIR-POL-01: trả đầy đủ chính sách toàn công ty gom nhóm đúng thứ tự BOOKING → PAYMENT → STAY → CANCELLATION kèm updatedAt UTC")
    void listsAllPoliciesGroupedInDeterministicOrderWithAuditMetadata() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.meta").doesNotExist())
                .andExpect(jsonPath("$.data", hasSize(greaterThan(0))))
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        JsonNode data = root.get("data");

        List<String> groupSequence = new ArrayList<>();
        List<String> keysInOrder = new ArrayList<>();
        JsonNode depositItem = null;

        for (JsonNode item : data) {
            String group = item.get("policyGroup").asText();
            String key = item.get("policyKey").asText();
            if (groupSequence.isEmpty() || !groupSequence.get(groupSequence.size() - 1).equals(group)) {
                groupSequence.add(group);
            }
            keysInOrder.add(group + "." + key);
            if ("PAYMENT".equals(group) && "deposit_percent".equals(key)) {
                depositItem = item;
            }
        }

        // Kiểm tra các nhóm chính xuất hiện liền khối đúng thứ tự chuẩn (không bị phân tán)
        int bookingIdx = groupSequence.indexOf("BOOKING");
        int paymentIdx = groupSequence.indexOf("PAYMENT");
        int stayIdx = groupSequence.indexOf("STAY");
        int cancelIdx = groupSequence.indexOf("CANCELLATION");
        assertTrue(bookingIdx >= 0 && paymentIdx > bookingIdx && stayIdx > paymentIdx && cancelIdx > stayIdx,
                "Thứ tự nhóm phải là BOOKING → PAYMENT → STAY → CANCELLATION, thực tế: " + groupSequence);

        // Kiểm tra thứ tự các cặp khóa cốt lõi trong nhóm
        assertTrue(keysInOrder.indexOf("BOOKING.min_nights") < keysInOrder.indexOf("BOOKING.max_nights"));
        assertTrue(keysInOrder.indexOf("BOOKING.adjust_min_days_before") < keysInOrder.indexOf("BOOKING.max_pending_deposit_bookings"));
        assertTrue(keysInOrder.indexOf("STAY.check_in_time") < keysInOrder.indexOf("STAY.check_out_deadline"));
        assertTrue(keysInOrder.indexOf("STAY.check_out_deadline") < keysInOrder.indexOf("STAY.late_checkout_rules"));
        assertTrue(keysInOrder.indexOf("STAY.late_checkout_rules") < keysInOrder.indexOf("STAY.house_rules"));
        assertTrue(keysInOrder.indexOf("CANCELLATION.refund_rules") >= 0
                && keysInOrder.indexOf("CANCELLATION.refund_rules") < keysInOrder.indexOf("CANCELLATION.refund_processing_days"));

        // Kiểm tra đầy đủ trường response và mốc updatedAt ISO-8601 UTC của PAYMENT.deposit_percent
        assertNotNull(depositItem);
        assertEquals("INT", depositItem.get("valueType").asText());
        assertTrue(depositItem.get("updatedAt").asText().endsWith("Z"),
                "updatedAt phải ở chuẩn ISO-8601 UTC có hậu tố Z, thực tế: " + depositItem.get("updatedAt").asText());
    }

    @Test
    @DisplayName("API-DIR-POL-01: lọc theo policyGroup (không phân biệt hoa thường), trả rỗng với nhóm chưa có và 400 với ký tự không hợp lệ")
    void filtersPoliciesByPolicyGroupAndValidatesFormat() throws Exception {
        // 1. Lọc nhóm payment (chữ thường + khoảng trắng) → chỉ trả các bản ghi nhóm PAYMENT
        mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("policyGroup", " payment "))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$.data[*].policyGroup", everyItem(is("PAYMENT"))));

        // 2. Lọc nhóm STAY → chỉ trả các bản ghi nhóm STAY
        mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("policyGroup", "STAY"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(greaterThan(0))))
                .andExpect(jsonPath("$.data[*].policyGroup", everyItem(is("STAY"))));

        // 3. Nhóm hợp lệ về định dạng nhưng chưa có dữ liệu → 200 OK mảng rỗng
        mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("policyGroup", "NON_EXISTENT_GROUP"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(0)));

        // 4. Mã nhóm chứa ký tự đặc biệt không hợp lệ → 400 VALIDATION_ERROR
        mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("policyGroup", "PAYMENT-INVALID!"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));
    }

    @Test
    @DisplayName("RBAC API-DIR-POL-01: chỉ DIRECTOR ACTIVE được xem; chưa đăng nhập / LOCKED trả 401; ADMIN / MANAGER / CUSTOMER trả 403")
    void enforcesDirectorOnlyAccessControl() throws Exception {
        mockMvc.perform(get("/api/v1/director/policies"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/director/policies")
                        .header("Authorization", "Bearer " + lockedDirectorToken))
                .andExpect(status().isUnauthorized());

        for (String forbiddenToken : new String[]{adminToken, managerToken, customerToken}) {
            mockMvc.perform(get("/api/v1/director/policies")
                            .header("Authorization", "Bearer " + forbiddenToken))
                    .andExpect(status().isForbidden());
        }
    }

    @Test
    @DisplayName("API-DIR-POL-02: cập nhật giá trị đơn, giữ mô tả khi không truyền, cập nhật ngân hàng, nội quy rỗng và refund_processing_days")
    void updatesScalarPoliciesBankInfoHouseRulesAndRefundProcessingDays() throws Exception {
        // 1. Cập nhật PAYMENT.deposit_percent có gửi valueType + description
        mockMvc.perform(put("/api/v1/director/policies/payment/deposit_percent")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "valueType": "INT",
                                  "policyValue": "40",
                                  "description": "Tỷ lệ đặt cọc mới áp dụng mùa cao điểm (%)"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.meta").doesNotExist())
                .andExpect(jsonPath("$.data.policyGroup", is("PAYMENT")))
                .andExpect(jsonPath("$.data.policyKey", is("deposit_percent")))
                .andExpect(jsonPath("$.data.valueType", is("INT")))
                .andExpect(jsonPath("$.data.policyValue", is("40")))
                .andExpect(jsonPath("$.data.description", is("Tỷ lệ đặt cọc mới áp dụng mùa cao điểm (%)")))
                .andExpect(jsonPath("$.data.updatedAt", endsWith("Z")));

        PolicySetting persistedDeposit = policySettingRepository
                .findByPolicyGroupAndPolicyKey("PAYMENT", "deposit_percent").orElseThrow();
        assertEquals("40", persistedDeposit.getPolicyValue());
        assertEquals(director.getId(), persistedDeposit.getUpdatedBy());

        // 2. Cập nhật lần 2 KHÔNG truyền valueType & description → vẫn giữ nguyên mô tả cũ và valueType INT
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "35" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.valueType", is("INT")))
                .andExpect(jsonPath("$.data.policyValue", is("35")))
                .andExpect(jsonPath("$.data.description", is("Tỷ lệ đặt cọc mới áp dụng mùa cao điểm (%)")));

        // 3. Cập nhật tài khoản ngân hàng (chuẩn hóa khoảng trắng tên chủ tài khoản)
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/bank_account_number")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "19036789012345" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("19036789012345")));

        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/bank_account_holder")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "  CONG TY   HOMESTAY  VIET NAM  " }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("CONG TY HOMESTAY VIET NAM")));

        // 4. Cập nhật STAY.house_rules với danh sách dòng mới, sau đó đặt rỗng "" để dùng 6 nội quy mặc định
        mockMvc.perform(put("/api/v1/director/policies/STAY/house_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "Không hút thuốc\\nGiữ yên tĩnh sau 22:00" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("Không hút thuốc\nGiữ yên tĩnh sau 22:00")));

        mockMvc.perform(put("/api/v1/director/policies/STAY/house_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "   " }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("")));

        // 5. Cập nhật CANCELLATION.refund_processing_days → HomestayPolicyService phản ánh ngay lập tức
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_processing_days")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "5" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("5")));

        assertEquals(5, homestayPolicyService.getHomestayPolicies(homestay.getId())
                .cancellationPolicy().refundProcessingDays());

        // 6. Cập nhật BOOKING.max_pending_deposit_bookings → HomestayPolicyService phản ánh ngay & chặn ngoài miền 1..20
        mockMvc.perform(put("/api/v1/director/policies/BOOKING/max_pending_deposit_bookings")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "5" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("5")));

        assertEquals(5, homestayPolicyService.getHomestayPolicies(homestay.getId())
                .bookingPolicy().maxPendingDepositBookings());

        for (String invalidCap : new String[]{"0", "21", "abc"}) {
            mockMvc.perform(put("/api/v1/director/policies/BOOKING/max_pending_deposit_bookings")
                            .header("Authorization", "Bearer " + directorToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"policyValue\":\"" + invalidCap + "\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));
        }
    }

    @Test
    @DisplayName("API-DIR-POL-02: chuẩn hóa JSON CANCELLATION.refund_rules giảm dần và chặn thiếu mốc 0, trùng mốc hoặc không đơn điệu")
    void validatesAndNormalizesCancellationRefundRules() throws Exception {
        // 1. Gửi mảng lộn xộn thứ tự → lưu chuẩn hóa giảm dần (14 -> 5 -> 0)
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "valueType": "JSON",
                                  "policyValue": "[{\\"days_before_checkin\\":0,\\"refund_percent\\":0},{\\"days_before_checkin\\":14,\\"refund_percent\\":100},{\\"days_before_checkin\\":5,\\"refund_percent\\":50}]"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue",
                        is("[{\"days_before_checkin\":14,\"refund_percent\":100},{\"days_before_checkin\":5,\"refund_percent\":50},{\"days_before_checkin\":0,\"refund_percent\":0}]")));

        // 2. Thiếu mốc days_before_checkin = 0 → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"days_before_checkin\\":7,\\"refund_percent\\":100},{\\"days_before_checkin\\":3,\\"refund_percent\\":50}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 3. Không đơn điệu (hủy trước 7 ngày hoàn 20% nhưng hủy trước 3 ngày hoàn 80%) → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"days_before_checkin\\":7,\\"refund_percent\\":20},{\\"days_before_checkin\\":3,\\"refund_percent\\":80},{\\"days_before_checkin\\":0,\\"refund_percent\\":0}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 4. Trùng mốc ngày → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"days_before_checkin\\":3,\\"refund_percent\\":50},{\\"days_before_checkin\\":3,\\"refund_percent\\":80},{\\"days_before_checkin\\":0,\\"refund_percent\\":0}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 5. JSON hỏng hoặc mảng rỗng → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "not-json" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));
    }

    @Test
    @DisplayName("API-DIR-POL-02: chuẩn hóa JSON STAY.late_checkout_rules tăng dần (null ở cuối) và chặn thiếu mốc cuối, trùng phút, không đơn điệu")
    void validatesAndNormalizesStayLateCheckoutRules() throws Exception {
        // 1. Gửi mảng lộn xộn thứ tự → lưu chuẩn hóa tăng dần (30 -> 180 -> 360 -> null) và HomestayPolicyService đọc ngay
        mockMvc.perform(put("/api/v1/director/policies/STAY/late_checkout_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "valueType": "JSON",
                                  "policyValue": "[{\\"max_overdue_minutes\\":null,\\"surcharge_percent\\":100},{\\"max_overdue_minutes\\":240,\\"surcharge_percent\\":50},{\\"max_overdue_minutes\\":30,\\"surcharge_percent\\":0},{\\"max_overdue_minutes\\":120,\\"surcharge_percent\\":25}]"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue",
                        is("[{\"max_overdue_minutes\":30,\"surcharge_percent\":0},{\"max_overdue_minutes\":120,\"surcharge_percent\":25},{\"max_overdue_minutes\":240,\"surcharge_percent\":50},{\"max_overdue_minutes\":null,\"surcharge_percent\":100}]")));

        var stayPolicy = homestayPolicyService.getHomestayPolicies(homestay.getId()).stayPolicy();
        assertEquals(4, stayPolicy.lateCheckoutRules().size());
        assertEquals(25, stayPolicy.lateCheckoutRules().get(1).surchargePercent());
        String savedJson = policySettingRepository.findByPolicyGroupAndPolicyKey("STAY", "late_checkout_rules")
                .orElseThrow().getPolicyValue();
        assertEquals(0, homestayPolicyService.resolveSuggestedLateCheckoutPercent(savedJson, 20));
        assertEquals(25, homestayPolicyService.resolveSuggestedLateCheckoutPercent(savedJson, 120));
        assertEquals(100, homestayPolicyService.resolveSuggestedLateCheckoutPercent(savedJson, 300));

        // 2. Thiếu mốc cuối max_overdue_minutes = null → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/STAY/late_checkout_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"max_overdue_minutes\\":30,\\"surcharge_percent\\":0},{\\"max_overdue_minutes\\":180,\\"surcharge_percent\\":30}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 3. Không đơn điệu tăng (muộn 3h tính 60% nhưng muộn 6h chỉ tính 40%) → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/STAY/late_checkout_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"max_overdue_minutes\\":180,\\"surcharge_percent\\":60},{\\"max_overdue_minutes\\":360,\\"surcharge_percent\\":40},{\\"max_overdue_minutes\\":null,\\"surcharge_percent\\":100}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 4. Trùng mốc phút → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/STAY/late_checkout_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"max_overdue_minutes\\":180,\\"surcharge_percent\\":30},{\\"max_overdue_minutes\\":180,\\"surcharge_percent\\":50},{\\"max_overdue_minutes\\":null,\\"surcharge_percent\\":100}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 5. Ngoài miền (phút = 0 hoặc phần trăm > 100) → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/STAY/late_checkout_rules")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "[{\\"max_overdue_minutes\\":0,\\"surcharge_percent\\":0},{\\"max_overdue_minutes\\":null,\\"surcharge_percent\\":100}]" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));
    }

    @Test
    @DisplayName("API-DIR-POL-02: chặn đổi valueType, sai miền giá trị và vi phạm ràng buộc chéo (min<=max, checkout<checkin)")
    void enforcesImmutableValueTypeDomainBoundsAndCrossKeyConstraints() throws Exception {
        // 1. Cố đổi valueType từ INT sang TEXT → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "valueType": "TEXT", "policyValue": "30" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 2. deposit_percent = 0 hoặc 101 → 400 INVALID_POLICY_VALUE (bảo vệ ck_bookings_money)
        for (String badDeposit : new String[]{"0", "101", "abc"}) {
            mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                            .header("Authorization", "Bearer " + directorToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"policyValue\":\"" + badDeposit + "\"}"))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));
        }

        // 3. Ràng buộc chéo BOOKING.min_nights <= max_nights
        mockMvc.perform(put("/api/v1/director/policies/BOOKING/max_nights")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "5" }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/v1/director/policies/BOOKING/min_nights")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "6" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        mockMvc.perform(put("/api/v1/director/policies/BOOKING/min_nights")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "5" }
                                """))
                .andExpect(status().isOk());

        mockMvc.perform(put("/api/v1/director/policies/BOOKING/max_nights")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "4" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 4. Ràng buộc chéo STAY.check_out_deadline < check_in_time và định dạng HH:mm nghiêm ngặt
        mockMvc.perform(put("/api/v1/director/policies/STAY/check_in_time")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "14:00" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("14:00")));

        mockMvc.perform(put("/api/v1/director/policies/STAY/check_out_deadline")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "14:00" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        mockMvc.perform(put("/api/v1/director/policies/STAY/check_out_deadline")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "9:00" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        mockMvc.perform(put("/api/v1/director/policies/STAY/check_out_deadline")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "12:00" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.policyValue", is("12:00")));

        // 5. Số tài khoản ngân hàng sai định dạng & chủ tài khoản chứa số → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/bank_account_number")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "ABC12345" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/bank_account_holder")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "NGUYEN VAN 123" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        // 6. refund_processing_days ngoài miền 1..30 và description > 255 ký tự → 400 INVALID_POLICY_VALUE
        mockMvc.perform(put("/api/v1/director/policies/CANCELLATION/refund_processing_days")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "policyValue": "0" }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));

        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"policyValue\":\"30\",\"description\":\"" + "D".repeat(256) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_POLICY_VALUE")));
    }

    @Test
    @DisplayName("API-DIR-POL-02: trả 404 POLICY_NOT_FOUND cho khóa không tồn tại và kiểm soát RBAC (401/403)")
    void enforcesNotFoundAndRbacOnUpdatePolicy() throws Exception {
        String validBody = """
                { "policyValue": "30" }
                """;

        // 1. Key không tồn tại → 404 POLICY_NOT_FOUND
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/non_existent_key")
                        .header("Authorization", "Bearer " + directorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("POLICY_NOT_FOUND")));

        // 2. RBAC: chưa đăng nhập / LOCKED → 401; ADMIN / MANAGER / CUSTOMER → 403
        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                        .header("Authorization", "Bearer " + lockedDirectorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(validBody))
                .andExpect(status().isUnauthorized());

        for (String forbiddenToken : new String[]{adminToken, managerToken, customerToken}) {
            mockMvc.perform(put("/api/v1/director/policies/PAYMENT/deposit_percent")
                            .header("Authorization", "Bearer " + forbiddenToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(validBody))
                    .andExpect(status().isForbidden());
        }
    }

    private User createUser(Role role, UserStatus status, Long homestayId, String fullName) {
        String random = UUID.randomUUID().toString().replace("-", "");
        User user = new User();
        user.setEmail(role.name().toLowerCase() + "-pol-" + random.substring(0, 8) + "@homestay.test");
        user.setPasswordHash("encoded-test-password");
        user.setFullName(fullName);
        user.setPhone("09" + random.replaceAll("[^0-9]", "1").concat("12345678").substring(0, 8));
        user.setRole(role);
        user.setStatus(status);
        user.setHomestayId(homestayId);
        return userRepository.saveAndFlush(user);
    }
}
