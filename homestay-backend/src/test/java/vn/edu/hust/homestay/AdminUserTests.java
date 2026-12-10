package vn.edu.hust.homestay;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.hust.homestay.auth.dto.CreateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.LoginRequest;
import vn.edu.hust.homestay.auth.dto.RefreshTokenRequest;
import vn.edu.hust.homestay.auth.dto.ResetAdminUserPasswordRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserRequest;
import vn.edu.hust.homestay.auth.dto.UpdateAdminUserStatusRequest;
import vn.edu.hust.homestay.auth.entity.PasswordResetToken;
import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.auth.repository.PasswordResetTokenRepository;
import vn.edu.hust.homestay.auth.repository.RefreshTokenRepository;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.auth.security.JwtService;
import vn.edu.hust.homestay.auth.util.TokenHashUtil;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private JwtService jwtService;
    @Autowired private EntityManager entityManager;

    private MockMvc mockMvc;
    private ObjectMapper objectMapper;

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
        objectMapper = new ObjectMapper();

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
    @DisplayName("API-ADM-02 (POST): tạo tài khoản MANAGER (có SĐT), DIRECTOR (không SĐT), ADMIN thành công và đăng nhập được ngay")
    void createInternalUserSuccessAndCanLogin() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 8).toLowerCase();

        // 1. Tạo MANAGER (bắt buộc SĐT, homestayId = null, status = ACTIVE)
        String mgrEmail = "New.Mgr." + tag + "@homestay.vn";
        CreateAdminUserRequest mgrReq = CreateAdminUserRequest.builder()
                .email(mgrEmail)
                .password("ManagerPass123!")
                .fullName("  Nguyễn Văn Quản Lý  ")
                .phone("0912345678")
                .role("manager")
                .build();

        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(mgrReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", notNullValue()))
                .andExpect(jsonPath("$.data.email", is(mgrEmail.toLowerCase())))
                .andExpect(jsonPath("$.data.fullName", is("Nguyễn Văn Quản Lý")))
                .andExpect(jsonPath("$.data.phone", is("0912345678")))
                .andExpect(jsonPath("$.data.role", is("MANAGER")))
                .andExpect(jsonPath("$.data.status", is("ACTIVE")))
                .andExpect(jsonPath("$.data.homestayId", nullValue()))
                .andExpect(jsonPath("$.data.homestayName", nullValue()))
                .andExpect(jsonPath("$.data.createdAt", notNullValue()));

        // Kiểm chứng tài khoản mới tạo đăng nhập được bằng BCrypt password vừa cấp
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(mgrEmail.toLowerCase(), "ManagerPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken", notNullValue()))
                .andExpect(jsonPath("$.data.user.role", is("MANAGER")));

        // 2. Tạo DIRECTOR không cần SĐT (phone = null hợp lệ với @Pattern)
        String dirEmail = "new.dir." + tag + "@homestay.vn";
        CreateAdminUserRequest dirReq = CreateAdminUserRequest.builder()
                .email(dirEmail)
                .password("DirectorPass123!")
                .fullName("Trần Giám Đốc Mới")
                .phone(null)
                .role("DIRECTOR")
                .build();

        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dirReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.email", is(dirEmail)))
                .andExpect(jsonPath("$.data.phone", nullValue()))
                .andExpect(jsonPath("$.data.role", is("DIRECTOR")))
                .andExpect(jsonPath("$.data.status", is("ACTIVE")));

        // 3. Tạo ADMIN có SĐT hợp lệ
        String admEmail = "new.adm." + tag + "@homestay.vn";
        CreateAdminUserRequest admReq = CreateAdminUserRequest.builder()
                .email(admEmail)
                .password("AdminPass123!")
                .fullName("Lê Quản Trị Mới")
                .phone("0987654321")
                .role("ADMIN")
                .build();

        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(admReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.role", is("ADMIN")))
                .andExpect(jsonPath("$.data.phone", is("0987654321")));
    }

    @Test
    @DisplayName("API-ADM-02 (POST): từ chối tạo CUSTOMER, thiếu SĐT cho MANAGER, sai định dạng SĐT/mật khẩu và trùng email")
    void createInternalUserRejectsInvalidRolePhonePasswordAndDuplicateEmail() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 8).toLowerCase();

        // 1. Tạo CUSTOMER -> 400 INVALID_INTERNAL_ROLE
        CreateAdminUserRequest customerRoleReq = CreateAdminUserRequest.builder()
                .email("cus." + tag + "@homestay.vn")
                .password("Password123!")
                .fullName("Khách Không Hợp Lệ")
                .phone("0912345678")
                .role("CUSTOMER")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(customerRoleReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_INTERNAL_ROLE")));

        // 2. Role không hợp lệ -> 400 VALIDATION_ERROR
        CreateAdminUserRequest unknownRoleReq = CreateAdminUserRequest.builder()
                .email("unk." + tag + "@homestay.vn")
                .password("Password123!")
                .fullName("Role Sai")
                .phone("0912345678")
                .role("SUPER_ADMIN")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(unknownRoleReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 3. MANAGER thiếu số điện thoại (null) -> 400 VALIDATION_ERROR (bảo vệ constraint ck_users_manager_phone)
        CreateAdminUserRequest mgrNoPhoneReq = CreateAdminUserRequest.builder()
                .email("mgr.nophone." + tag + "@homestay.vn")
                .password("Password123!")
                .fullName("Quản Lý Thiếu SĐT")
                .phone(null)
                .role("MANAGER")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(mgrNoPhoneReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 4. DIRECTOR nhập SĐT sai định dạng -> 400 VALIDATION_ERROR
        CreateAdminUserRequest badPhoneReq = CreateAdminUserRequest.builder()
                .email("dir.badphone." + tag + "@homestay.vn")
                .password("Password123!")
                .fullName("Giám Đốc SĐT Sai")
                .phone("12345")
                .role("DIRECTOR")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(badPhoneReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 5. Mật khẩu dưới 8 ký tự -> 400 VALIDATION_ERROR
        CreateAdminUserRequest shortPassReq = CreateAdminUserRequest.builder()
                .email("dir.short." + tag + "@homestay.vn")
                .password("1234567")
                .fullName("Mật Khẩu Ngắn")
                .role("DIRECTOR")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(shortPassReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 6. Trùng email (không phân biệt hoa thường) -> 409 EMAIL_ALREADY_EXISTS
        CreateAdminUserRequest dupEmailReq = CreateAdminUserRequest.builder()
                .email(manager.getEmail().toUpperCase())
                .password("Password123!")
                .fullName("Trùng Email")
                .phone("0912345678")
                .role("MANAGER")
                .build();
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dupEmailReq)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("EMAIL_ALREADY_EXISTS")));
    }

    @Test
    @DisplayName("API-ADM-03 (PATCH): cập nhật họ tên/SĐT thành công, giữ nguyên homestay của MANAGER và cho xóa SĐT DIRECTOR/ADMIN")
    void updateUserBasicInfoSuccessAndPreservesRoleAndHomestay() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        Homestay hs = createHomestay("HS Edit " + tag, "Lào Cai", "Sa Pa", "02143881111", HomestayStatus.ACTIVE);
        User assignedMgr = createUser("Quản Lý Cũ " + tag, Role.MANAGER, UserStatus.ACTIVE, hs.getId(), "0911111111");

        // 1. Sửa cả họ tên & SĐT của MANAGER đang phụ trách cơ sở -> giữ nguyên role, email, homestay
        UpdateAdminUserRequest mgrPatch = UpdateAdminUserRequest.builder()
                .fullName("  Quản Lý Mới " + tag + "  ")
                .phone("0922222222")
                .build();

        mockMvc.perform(patch("/api/v1/admin/users/" + assignedMgr.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(mgrPatch)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(assignedMgr.getId().intValue())))
                .andExpect(jsonPath("$.data.fullName", is("Quản Lý Mới " + tag)))
                .andExpect(jsonPath("$.data.phone", is("0922222222")))
                .andExpect(jsonPath("$.data.role", is("MANAGER")))
                .andExpect(jsonPath("$.data.email", is(assignedMgr.getEmail())))
                .andExpect(jsonPath("$.data.homestayId", is(hs.getId().intValue())))
                .andExpect(jsonPath("$.data.homestayName", is(hs.getName())))
                .andExpect(jsonPath("$.data.homestayStatus", is("ACTIVE")));

        // 2. Partial update chỉ sửa họ tên của CUSTOMER (phone = null -> giữ nguyên SĐT cũ)
        UpdateAdminUserRequest customerNameOnly = UpdateAdminUserRequest.builder()
                .fullName("Khách Hàng Đã Sửa")
                .build();

        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(customerNameOnly)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName", is("Khách Hàng Đã Sửa")))
                .andExpect(jsonPath("$.data.phone", is("0901000005")));

        // 3. Xóa SĐT (gửi chuỗi rỗng "") cho DIRECTOR -> hợp lệ, lưu null
        UpdateAdminUserRequest clearDirectorPhone = UpdateAdminUserRequest.builder()
                .phone("")
                .build();

        mockMvc.perform(patch("/api/v1/admin/users/" + director.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(clearDirectorPhone)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.fullName", is("Director Test")))
                .andExpect(jsonPath("$.data.phone", nullValue()));
    }

    @Test
    @DisplayName("API-ADM-03 (PATCH): từ chối payload rỗng, tên rỗng, xóa SĐT của MANAGER/CUSTOMER, SĐT sai định dạng và userId không tồn tại")
    void updateUserBasicInfoRejectsInvalidInputAndNotFound() throws Exception {
        // 1. Payload rỗng -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/" + director.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 2. Họ tên toàn khoảng trắng -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/" + director.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().fullName("   ").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 3. Xóa SĐT của MANAGER -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/" + manager.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().phone("").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 4. Xóa SĐT của CUSTOMER -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().phone("  ").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 5. SĐT sai định dạng -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/" + director.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().phone("12345").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 6. userId <= 0 -> 400 VALIDATION_ERROR
        mockMvc.perform(patch("/api/v1/admin/users/0")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().fullName("Test").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 7. userId không tồn tại -> 404 USER_NOT_FOUND
        mockMvc.perform(patch("/api/v1/admin/users/999999999")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserRequest.builder().fullName("Test").build())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("USER_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-ADM-04 (PATCH /status): khóa CUSTOMER thu hồi ngay refresh token, chặn access token & login; mở khóa đăng nhập lại được")
    void updateUserStatusLocksCustomerRevokesTokensAndUnlocks() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 8).toLowerCase();
        String rawPassword = "CustomerPass123!";
        User targetCustomer = User.builder()
                .email("lock.cus." + tag + "@homestay.test")
                .passwordHash(passwordEncoder.encode(rawPassword))
                .fullName("Khách Cần Khóa")
                .phone("0933333333")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build();
        targetCustomer = userRepository.saveAndFlush(targetCustomer);
        entityManager.refresh(targetCustomer);

        // 1. Khách đăng nhập bình thường -> lấy accessToken & refreshToken
        String loginJson = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetCustomer.getEmail(), rawPassword))))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        String customerAccessToken = objectMapper.readTree(loginJson).path("data").path("accessToken").asText();
        String customerRefreshToken = objectMapper.readTree(loginJson).path("data").path("refreshToken").asText();

        mockMvc.perform(get("/api/v1/me")
                        .header("Authorization", "Bearer " + customerAccessToken))
                .andExpect(status().isOk());

        // 2. Admin khóa tài khoản CUSTOMER -> status = LOCKED
        mockMvc.perform(patch("/api/v1/admin/users/" + targetCustomer.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("locked").build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(targetCustomer.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("LOCKED")));

        // 3. Kiểm chứng thu hồi phiên lập tức: accessToken cũ -> 401, refreshToken cũ -> 400/401, login -> 403 ACCOUNT_LOCKED
        mockMvc.perform(get("/api/v1/me")
                        .header("Authorization", "Bearer " + customerAccessToken))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshTokenRequest(customerRefreshToken))))
                .andExpect(status().is4xxClientError());

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetCustomer.getEmail(), rawPassword))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("ACCOUNT_LOCKED")));

        // 4. Admin mở khóa lại -> status = ACTIVE và khách đăng nhập lại bình thường
        mockMvc.perform(patch("/api/v1/admin/users/" + targetCustomer.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("ACTIVE").build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("ACTIVE")));

        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetCustomer.getEmail(), rawPassword))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken", notNullValue()));
    }

    @Test
    @DisplayName("API-ADM-04 (PATCH /status): khóa MANAGER đang phụ trách cơ sở vẫn giữ homestayId; chặn CANNOT_LOCK_SELF, CANNOT_LOCK_LAST_ADMIN và dữ liệu sai")
    void updateUserStatusEnforcesSafetyGuardsAndPreservesManagerHomestay() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        Homestay hs = createHomestay("HS Lock " + tag, "Lào Cai", "Sa Pa", "02143882222", HomestayStatus.ACTIVE);
        User assignedMgr = createUser("Quản Lý Sắp Khóa " + tag, Role.MANAGER, UserStatus.ACTIVE, hs.getId(), "0944444444");

        // 1. Khóa MANAGER đang phụ trách cơ sở -> thành công, giữ nguyên homestayId/homestayName để Giám đốc xử lý thay thế
        mockMvc.perform(patch("/api/v1/admin/users/" + assignedMgr.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("LOCKED")))
                .andExpect(jsonPath("$.data.homestayId", is(hs.getId().intValue())))
                .andExpect(jsonPath("$.data.homestayName", is(hs.getName())));

        // 2. Khi có >= 2 ADMIN đang ACTIVE, Admin tự khóa chính mình -> 409 CANNOT_LOCK_SELF
        User secondAdmin = createUser("Second Admin " + tag, Role.ADMIN, UserStatus.ACTIVE, null, null);
        mockMvc.perform(patch("/api/v1/admin/users/" + admin.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("CANNOT_LOCK_SELF")));

        // 3. Khóa toàn bộ các ADMIN ACTIVE khác để chỉ còn đúng 1 ADMIN ACTIVE là `admin` -> thử khóa -> 409 CANNOT_LOCK_LAST_ADMIN
        List<User> otherActiveAdmins = userRepository.findByRoleAndStatusForUpdate(Role.ADMIN, UserStatus.ACTIVE).stream()
                .filter(u -> !u.getId().equals(admin.getId()))
                .toList();
        for (User other : otherActiveAdmins) {
            mockMvc.perform(patch("/api/v1/admin/users/" + other.getId() + "/status")
                            .header("Authorization", "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data.status", is("LOCKED")));
        }
        assertEquals(UserStatus.LOCKED, userRepository.findById(secondAdmin.getId()).orElseThrow().getStatus());

        mockMvc.perform(patch("/api/v1/admin/users/" + admin.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("CANNOT_LOCK_LAST_ADMIN")));

        // 4. Status sai / userId <= 0 / không tồn tại -> 400 / 404
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId() + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("DELETED").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        mockMvc.perform(patch("/api/v1/admin/users/0/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        mockMvc.perform(patch("/api/v1/admin/users/999999999/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(UpdateAdminUserStatusRequest.builder().status("LOCKED").build())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("USER_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-ADM-05 (POST /reset-password): đặt lại mật khẩu thành công, thu hồi refresh token, vô hiệu hóa reset token cũ và đăng nhập bằng mật khẩu mới")
    void resetUserPasswordUpdatesHashRevokesRefreshAndInvalidatesResetTokens() throws Exception {
        String tag = UUID.randomUUID().toString().substring(0, 8).toLowerCase();
        String oldPassword = "OldPassword123!";
        String newPassword = "NewTempPass@2026";

        User targetMgr = User.builder()
                .email("reset.mgr." + tag + "@homestay.test")
                .passwordHash(passwordEncoder.encode(oldPassword))
                .fullName("Quản Lý Quên MK")
                .phone("0955555555")
                .role(Role.MANAGER)
                .status(UserStatus.ACTIVE)
                .build();
        targetMgr = userRepository.saveAndFlush(targetMgr);
        entityManager.refresh(targetMgr);

        // 1. Tạo phiên đăng nhập cũ (refresh token) và 1 password reset token chưa dùng
        String loginJson = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetMgr.getEmail(), oldPassword))))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();
        String oldRefreshToken = objectMapper.readTree(loginJson).path("data").path("refreshToken").asText();

        PasswordResetToken unusedResetToken = PasswordResetToken.builder()
                .userId(targetMgr.getId())
                .tokenHash(TokenHashUtil.hashToken("stale-reset-" + tag))
                .expiresAt(LocalDateTime.now().plusHours(1))
                .build();
        unusedResetToken = passwordResetTokenRepository.saveAndFlush(unusedResetToken);

        // 2. Admin cấp lại mật khẩu mới
        mockMvc.perform(post("/api/v1/admin/users/" + targetMgr.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ResetAdminUserPasswordRequest.builder().newPassword(newPassword).build())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.userId", is(targetMgr.getId().intValue())))
                .andExpect(jsonPath("$.data.email", is(targetMgr.getEmail())))
                .andExpect(jsonPath("$.data.passwordReset", is(true)))
                .andExpect(jsonPath("$.data.sessionsRevoked", is(true)))
                .andExpect(jsonPath("$.data.updatedAt", notNullValue()));

        // 3. Mật khẩu cũ không đăng nhập được, refresh token cũ bị thu hồi, reset token cũ đã bị đánh dấu usedAt
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetMgr.getEmail(), oldPassword))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code", is("INVALID_CREDENTIALS")));

        mockMvc.perform(post("/api/v1/auth/refresh")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new RefreshTokenRequest(oldRefreshToken))))
                .andExpect(status().is4xxClientError());

        entityManager.clear();
        PasswordResetToken reloadedResetToken = passwordResetTokenRepository.findById(unusedResetToken.getId()).orElseThrow();
        assertNotNull(reloadedResetToken.getUsedAt());

        // 4. Mật khẩu mới đăng nhập thành công
        mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(new LoginRequest(targetMgr.getEmail(), newPassword))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.accessToken", notNullValue()));
    }

    @Test
    @DisplayName("API-ADM-05 (POST /reset-password): chặn tự reset mật khẩu chính mình, mật khẩu quá ngắn, userId sai và không tồn tại")
    void resetUserPasswordRejectsSelfInvalidPasswordAndNotFound() throws Exception {
        // 1. Admin tự đặt lại mật khẩu chính mình -> 409 CANNOT_RESET_OWN_PASSWORD
        mockMvc.perform(post("/api/v1/admin/users/" + admin.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ResetAdminUserPasswordRequest.builder().newPassword("NewSelfPass123!").build())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("CANNOT_RESET_OWN_PASSWORD")));

        // 2. Mật khẩu mới dưới 8 ký tự -> 400 VALIDATION_ERROR
        mockMvc.perform(post("/api/v1/admin/users/" + manager.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ResetAdminUserPasswordRequest.builder().newPassword("1234567").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 3. userId <= 0 -> 400 VALIDATION_ERROR
        mockMvc.perform(post("/api/v1/admin/users/0/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ResetAdminUserPasswordRequest.builder().newPassword("ValidPass123!").build())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        // 4. userId không tồn tại -> 404 USER_NOT_FOUND
        mockMvc.perform(post("/api/v1/admin/users/999999999/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                ResetAdminUserPasswordRequest.builder().newPassword("ValidPass123!").build())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("USER_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-ADM-01..05 (RBAC): chỉ ADMIN đang ACTIVE được phép truy cập; chưa đăng nhập/LOCKED trả 401; vai trò khác trả 403")
    void listUsersEnforcesAdminRoleOnly() throws Exception {
        CreateAdminUserRequest sampleReq = CreateAdminUserRequest.builder()
                .email("rbac." + UUID.randomUUID().toString().substring(0, 6) + "@homestay.vn")
                .password("Password123!")
                .fullName("RBAC Test")
                .role("DIRECTOR")
                .build();
        String payload = objectMapper.writeValueAsString(sampleReq);
        String patchPayload = objectMapper.writeValueAsString(
                UpdateAdminUserRequest.builder().fullName("RBAC Patch").build());
        String statusPayload = objectMapper.writeValueAsString(
                UpdateAdminUserStatusRequest.builder().status("LOCKED").build());
        String resetPayload = objectMapper.writeValueAsString(
                ResetAdminUserPasswordRequest.builder().newPassword("ResetPass123!").build());

        // Chưa đăng nhập -> 401
        mockMvc.perform(get("/api/v1/admin/users"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/users")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(patchPayload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId() + "/status")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(statusPayload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/users/" + customer.getId() + "/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(resetPayload))
                .andExpect(status().isUnauthorized());

        // Tài khoản ADMIN đang bị khóa -> 401
        mockMvc.perform(get("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + lockedAdminToken))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/users")
                        .header("Authorization", "Bearer " + lockedAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId())
                        .header("Authorization", "Bearer " + lockedAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(patchPayload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId() + "/status")
                        .header("Authorization", "Bearer " + lockedAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(statusPayload))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/v1/admin/users/" + customer.getId() + "/reset-password")
                        .header("Authorization", "Bearer " + lockedAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(resetPayload))
                .andExpect(status().isUnauthorized());

        // DIRECTOR, MANAGER, CUSTOMER -> 403
        for (String forbiddenToken : new String[]{directorToken, managerToken, customerToken}) {
            mockMvc.perform(get("/api/v1/admin/users")
                            .header("Authorization", "Bearer " + forbiddenToken))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/api/v1/admin/users")
                            .header("Authorization", "Bearer " + forbiddenToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(payload))
                    .andExpect(status().isForbidden());
            mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId())
                            .header("Authorization", "Bearer " + forbiddenToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(patchPayload))
                    .andExpect(status().isForbidden());
            mockMvc.perform(patch("/api/v1/admin/users/" + customer.getId() + "/status")
                            .header("Authorization", "Bearer " + forbiddenToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(statusPayload))
                    .andExpect(status().isForbidden());
            mockMvc.perform(post("/api/v1/admin/users/" + customer.getId() + "/reset-password")
                            .header("Authorization", "Bearer " + forbiddenToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(resetPayload))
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
