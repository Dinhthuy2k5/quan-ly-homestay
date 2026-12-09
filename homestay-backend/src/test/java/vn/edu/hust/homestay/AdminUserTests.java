package vn.edu.hust.homestay;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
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

import java.util.UUID;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kiểm thử tích hợp cho module Quản trị tài khoản của Admin:
 * - API-ADM-01: GET /api/v1/admin/users
 */
@SpringBootTest
@Transactional
class AdminUserTests {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private HomestayRepository homestayRepository;
    @Autowired private JwtService jwtService;
    @Autowired private EntityManager entityManager;

    private MockMvc mockMvc;

    private User admin;
    private User lockedAdmin;
    private User director;
    private User manager;
    private User customer;

    private String adminToken;
    private String lockedAdminToken;
    private String directorToken;
    private String managerToken;
    private String customerToken;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        admin = createUser("Admin Test", Role.ADMIN, UserStatus.ACTIVE, null, "0901000001");
        lockedAdmin = createUser("Locked Admin", Role.ADMIN, UserStatus.LOCKED, null, "0901000002");
        director = createUser("Director Test", Role.DIRECTOR, UserStatus.ACTIVE, null, "0901000003");
        manager = createUser("Manager Test", Role.MANAGER, UserStatus.ACTIVE, null, "0901000004");
        customer = createUser("Customer Test", Role.CUSTOMER, UserStatus.ACTIVE, null, "0901000005");

