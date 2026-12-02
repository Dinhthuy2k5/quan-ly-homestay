package vn.edu.hust.homestay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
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

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kiểm thử tích hợp cho API-DIR-POL-01 (GET /api/v1/director/policies) — Xem chính sách toàn công ty của Giám đốc.
 */
@SpringBootTest
@Transactional
class DirectorPolicyTests {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private HomestayRepository homestayRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private JwtService jwtService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper();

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
        hs = homestayRepository.saveAndFlush(hs);

        director = createUser(Role.DIRECTOR, UserStatus.ACTIVE, null, "Giám Đốc Chính Sách " + tag);
        User lockedDirector = createUser(Role.DIRECTOR, UserStatus.LOCKED, null, "Giám Đốc Khóa " + tag);
        User admin = createUser(Role.ADMIN, UserStatus.ACTIVE, null, "Admin " + tag);
        User manager = createUser(Role.MANAGER, UserStatus.ACTIVE, hs.getId(), "Quản Lý " + tag);
        User customer = createUser(Role.CUSTOMER, UserStatus.ACTIVE, null, "Khách Hàng " + tag);

        directorToken = jwtService.generateAccessToken(director);
        lockedDirectorToken = jwtService.generateAccessToken(lockedDirector);
        adminToken = jwtService.generateAccessToken(admin);
        managerToken = jwtService.generateAccessToken(manager);
        customerToken = jwtService.generateAccessToken(customer);
    }

    @Test
    @DisplayName("API-DIR-POL-01: trả đầy đủ chính sách toàn công ty gom nhóm đúng thứ tự BOOKING → PAYMENT → STAY → CANCELLATION kèm audit")
    void listsAllPoliciesGroupedInDeterministicOrderWithAuditMetadata() throws Exception {
        // Gắn updated_by trong transaction test cho PAYMENT.deposit_percent để kiểm chứng batch-load updatedByName & ISO UTC updatedAt
        jdbcTemplate.update(
                "UPDATE policy_settings SET updated_by = ? WHERE policy_group = 'PAYMENT' AND policy_key = 'deposit_percent'",
                director.getId()
        );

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
        assertTrue(keysInOrder.indexOf("STAY.check_in_time") < keysInOrder.indexOf("STAY.check_out_deadline"));

        // Kiểm tra đầy đủ trường response và metadata kiểm toán của PAYMENT.deposit_percent
        assertNotNull(depositItem);
        assertEquals("INT", depositItem.get("valueType").asText());
        assertEquals(director.getId().longValue(), depositItem.get("updatedBy").asLong());
        assertEquals(director.getFullName(), depositItem.get("updatedByName").asText());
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
