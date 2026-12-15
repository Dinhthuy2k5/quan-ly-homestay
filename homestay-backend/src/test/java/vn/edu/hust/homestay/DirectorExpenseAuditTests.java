package vn.edu.hust.homestay;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.auth.security.JwtService;
import vn.edu.hust.homestay.expense.entity.Expense;
import vn.edu.hust.homestay.expense.entity.ExpenseAuditLog;
import vn.edu.hust.homestay.expense.entity.ExpenseCategory;
import vn.edu.hust.homestay.expense.repository.ExpenseAuditLogRepository;
import vn.edu.hust.homestay.expense.repository.ExpenseCategoryRepository;
import vn.edu.hust.homestay.expense.repository.ExpenseRepository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Transactional
class DirectorExpenseAuditTests {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private ExpenseCategoryRepository categoryRepository;
    @Autowired private ExpenseRepository expenseRepository;
    @Autowired private ExpenseAuditLogRepository auditLogRepository;
    @Autowired private JwtService jwtService;

    private MockMvc mockMvc;

    private User director;
    private User manager1;
    private User manager2;
    private User customer;

    private String directorToken;
    private String managerToken;
    private String customerToken;

    private Long hs1Id;
    private Long hs2Id;
    private ExpenseCategory catHs1;
    private ExpenseCategory catHs2;
    private Expense expHs1Active;
    private Expense expHs1Cancelled;
    private Expense expHs2Active;
    private String uniqueTag;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        director = userRepository.findByEmail("director@homestay.vn").orElseThrow();
        manager1 = userRepository.findByEmail("manager.maichau@homestay.vn").orElseThrow();
        manager2 = userRepository.findByEmail("manager.mocchau@homestay.vn").orElseThrow();
        customer = userRepository.findByEmail("an.nguyen@example.com")
                .orElseGet(() -> userRepository.findByEmail("customer@gmail.com").orElseThrow());

        directorToken = jwtService.generateAccessToken(director);
        managerToken = jwtService.generateAccessToken(manager1);
        customerToken = jwtService.generateAccessToken(customer);

        hs1Id = manager1.getHomestayId();
        hs2Id = manager2.getHomestayId();
        uniqueTag = "AUDIT-" + UUID.randomUUID().toString().substring(0, 8);

        catHs1 = new ExpenseCategory();
        catHs1.setHomestayId(hs1Id);
        catHs1.setName("Bảo trì " + uniqueTag);
        catHs1 = categoryRepository.saveAndFlush(catHs1);

        catHs2 = new ExpenseCategory();
        catHs2.setHomestayId(hs2Id);
        catHs2.setName("Điện nước " + uniqueTag);
        catHs2 = categoryRepository.saveAndFlush(catHs2);

        // Khoản chi 1 (HS1, ACTIVE, có 2 audit log: CREATED + UPDATED) — dùng khung ngày tương lai tách biệt
        expHs1Active = createSampleExpense(
                hs1Id, catHs1.getId(), 1_200_000L, LocalDate.of(2031, 5, 10),
                "Sửa máy bơm " + uniqueTag, "Điện cơ Hòa Bình " + uniqueTag,
                "HD-" + uniqueTag + "-01", Expense.PaymentMethod.BANK_TRANSFER, manager1.getId(), false
        );
        appendLog(expHs1Active.getId(), manager1.getId(), ExpenseAuditLog.Action.CREATED, null, "{\"amount\":1000000}", null);
        appendLog(expHs1Active.getId(), manager1.getId(), ExpenseAuditLog.Action.UPDATED, "{\"amount\":1000000}", "{\"amount\":1200000}", "Cập nhật hóa đơn VAT");