        adminToken = jwtService.generateAccessToken(admin);
        lockedAdminToken = jwtService.generateAccessToken(lockedAdmin);
        directorToken = jwtService.generateAccessToken(director);
        managerToken = jwtService.generateAccessToken(manager);
        customerToken = jwtService.generateAccessToken(customer);
    }

    @Test
    @DisplayName("API-ADM-01 (GET): liệt kê cả 4 vai trò, lọc role/status, tìm theo tên/email/SĐT, phân trang và trả cơ sở phụ trách cho MANAGER")
    void listUsersSupportsAllRolesFiltersSearchPaginationAndManagerHomestay() throws Exception {
        String tag = "ADMLIST" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        Homestay activeHs = createHomestay(
                "Cơ sở " + tag,
                "Lào Cai",
                "Sa Pa, Lào Cai",
                "02143881234",
                HomestayStatus.ACTIVE
        );

        User assignedMgr = createUser("Nguyễn Quản Lý " + tag, Role.MANAGER, UserStatus.ACTIVE, activeHs.getId(), "0988770001");
        User unassignedLockedMgr = createUser("Trần Quản Lý Khóa " + tag, Role.MANAGER, UserStatus.LOCKED, null, "0988770002");
        User taggedCustomer = createUser("Lê Khách Hàng " + tag, Role.CUSTOMER, UserStatus.ACTIVE, null, "0988770003");
        User taggedDirector = createUser("Phạm Giám Đốc " + tag, Role.DIRECTOR, UserStatus.ACTIVE, null, null);
        User taggedAdmin = createUser("Hoàng Quản Trị " + tag, Role.ADMIN, UserStatus.ACTIVE, null, null);

        // 1. Tìm theo tag -> trả đủ cả 4 vai trò (5 tài khoản), kèm thông tin cơ sở chỉ đọc cho MANAGER đã gán
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag.toLowerCase())
                        .param("page", "0")
                        .param("size", "20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(5)))
                .andExpect(jsonPath("$.data[*].role", containsInAnyOrder(
                        "MANAGER", "MANAGER", "CUSTOMER", "DIRECTOR", "ADMIN"
                )))
                .andExpect(jsonPath("$.meta.page", is(0)))
                .andExpect(jsonPath("$.meta.size", is(20)))
                .andExpect(jsonPath("$.meta.totalElements", is(5)))
                .andExpect(jsonPath("$.meta.totalPages", is(1)))
                .andExpect(jsonPath("$.meta.first", is(true)))
                .andExpect(jsonPath("$.meta.last", is(true)));

        // 2. Lọc theo role=MANAGER & status=ACTIVE -> trả đúng Manager đã gán kèm homestayId/Name/Status
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag)
                        .param("role", "manager")
                        .param("status", "active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(assignedMgr.getId().intValue())))
                .andExpect(jsonPath("$.data[0].role", is("MANAGER")))
                .andExpect(jsonPath("$.data[0].status", is("ACTIVE")))
                .andExpect(jsonPath("$.data[0].homestayId", is(activeHs.getId().intValue())))
                .andExpect(jsonPath("$.data[0].homestayName", is(activeHs.getName())))
                .andExpect(jsonPath("$.data[0].homestayStatus", is("ACTIVE")))
                .andExpect(jsonPath("$.data[0].createdAt", notNullValue()));

        // 3. Lọc theo role=MANAGER & status=LOCKED -> Manager chưa phân công có homestayId/Name/Status = null
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag)
                        .param("role", "MANAGER")
                        .param("status", "LOCKED"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(unassignedLockedMgr.getId().intValue())))
                .andExpect(jsonPath("$.data[0].homestayId", nullValue()))
                .andExpect(jsonPath("$.data[0].homestayName", nullValue()))
                .andExpect(jsonPath("$.data[0].homestayStatus", nullValue()));

        // 4. Tìm theo email của Customer và SĐT của Manager
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", taggedCustomer.getEmail().toUpperCase()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(taggedCustomer.getId().intValue())))
                .andExpect(jsonPath("$.data[0].role", is("CUSTOMER")))
                .andExpect(jsonPath("$.data[0].homestayId", nullValue()));

        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", "0988770001")
                        .param("role", "MANAGER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].id", hasItem(assignedMgr.getId().intValue())));

        // 5. Lọc theo DIRECTOR và ADMIN không có homestayId
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag)
                        .param("role", "DIRECTOR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(taggedDirector.getId().intValue())))
                .andExpect(jsonPath("$.data[0].homestayId", nullValue()));

        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag)
                        .param("role", "ADMIN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(taggedAdmin.getId().intValue())))
                .andExpect(jsonPath("$.data[0].homestayId", nullValue()));

        // 6. Phân trang (5 bản ghi, size=2 -> 3 trang)
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("keyword", tag)
                        .param("page", "1")
                        .param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[*].status", everyItem(notNullValue())))
                .andExpect(jsonPath("$.meta.page", is(1)))
                .andExpect(jsonPath("$.meta.size", is(2)))
                .andExpect(jsonPath("$.meta.totalElements", is(5)))
                .andExpect(jsonPath("$.meta.totalPages", is(3)))
                .andExpect(jsonPath("$.meta.first", is(false)))
                .andExpect(jsonPath("$.meta.last", is(false)));
    }

    @Test
    @DisplayName("API-ADM-01 (GET): từ chối role hoặc status không hợp lệ bằng 400 VALIDATION_ERROR")
    void listUsersRejectsInvalidRoleOrStatus() throws Exception {
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("role", "SUPER_ADMIN"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .param("status", "DELETED"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));
    }

    @Test
    @DisplayName("API-ADM-01 (RBAC): chỉ ADMIN đang ACTIVE được phép truy cập; chưa đăng nhập/LOCKED trả 401; vai trò khác trả 403")
    void listUsersEnforcesAdminRoleOnly() throws Exception {
        // Chưa đăng nhập -> 401
        mockMvc.perform(get("/api/v1/admin/users"))
                .andExpect(status().isUnauthorized());

        // Tài khoản ADMIN đang bị khóa -> 401
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + lockedAdminToken))
                .andExpect(status().isUnauthorized());

        // DIRECTOR, MANAGER, CUSTOMER -> 403
        for (String forbiddenToken : new String[]{directorToken, managerToken, customerToken}) {
            mockMvc.perform(get("/api/v1/admin/users")
                            .header("Authorization", "Bearer " + forbiddenToken))
                    .andExpect(status().isForbidden());
        }

        // ADMIN hợp lệ -> 200
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));
    }

    private User createUser(String fullName, Role role, UserStatus status, Long homestayId, String phone) {
        String unique = UUID.randomUUID().toString().substring(0, 8);
        User user = User.builder()
                .email(role.name().toLowerCase() + "." + unique + "@homestay.test")
                .passwordHash("$2a$10$7EqJtq98hPqEX7fNZaFWoOHi6G8J5R4p0W4Q8x9R1N9rY4g8fR9n2")
                .fullName(fullName)
                .phone(phone)
                .role(role)
                .status(status)
                .homestayId(homestayId)
                .build();
        User saved = userRepository.saveAndFlush(user);
        entityManager.refresh(saved);
        return saved;
    }

    private Homestay createHomestay(String name, String province, String address, String hotline, HomestayStatus status) {
        Homestay hs = new Homestay();
        hs.setName(name);
        hs.setProvince(province);
        hs.setAddress(address);
        hs.setHotlinePhone(hotline);
        hs.setDescription("Cơ sở phục vụ kiểm thử Admin");
        hs.setStatus(status);
        return homestayRepository.saveAndFlush(hs);
    }
}