        // Khoản chi 2 (HS1, CANCELLED, có 2 audit log: CREATED + CANCELLED)
        expHs1Cancelled = createSampleExpense(
                hs1Id, catHs1.getId(), 450_000L, LocalDate.of(2031, 5, 12),
                "Nhập trùng vật tư " + uniqueTag, "Vật tư ABC " + uniqueTag,
                "HD-" + uniqueTag + "-02", Expense.PaymentMethod.CASH, manager1.getId(), true
        );
        appendLog(expHs1Cancelled.getId(), manager1.getId(), ExpenseAuditLog.Action.CREATED, null, "{\"amount\":450000}", null);
        appendLog(expHs1Cancelled.getId(), manager1.getId(), ExpenseAuditLog.Action.CANCELLED, "{\"amount\":450000}", "{\"amount\":450000,\"cancelledAt\":\"2031-05-12T10:00:00\"}", "Nhập trùng phiếu");

        // Khoản chi 3 (HS2, ACTIVE, có 1 audit log: CREATED)
        expHs2Active = createSampleExpense(
                hs2Id, catHs2.getId(), 2_500_000L, LocalDate.of(2031, 5, 15),
                "Tiền điện tháng 5 " + uniqueTag, "EVN Sơn La " + uniqueTag,
                "HD-" + uniqueTag + "-03", Expense.PaymentMethod.BANK_TRANSFER, manager2.getId(), false
        );
        appendLog(expHs2Active.getId(), manager2.getId(), ExpenseAuditLog.Action.CREATED, null, "{\"amount\":2500000}", null);
    }

    @Test
    @DisplayName("API-DIR-EXP-01 & 02: Lọc danh sách toàn chuỗi, tổng hợp hiệu lực / đã hủy và đếm auditLogCount")
    void listAndSummarizeCompanyWideExpenses() throws Exception {
        // 1. Tra cứu theo khoảng ngày 2031-05-01..2031-05-31 toàn chuỗi -> thấy đủ 3 khoản chi của cả 2 cơ sở
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("fromDate", "2031-05-01")
                        .param("toDate", "2031-05-31")
                        .param("sort", "amount,desc")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(3)))
                .andExpect(jsonPath("$.data[0].id", is(expHs2Active.getId().intValue())))
                .andExpect(jsonPath("$.data[0].auditLogCount", is(1)))
                .andExpect(jsonPath("$.data[0].status", is("ACTIVE")))
                .andExpect(jsonPath("$.data[1].id", is(expHs1Active.getId().intValue())))
                .andExpect(jsonPath("$.data[1].auditLogCount", is(2)))
                .andExpect(jsonPath("$.data[1].createdByName", is(manager1.getFullName())))
                .andExpect(jsonPath("$.data[2].id", is(expHs1Cancelled.getId().intValue())))
                .andExpect(jsonPath("$.data[2].status", is("CANCELLED")))
                .andExpect(jsonPath("$.data[2].cancelledByName", is(manager1.getFullName())))
                .andExpect(jsonPath("$.data[2].cancellationReason", is("Nhập trùng phiếu")));

        // 2. Lọc chỉ trạng thái CANCELLED
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("fromDate", "2031-05-01")
                        .param("toDate", "2031-05-31")
                        .param("status", "CANCELLED")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(expHs1Cancelled.getId().intValue())));

        // 3. Lọc theo homestayId + categoryId + status=ACTIVE
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("homestayId", String.valueOf(hs1Id))
                        .param("categoryId", String.valueOf(catHs1.getId()))
                        .param("status", "ACTIVE")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].id", is(expHs1Active.getId().intValue())));

        // 4. Tổng hợp toàn chuỗi theo khoảng ngày khớp chính xác Hiệu lực (3.700.000) và Đã hủy (450.000)
        mockMvc.perform(get("/api/v1/director/expenses/summary")
                        .param("fromDate", "2031-05-01")
                        .param("toDate", "2031-05-31")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.totalCount", is(3)))
                .andExpect(jsonPath("$.data.activeCount", is(2)))
                .andExpect(jsonPath("$.data.cancelledCount", is(1)))
                .andExpect(jsonPath("$.data.activeAmount", is(3_700_000)))
                .andExpect(jsonPath("$.data.cancelledAmount", is(450_000)));
    }

    @Test
    @DisplayName("API-DIR-EXP-03 & AUDIT-01: Lấy danh mục lọc và lịch sử audit kèm tên người thao tác")
    void categoriesAndHistoryEnrichedWithActorName() throws Exception {
        // Danh mục theo cơ sở 1
        mockMvc.perform(get("/api/v1/director/expenses/categories")
                        .param("homestayId", String.valueOf(hs1Id))
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].homestayId", everyItem(is(hs1Id.intValue()))))
                .andExpect(jsonPath("$.data[*].name", hasItem(catHs1.getName())));

        // Lịch sử khoản chi đã sửa kèm actorName
        mockMvc.perform(get("/api/v1/director/expenses/{expenseId}/history", expHs1Active.getId())
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.data[*].action", contains("CREATED", "UPDATED")))
                .andExpect(jsonPath("$.data[0].actorName", is(manager1.getFullName())))
                .andExpect(jsonPath("$.data[1].reason", is("Cập nhật hóa đơn VAT")))
                .andExpect(jsonPath("$.data[1].afterData.amount", is(1_200_000)));
    }

    @Test
    @DisplayName("Kiểm tra validation bộ lọc và phân quyền DIRECTOR (chặn MANAGER / CUSTOMER)")
    void enforcesValidationAndAuthorization() throws Exception {
        // fromDate > toDate -> 400 INVALID_DATE_RANGE
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("fromDate", "2026-12-20")
                        .param("toDate", "2026-12-01")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        // categoryId thuộc HS2 nhưng lọc homestayId = HS1 -> 404 EXPENSE_CATEGORY_NOT_FOUND
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("homestayId", String.valueOf(hs1Id))
                        .param("categoryId", String.valueOf(catHs2.getId()))
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("EXPENSE_CATEGORY_NOT_FOUND")));

        // status không hợp lệ -> 400 INVALID_STATUS
        mockMvc.perform(get("/api/v1/director/expenses")
                        .param("status", "UNKNOWN")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_STATUS")));

        // Manager & Customer bị chặn 403
        mockMvc.perform(get("/api/v1/director/expenses")
                        .header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/director/expenses/summary")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());

        // Danh mục toàn chuỗi trả >= 2 danh mục
        mockMvc.perform(get("/api/v1/director/expenses/categories")
                        .header("Authorization", "Bearer " + directorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(2))));
    }

    private Expense createSampleExpense(
            Long homestayId,
            Long categoryId,
            Long amount,
            LocalDate expenseDate,
            String description,
            String supplierName,
            String documentNumber,
            Expense.PaymentMethod paymentMethod,
            Long createdBy,
            boolean cancelled
    ) {
        Expense expense = new Expense();
        expense.setHomestayId(homestayId);
        expense.setCategoryId(categoryId);
        expense.setAmount(amount);
        expense.setExpenseDate(expenseDate);
        expense.setDescription(description);
        expense.setSupplierName(supplierName);
        expense.setDocumentType(Expense.DocumentType.INVOICE);
        expense.setDocumentNumber(documentNumber);
        expense.setDocumentDate(expenseDate);
        expense.setPaymentMethod(paymentMethod);
        expense.setProofUrl("/files/expenses/test-" + UUID.randomUUID() + ".pdf");
        expense.setCreatedBy(createdBy);
        if (cancelled) {
            expense.setCancelledAt(LocalDateTime.now(ZoneOffset.UTC));
            expense.setCancelledBy(createdBy);
            expense.setCancellationReason("Nhập trùng phiếu");
        }
        return expenseRepository.saveAndFlush(expense);
    }

    private void appendLog(
            Long expenseId,
            Long actorId,
            ExpenseAuditLog.Action action,
            String beforeJson,
            String afterJson,
            String reason
    ) {
        ExpenseAuditLog log = new ExpenseAuditLog();
        log.setExpenseId(expenseId);
        log.setActorId(actorId);
        log.setAction(action);
        log.setBeforeData(beforeJson);
        log.setAfterData(afterJson);
        log.setReason(reason);
        auditLogRepository.save(log);
    }
}
