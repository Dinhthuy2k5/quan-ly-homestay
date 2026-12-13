package vn.edu.hust.homestay;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
import vn.edu.hust.homestay.booking.entity.Booking;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.booking.entity.BookingRoom;
import vn.edu.hust.homestay.booking.entity.BookingRoomNight;
import vn.edu.hust.homestay.booking.repository.BookingRepository;
import vn.edu.hust.homestay.booking.repository.BookingRoomNightRepository;
import vn.edu.hust.homestay.booking.repository.BookingRoomRepository;
import vn.edu.hust.homestay.expense.entity.Expense;
import vn.edu.hust.homestay.expense.entity.ExpenseCategory;
import vn.edu.hust.homestay.expense.repository.ExpenseCategoryRepository;
import vn.edu.hust.homestay.expense.repository.ExpenseRepository;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;
import vn.edu.hust.homestay.payment.entity.Payment;
import vn.edu.hust.homestay.payment.repository.PaymentRepository;
import vn.edu.hust.homestay.room.entity.Room;
import vn.edu.hust.homestay.room.entity.Room.RoomStatus;
import vn.edu.hust.homestay.room.repository.RoomRepository;
import vn.edu.hust.homestay.room.repository.RoomTypeRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kiểm thử tích hợp cho API-REPORT-DIR-01 (GET /api/v1/director/reports/overview).
 */
@SpringBootTest
@Transactional
class DirectorReportTests {

    private static final ZoneId BUSINESS_TIME_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private HomestayRepository homestayRepository;
    @Autowired private RoomRepository roomRepository;
    @Autowired private RoomTypeRepository roomTypeRepository;
    @Autowired private BookingRepository bookingRepository;
    @Autowired private BookingRoomRepository bookingRoomRepository;
    @Autowired private BookingRoomNightRepository bookingRoomNightRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private ExpenseRepository expenseRepository;
    @Autowired private ExpenseCategoryRepository expenseCategoryRepository;
    @Autowired private JwtService jwtService;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private MockMvc mockMvc;

    private User director;
    private User maiChauManager;
    private User mocChauManager;
    private String directorToken;
    private String maiChauManagerToken;
    private String adminToken;
    private String customerToken;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(SecurityMockMvcConfigurers.springSecurity())
                .build();

        director = createTempUser("director-rpt", Role.DIRECTOR, UserStatus.ACTIVE);
        User admin = createTempUser("admin-rpt", Role.ADMIN, UserStatus.ACTIVE);
        User customer = createTempUser("customer-rpt", Role.CUSTOMER, UserStatus.ACTIVE);
        maiChauManager = userRepository.findByEmail("manager.maichau@homestay.vn").orElseThrow();
        mocChauManager = userRepository.findByEmail("manager.mocchau@homestay.vn").orElseThrow();

        directorToken = jwtService.generateAccessToken(director);
        maiChauManagerToken = jwtService.generateAccessToken(maiChauManager);
        adminToken = jwtService.generateAccessToken(admin);
        customerToken = jwtService.generateAccessToken(customer);
    }

    @Test
    @DisplayName("API-REPORT-DIR-01: tổng hợp toàn công ty, giữ cả cơ sở INACTIVE/0 đơn và khớp tuyệt đối với MGR-01")
    void overviewAggregatesCompanyWideAndReconcilesWithManagerReport() throws Exception {
        List<Room> maiChauRooms = roomRepository.findByHomestayIdAndStatus(
                maiChauManager.getHomestayId(), RoomStatus.ACTIVE);
        List<Room> mocChauRooms = roomRepository.findByHomestayIdAndStatus(
                mocChauManager.getHomestayId(), RoomStatus.ACTIVE);
        assertTrue(maiChauRooms.size() >= 4, "Cần ít nhất 4 phòng ACTIVE tại Mai Châu");
        assertTrue(mocChauRooms.size() >= 2, "Cần ít nhất 2 phòng ACTIVE tại Mộc Châu");

        // Tạo thêm 1 cơ sở INACTIVE không có phòng/booking để xác nhận vẫn xuất hiện trong byHomestay
        Homestay inactiveHomestay = new Homestay();
        inactiveHomestay.setName("Tam Ngung Report " + UUID.randomUUID().toString().substring(0, 6));
        inactiveHomestay.setProvince("Ninh Bình");
        inactiveHomestay.setAddress("123 Tràng An");
        inactiveHomestay.setHotlinePhone("0912345678");
        inactiveHomestay.setStatus(HomestayStatus.INACTIVE);
        inactiveHomestay = homestayRepository.saveAndFlush(inactiveHomestay);

        // Kỳ kiểm thử xa trong tương lai để tách biệt hoàn toàn với dữ liệu seed hiện tại
        LocalDate fromDate = LocalDate.of(2046, 5, 10);
        LocalDate toDate = LocalDate.of(2046, 5, 11);

        // Cơ sở Mai Châu: 3 booking hợp lệ trong kỳ (4 đêm-phòng), 2 check-in, 2 check-out (tính cả CHECKOUT-ON-START)
        createBookingWithNights(maiChauManager, maiChauRooms.get(0), BookingStatus.CONFIRMED,
                fromDate.minusDays(1), toDate.plusDays(1)); // giao kỳ: 2 đêm trong kỳ, check-in trước kỳ, check-out sau kỳ
        createBookingWithNights(maiChauManager, maiChauRooms.get(1), BookingStatus.CHECKED_IN,
                fromDate, fromDate.plusDays(1));             // 1 đêm, 1 check-in, 1 check-out
        createBookingWithNights(maiChauManager, maiChauRooms.get(2), BookingStatus.CHECKED_OUT,
                toDate, toDate.plusDays(1));                 // 1 đêm, 1 check-in, check-out sau kỳ
        createBookingWithNights(maiChauManager, maiChauRooms.get(3), BookingStatus.CONFIRMED,
                fromDate.minusDays(2), fromDate);            // trả phòng đúng ngày fromDate -> chỉ tính 1 check-out
        createBookingWithNights(maiChauManager, maiChauRooms.get(3), BookingStatus.PENDING_APPROVAL,
                fromDate, fromDate.plusDays(1));             // không tính vì đang chờ duyệt

        // Cơ sở Mộc Châu: 1 booking hợp lệ (2 đêm-phòng), 1 check-in, 0 check-out
        createBookingWithNights(mocChauManager, mocChauRooms.get(0), BookingStatus.CONFIRMED,
                fromDate, toDate.plusDays(1));

        // 1. Gọi API-REPORT-DIR-01 toàn công ty
        MvcResult dirResult = mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.fromDate", is(fromDate.toString())))
                .andExpect(jsonPath("$.data.toDate", is(toDate.toString())))
                .andExpect(jsonPath("$.data.homestayId", nullValue()))
                .andExpect(jsonPath("$.data.bookingCount", is(4)))
                .andExpect(jsonPath("$.data.checkIns", is(3)))
                .andExpect(jsonPath("$.data.checkOuts", is(2)))
                .andExpect(jsonPath("$.data.occupiedRoomNights", is(6)))
                .andReturn();

        JsonNode data = objectMapper.readTree(dirResult.getResponse().getContentAsString()).path("data");
        JsonNode byHomestay = data.path("byHomestay");
        assertTrue(byHomestay.isArray());
        assertEquals(data.path("homestayCount").asLong(), byHomestay.size());

        // Map: homestayId -> JsonNode phần tử trong byHomestay để kiểm tra đối soát
        Map<Long, JsonNode> itemByHomestayId = new HashMap<>();
        long sumActiveHomestays = 0L;
        long sumBookings = 0L;
        long sumCheckIns = 0L;
        long sumCheckOuts = 0L;
        long sumActiveRooms = 0L;
        long sumTotalRooms = 0L;
        long sumOccupiedNights = 0L;

        for (JsonNode item : byHomestay) {
            itemByHomestayId.put(item.path("homestayId").asLong(), item);
            if ("ACTIVE".equals(item.path("status").asText())) {
                sumActiveHomestays++;
            }
            sumBookings += item.path("bookingCount").asLong();
            sumCheckIns += item.path("checkIns").asLong();
            sumCheckOuts += item.path("checkOuts").asLong();
            sumActiveRooms += item.path("activeRooms").asLong();
            sumTotalRooms += item.path("totalRooms").asLong();
            sumOccupiedNights += item.path("occupiedRoomNights").asLong();
        }

        // Tổng công ty phải khớp tuyệt đối tổng các dòng trong byHomestay
        assertEquals(sumActiveHomestays, data.path("activeHomestays").asLong());
        assertEquals(sumBookings, data.path("bookingCount").asLong());
        assertEquals(sumCheckIns, data.path("checkIns").asLong());
        assertEquals(sumCheckOuts, data.path("checkOuts").asLong());
        assertEquals(sumActiveRooms, data.path("activeRooms").asLong());
        assertEquals(sumTotalRooms, data.path("totalRooms").asLong());
        assertEquals(sumOccupiedNights, data.path("occupiedRoomNights").asLong());

        // Cơ sở INACTIVE không có đơn/phòng vẫn phải xuất hiện đủ trong breakdown
        JsonNode inactiveItem = itemByHomestayId.get(inactiveHomestay.getId());
        assertNotNull(inactiveItem, "Cơ sở INACTIVE có 0 đơn vẫn phải có trong byHomestay");
        assertEquals("INACTIVE", inactiveItem.path("status").asText());
        assertEquals("Ninh Bình", inactiveItem.path("province").asText());
        assertEquals(0L, inactiveItem.path("bookingCount").asLong());
        assertEquals(0L, inactiveItem.path("occupiedRoomNights").asLong());

        // 2. Đối soát trực tiếp với API-REPORT-MGR-01 của Mai Châu trên cùng khoảng ngày
        MvcResult mgrResult = mockMvc.perform(get("/api/v1/manager/reports/overview")
                        .header("Authorization", "Bearer " + maiChauManagerToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrData = objectMapper.readTree(mgrResult.getResponse().getContentAsString()).path("data");
        JsonNode maiChauDirItem = itemByHomestayId.get(maiChauManager.getHomestayId());
        assertNotNull(maiChauDirItem);
        assertEquals(mgrData.path("bookingCount").asLong(), maiChauDirItem.path("bookingCount").asLong());
        assertEquals(mgrData.path("checkIns").asLong(), maiChauDirItem.path("checkIns").asLong());
        assertEquals(mgrData.path("checkOuts").asLong(), maiChauDirItem.path("checkOuts").asLong());
        assertEquals(mgrData.path("activeRooms").asLong(), maiChauDirItem.path("activeRooms").asLong());
        assertEquals(mgrData.path("totalRooms").asLong(), maiChauDirItem.path("totalRooms").asLong());
        assertEquals(mgrData.path("occupiedRoomNights").asLong(), maiChauDirItem.path("occupiedRoomNights").asLong());
    }

    @Test
    @DisplayName("API-REPORT-DIR-01: mặc định từ ngày 1 tháng hiện tại đến hôm nay (GMT+7) và hỗ trợ lọc theo homestayId")
    void overviewDefaultsDateRangeAndSupportsHomestayFilter() throws Exception {
        LocalDate today = LocalDate.now(BUSINESS_TIME_ZONE);
        long maiChauId = maiChauManager.getHomestayId();
        long expectedActiveRooms = roomRepository.countByHomestayIdAndStatus(maiChauId, RoomStatus.ACTIVE);
        long expectedTotalRooms = roomRepository.countByHomestayId(maiChauId);

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", String.valueOf(maiChauId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.fromDate", is(today.withDayOfMonth(1).toString())))
                .andExpect(jsonPath("$.data.toDate", is(today.toString())))
                .andExpect(jsonPath("$.data.homestayId", is((int) maiChauId)))
                .andExpect(jsonPath("$.data.homestayCount", is(1)))
                .andExpect(jsonPath("$.data.activeRooms", is((int) expectedActiveRooms)))
                .andExpect(jsonPath("$.data.totalRooms", is((int) expectedTotalRooms)))
                .andExpect(jsonPath("$.data.byHomestay", hasSize(1)))
                .andExpect(jsonPath("$.data.byHomestay[0].homestayId", is((int) maiChauId)));
    }

    @Test
    @DisplayName("API-REPORT-DIR-01: kiểm tra biên lỗi INVALID_DATE_RANGE, INVALID_HOMESTAY_ID và HOMESTAY_NOT_FOUND")
    void overviewValidatesQueryParams() throws Exception {
        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", "2046-05-15")
                        .param("toDate", "2046-05-10"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", "10/05/2046"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_HOMESTAY_ID")));

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_HOMESTAY_ID")));

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", "999999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-REPORT-DIR-01: chỉ DIRECTOR được phép truy cập; từ chối chưa đăng nhập, MANAGER, ADMIN và CUSTOMER")
    void overviewEnforcesDirectorRbac() throws Exception {
        mockMvc.perform(get("/api/v1/director/reports/overview"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + maiChauManagerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/director/reports/overview")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API-REPORT-DIR-02: tổng hợp thu/chi/lợi nhuận, gộp danh mục toàn công ty, breakdown đầy đủ và khớp MGR-02")
    void financeAggregatesCompanyWideBreakdownsAndReconcilesWithManagerReport() throws Exception {
        List<Room> maiChauRooms = roomRepository.findByHomestayIdAndStatus(
                maiChauManager.getHomestayId(), RoomStatus.ACTIVE);
        List<Room> mocChauRooms = roomRepository.findByHomestayIdAndStatus(
                mocChauManager.getHomestayId(), RoomStatus.ACTIVE);
        assertTrue(!maiChauRooms.isEmpty() && !mocChauRooms.isEmpty());

        LocalDate fromDate = LocalDate.of(2047, 6, 10);
        LocalDate toDate = LocalDate.of(2047, 6, 12);

        Booking mcBooking = createBookingWithNights(maiChauManager, maiChauRooms.get(0),
                BookingStatus.CHECKED_OUT, fromDate, toDate);
        Booking mchBooking = createBookingWithNights(mocChauManager, mocChauRooms.get(0),
                BookingStatus.CONFIRMED, fromDate, toDate);

        // Ranh giới múi giờ Việt Nam (+07:00):
        // 2047-06-09T17:30:00Z = 2047-06-10 00:30 GMT+7 -> THUỘC kỳ
        // 2047-06-12T17:00:00Z = 2047-06-13 00:00 GMT+7 -> NGOÀI kỳ
        LocalDateTime inPeriodStartUtc = LocalDateTime.of(2047, 6, 9, 17, 30, 0);
        LocalDateTime inPeriodMidUtc = LocalDateTime.of(2047, 6, 11, 5, 0, 0);
        LocalDateTime outOfPeriodUtc = LocalDateTime.of(2047, 6, 12, 17, 0, 0);

        // Mai Châu: thu 1.000.000 (300k DEPOSIT VNPAY + 700k PAYMENT CASH), hoàn 100k BANK_TRANSFER => revenue = 900k
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.DEPOSIT, 300_000L,
                Payment.PaymentMethod.VNPAY, Payment.PaymentStatus.CONFIRMED, inPeriodStartUtc);
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.PAYMENT, 700_000L,
                Payment.PaymentMethod.CASH, Payment.PaymentStatus.CONFIRMED, inPeriodMidUtc);
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.REFUND, 100_000L,
                Payment.PaymentMethod.BANK_TRANSFER, Payment.PaymentStatus.CONFIRMED, inPeriodMidUtc);
        // Giao dịch không được tính: PENDING, REJECTED và giao dịch ngoài kỳ
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.PAYMENT, 500_000L,
                Payment.PaymentMethod.CASH, Payment.PaymentStatus.PENDING, null);
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.DEPOSIT, 400_000L,
                Payment.PaymentMethod.BANK_TRANSFER, Payment.PaymentStatus.REJECTED, null);
        createPayment(maiChauManager, mcBooking, Payment.PaymentType.PAYMENT, 999_000L,
                Payment.PaymentMethod.CASH, Payment.PaymentStatus.CONFIRMED, outOfPeriodUtc);

        // Mộc Châu: thu 500.000 (DEPOSIT BANK_TRANSFER) => revenue = 500k
        createPayment(mocChauManager, mchBooking, Payment.PaymentType.DEPOSIT, 500_000L,
                Payment.PaymentMethod.BANK_TRANSFER, Payment.PaymentStatus.CONFIRMED, inPeriodMidUtc);

        // Chi phí: cùng tên danh mục "Điện nước Test" ở cả 2 cơ sở -> phải gộp thành 1 dòng ở cấp toàn công ty
        String sharedCatName = "Điện nước Test " + UUID.randomUUID().toString().substring(0, 5);
        ExpenseCategory mcUtilCat = createExpenseCategory(maiChauManager.getHomestayId(), sharedCatName);
        ExpenseCategory mchUtilCat = createExpenseCategory(mocChauManager.getHomestayId(), "  " + sharedCatName.toLowerCase() + " ");
        ExpenseCategory mcMaintCat = createExpenseCategory(maiChauManager.getHomestayId(),
                "Bảo trì Test " + UUID.randomUUID().toString().substring(0, 5));

        // Mai Châu chi: 200k (INVOICE, BANK_TRANSFER) + 150k (RECEIPT, CASH) = 350k (bỏ qua 80k đã hủy)
        createExpense(maiChauManager, mcUtilCat, 200_000L, fromDate,
                Expense.DocumentType.INVOICE, Expense.PaymentMethod.BANK_TRANSFER, false);
        createExpense(maiChauManager, mcMaintCat, 150_000L, toDate,
                Expense.DocumentType.RECEIPT, Expense.PaymentMethod.CASH, false);
        createExpense(maiChauManager, mcMaintCat, 80_000L, fromDate,
                Expense.DocumentType.RECEIPT, Expense.PaymentMethod.CASH, true);

        // Mộc Châu chi: 100k (BANK_TRANSFER_CONFIRMATION, CARD) = 100k
        createExpense(mocChauManager, mchUtilCat, 100_000L, fromDate.plusDays(1),
                Expense.DocumentType.BANK_TRANSFER_CONFIRMATION, Expense.PaymentMethod.CARD, false);

        // Tổng kỳ vọng toàn công ty:
        // grossReceipts = 1.500.000, depositReceipts = 800.000, settlementReceipts = 700.000, refunds = 100.000
        // revenue = 1.400.000, expense = 450.000, profit = 950.000, profitMarginPercent = 67.9%
        MvcResult dirResult = mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.fromDate", is(fromDate.toString())))
                .andExpect(jsonPath("$.data.toDate", is(toDate.toString())))
                .andExpect(jsonPath("$.data.homestayId", nullValue()))
                .andExpect(jsonPath("$.data.categoryId", nullValue()))
                .andExpect(jsonPath("$.data.grossReceipts", is(1_500_000)))
                .andExpect(jsonPath("$.data.depositReceipts", is(800_000)))
                .andExpect(jsonPath("$.data.settlementReceipts", is(700_000)))
                .andExpect(jsonPath("$.data.refunds", is(100_000)))
                .andExpect(jsonPath("$.data.revenue", is(1_400_000)))
                .andExpect(jsonPath("$.data.expense", is(450_000)))
                .andExpect(jsonPath("$.data.profit", is(950_000)))
                .andExpect(jsonPath("$.data.profitMarginPercent", is(67.9)))
                .andExpect(jsonPath("$.data.receiptCount", is(3)))
                .andExpect(jsonPath("$.data.refundCount", is(1)))
                .andExpect(jsonPath("$.data.expenseCount", is(3)))
                .andExpect(jsonPath("$.data.expensesByCategory", hasSize(2)))
                .andExpect(jsonPath("$.data.expensesByCategory[0].categoryId", nullValue()))
                .andExpect(jsonPath("$.data.expensesByCategory[0].totalAmount", is(300_000)))
                .andExpect(jsonPath("$.data.expensesByCategory[0].expenseCount", is(2)))
                .andExpect(jsonPath("$.data.receiptsByPaymentMethod", hasSize(3)))
                .andReturn();

        JsonNode data = objectMapper.readTree(dirResult.getResponse().getContentAsString()).path("data");

        // Kiểm tra tổng các bảng phân tích khớp tuyệt đối số tổng toàn công ty
        long sumByHsRevenue = 0L;
        long sumByHsExpense = 0L;
        long sumByHsProfit = 0L;
        JsonNode maiChauDirItem = null;
        for (JsonNode hs : data.path("byHomestay")) {
            sumByHsRevenue += hs.path("revenue").asLong();
            sumByHsExpense += hs.path("expense").asLong();
            sumByHsProfit += hs.path("profit").asLong();
            if (hs.path("homestayId").asLong() == maiChauManager.getHomestayId()) {
                maiChauDirItem = hs;
            }
        }
        assertEquals(1_400_000L, sumByHsRevenue);
        assertEquals(450_000L, sumByHsExpense);
        assertEquals(950_000L, sumByHsProfit);
        assertNotNull(maiChauDirItem);

        long sumReceiptNet = 0L;
        for (JsonNode item : data.path("receiptsByPaymentMethod")) {
            sumReceiptNet += item.path("netRevenue").asLong();
        }
        assertEquals(1_400_000L, sumReceiptNet);

        // Đối soát trực tiếp với API-REPORT-MGR-02 của Mai Châu trên cùng kỳ
        MvcResult mgrResult = mockMvc.perform(get("/api/v1/manager/reports/finance")
                        .header("Authorization", "Bearer " + maiChauManagerToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode mgrData = objectMapper.readTree(mgrResult.getResponse().getContentAsString()).path("data");
        assertEquals(mgrData.path("grossReceipts").asLong(), maiChauDirItem.path("grossReceipts").asLong());
        assertEquals(mgrData.path("refunds").asLong(), maiChauDirItem.path("refunds").asLong());
        assertEquals(mgrData.path("revenue").asLong(), maiChauDirItem.path("revenue").asLong());
        assertEquals(mgrData.path("expense").asLong(), maiChauDirItem.path("expense").asLong());
        assertEquals(mgrData.path("profit").asLong(), maiChauDirItem.path("profit").asLong());
    }

    @Test
    @DisplayName("API-REPORT-DIR-02: hỗ trợ lọc theo homestayId và categoryId (giữ nguyên categoryId thực tế)")
    void financeSupportsHomestayAndCategoryFilters() throws Exception {
        LocalDate fromDate = LocalDate.of(2047, 7, 1);
        LocalDate toDate = LocalDate.of(2047, 7, 5);
        long maiChauId = maiChauManager.getHomestayId();

        ExpenseCategory catA = createExpenseCategory(maiChauId, "Vật tư A " + UUID.randomUUID().toString().substring(0, 5));
        ExpenseCategory catB = createExpenseCategory(maiChauId, "Vật tư B " + UUID.randomUUID().toString().substring(0, 5));
        createExpense(maiChauManager, catA, 250_000L, fromDate,
                Expense.DocumentType.INVOICE, Expense.PaymentMethod.BANK_TRANSFER, false);
        createExpense(maiChauManager, catB, 100_000L, toDate,
                Expense.DocumentType.RECEIPT, Expense.PaymentMethod.CASH, false);

        // Lọc theo homestayId -> trả đủ 2 danh mục kèm categoryId thực tế
        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("homestayId", String.valueOf(maiChauId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.homestayId", is((int) maiChauId)))
                .andExpect(jsonPath("$.data.expense", is(350_000)))
                .andExpect(jsonPath("$.data.byHomestay", hasSize(1)))
                .andExpect(jsonPath("$.data.expensesByCategory", hasSize(2)))
                .andExpect(jsonPath("$.data.expensesByCategory[0].categoryId", is(catA.getId().intValue())));

        // Lọc kết hợp homestayId + categoryId -> chỉ còn chi phí của catA
        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("homestayId", String.valueOf(maiChauId))
                        .param("categoryId", String.valueOf(catA.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.homestayId", is((int) maiChauId)))
                .andExpect(jsonPath("$.data.categoryId", is(catA.getId().intValue())))
                .andExpect(jsonPath("$.data.expense", is(250_000)))
                .andExpect(jsonPath("$.data.expenseCount", is(1)))
                .andExpect(jsonPath("$.data.expensesByCategory", hasSize(1)))
                .andExpect(jsonPath("$.data.expensesByCategory[0].categoryId", is(catA.getId().intValue())));
    }

    @Test
    @DisplayName("API-REPORT-DIR-02: kiểm tra biên lỗi tham số và phân quyền DIRECTOR")
    void financeValidatesParamsAndEnforcesRbac() throws Exception {
        ExpenseCategory mocChauCat = createExpenseCategory(
                mocChauManager.getHomestayId(), "Mộc Châu Cat " + UUID.randomUUID().toString().substring(0, 5));

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", "2047-06-15")
                        .param("toDate", "2047-06-10"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_HOMESTAY_ID")));

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", "999999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_FOUND")));

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("categoryId", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_CATEGORY_ID")));

        // Danh mục thuộc Mộc Châu nhưng lọc trên homestayId = Mai Châu -> 404 EXPENSE_CATEGORY_NOT_FOUND
        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("homestayId", String.valueOf(maiChauManager.getHomestayId()))
                        .param("categoryId", String.valueOf(mocChauCat.getId())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("EXPENSE_CATEGORY_NOT_FOUND")));

        // RBAC
        mockMvc.perform(get("/api/v1/director/reports/finance"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + maiChauManagerToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/v1/director/reports/finance")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());
    }

    private User createTempUser(String prefix, Role role, UserStatus status) {
        User user = new User();
        user.setEmail(prefix + "-" + UUID.randomUUID() + "@homestay.test");
        user.setPasswordHash("test-only");
        user.setFullName("Test " + role.name());
        user.setPhone("098" + UUID.randomUUID().toString().replace("-", "").substring(0, 7));
        user.setRole(role);
        user.setStatus(status);
        return userRepository.saveAndFlush(user);
    }

    private Booking createBookingWithNights(
            User creator,
            Room room,
            BookingStatus status,
            LocalDate checkIn,
            LocalDate checkOut
    ) {
        Booking booking = new Booking();
        booking.setCode("DRP-" + UUID.randomUUID().toString().replace("-", "").substring(0, 8));
        booking.setHomestayId(room.getHomestayId());
        booking.setContactName("Director report test");
        booking.setContactPhone("0901234567");
        booking.setCheckInDate(checkIn);
        booking.setCheckOutDate(checkOut);
        booking.setGuestCount((short) 2);
        booking.setStatus(status);
        booking.setRoomTotalPrice(200_000L);
        booking.setDepositAmount(60_000L);
        booking.setHoldExpiresAt(LocalDateTime.now(ZoneOffset.UTC).plusDays(1));
        booking.setCreatedBy(creator.getId());
        booking.setPolicySnapshot("{}");
        if (status == BookingStatus.CONFIRMED || status == BookingStatus.CHECKED_IN || status == BookingStatus.CHECKED_OUT) {
            booking.setApprovedBy(creator.getId());
            booking.setApprovedAt(Instant.now());
        }
        Booking saved = bookingRepository.saveAndFlush(booking);
        bookingRoomRepository.saveAndFlush(new BookingRoom(saved.getId(), room.getHomestayId(), room.getId()));
        for (LocalDate stayDate = checkIn; stayDate.isBefore(checkOut); stayDate = stayDate.plusDays(1)) {
            bookingRoomNightRepository.saveAndFlush(new BookingRoomNight(
                    room.getId(), stayDate, saved.getId(), room.getHomestayId(), 200_000L, "BASE"));
        }
        return saved;
    }

    private Payment createPayment(
            User actor,
            Booking booking,
            Payment.PaymentType type,
            long amount,
            Payment.PaymentMethod method,
            Payment.PaymentStatus status,
            LocalDateTime confirmedAtUtc
    ) {
        Payment payment = new Payment();
        payment.setBookingId(booking.getId());
        payment.setHomestayId(booking.getHomestayId());
        payment.setType(type);
        payment.setAmount(amount);
        payment.setMethod(method);
        payment.setStatus(status);
        payment.setCreatedBy(actor.getId());
        if (status == Payment.PaymentStatus.CONFIRMED) {
            payment.setConfirmedBy(actor.getId());
            payment.setConfirmedAt(confirmedAtUtc);
            if (method == Payment.PaymentMethod.VNPAY) {
                payment.setProviderOrderId("VNP-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
                payment.setProviderTransId("TR-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
            }
        } else if (status == Payment.PaymentStatus.REJECTED) {
            payment.setRejectionReason("Rejected in director finance test");
        }
        return paymentRepository.saveAndFlush(payment);
    }

    private ExpenseCategory createExpenseCategory(Long homestayId, String name) {
        ExpenseCategory category = new ExpenseCategory();
        category.setHomestayId(homestayId);
        category.setName(name);
        return expenseCategoryRepository.saveAndFlush(category);
    }

    private Expense createExpense(
            User actor,
            ExpenseCategory category,
            long amount,
            LocalDate expenseDate,
            Expense.DocumentType documentType,
            Expense.PaymentMethod paymentMethod,
            boolean cancelled
    ) {
        Expense expense = new Expense();
        expense.setHomestayId(category.getHomestayId());
        expense.setCategoryId(category.getId());
        expense.setAmount(amount);
        expense.setExpenseDate(expenseDate);
        expense.setDescription("Director finance report test");
        expense.setDocumentType(documentType);
        expense.setPaymentMethod(paymentMethod);
        expense.setProofUrl("/uploads/expenses/test-proof.jpg");
        expense.setCreatedBy(actor.getId());
        if (cancelled) {
            expense.setCancelledAt(LocalDateTime.now(ZoneOffset.UTC));
            expense.setCancelledBy(actor.getId());
            expense.setCancellationReason("Cancelled in test");
        }
        return expenseRepository.saveAndFlush(expense);
    }

    @Test
    @DisplayName("API-REPORT-DIR-03: tổng hợp công suất toàn chuỗi theo cơ sở, hạng phòng, từng ngày và đối soát khớp 100% MGR-03")
    void occupancyAggregatesCompanyWideAndReconcilesWithManagerReport() throws Exception {
        List<Room> maiChauRooms = roomRepository.findByHomestayIdAndStatus(
                maiChauManager.getHomestayId(), RoomStatus.ACTIVE);
        List<Room> mocChauRooms = roomRepository.findByHomestayIdAndStatus(
                mocChauManager.getHomestayId(), RoomStatus.ACTIVE);
        assertTrue(maiChauRooms.size() >= 2, "Cần ít nhất 2 phòng ACTIVE tại Mai Châu");
        assertTrue(mocChauRooms.size() >= 1, "Cần ít nhất 1 phòng ACTIVE tại Mộc Châu");

        // Tạo 1 cơ sở INACTIVE không có phòng/đơn để xác nhận vẫn xuất hiện trong byHomestay
        Homestay inactiveHomestay = new Homestay();
        inactiveHomestay.setName("Tam Ngung Occ " + UUID.randomUUID().toString().substring(0, 6));
        inactiveHomestay.setProvince("Ninh Bình");
        inactiveHomestay.setAddress("456 Tràng An");
        inactiveHomestay.setHotlinePhone("0912345679");
        inactiveHomestay.setStatus(HomestayStatus.INACTIVE);
        inactiveHomestay = homestayRepository.saveAndFlush(inactiveHomestay);

        // Kỳ 3 ngày [2047-06-10 .. 2047-06-12] hoàn toàn sạch dữ liệu seed
        LocalDate fromDate = LocalDate.of(2047, 6, 10);
        LocalDate toDate = LocalDate.of(2047, 6, 12);

        // Mai Châu: 3 đêm-phòng hợp lệ (ngày 10: 2 phòng, ngày 11: 1 phòng, ngày 12: 0 phòng)
        createBookingWithNights(maiChauManager, maiChauRooms.get(0), BookingStatus.CONFIRMED,
                fromDate, fromDate.plusDays(2)); // đêm 10 & đêm 11 (200k x 2)
        createBookingWithNights(maiChauManager, maiChauRooms.get(1), BookingStatus.CHECKED_IN,
                fromDate, fromDate.plusDays(1)); // đêm 10 (200k)
        // Đơn chưa duyệt không được tính công suất
        createBookingWithNights(maiChauManager, maiChauRooms.get(1), BookingStatus.PENDING_APPROVAL,
                toDate, toDate.plusDays(1));

        // Mộc Châu: 1 đêm-phòng hợp lệ vào ngày 12
        createBookingWithNights(mocChauManager, mocChauRooms.get(0), BookingStatus.CHECKED_OUT,
                toDate, toDate.plusDays(1)); // đêm 12 (200k)

        // 1. Gọi API-REPORT-DIR-03 toàn chuỗi
        MvcResult companyRes = mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.fromDate", is(fromDate.toString())))
                .andExpect(jsonPath("$.data.toDate", is(toDate.toString())))
                .andExpect(jsonPath("$.data.homestayId", nullValue()))
                .andExpect(jsonPath("$.data.roomTypeId", nullValue()))
                .andExpect(jsonPath("$.data.periodDays", is(3)))
                .andExpect(jsonPath("$.data.occupiedRoomNights", is(4)))
                .andExpect(jsonPath("$.data.bookedRoomValue", is(800_000)))
                .andExpect(jsonPath("$.data.adr", is(200_000)))
                .andExpect(jsonPath("$.data.byDate", hasSize(3)))
                .andReturn();

        JsonNode data = objectMapper.readTree(companyRes.getResponse().getContentAsString()).path("data");
        long totalRooms = data.path("totalRooms").asLong();
        assertEquals(totalRooms * 3L, data.path("capacityRoomNights").asLong());
        assertEquals(totalRooms * 3L - 4L, data.path("vacantRoomNights").asLong());

        // Kiểm tra byDate từng ngày: 10/06 = 2 phòng, 11/06 = 1 phòng, 12/06 = 1 phòng
        JsonNode byDate = data.path("byDate");
        assertEquals("2047-06-10", byDate.get(0).path("stayDate").asText());
        assertEquals(2L, byDate.get(0).path("occupiedRooms").asLong());
        assertEquals(400_000L, byDate.get(0).path("bookedRoomValue").asLong());
        assertEquals("2047-06-11", byDate.get(1).path("stayDate").asText());
        assertEquals(1L, byDate.get(1).path("occupiedRooms").asLong());
        assertEquals("2047-06-12", byDate.get(2).path("stayDate").asText());
        assertEquals(1L, byDate.get(2).path("occupiedRooms").asLong());

        // Kiểm tra byHomestay giữ cả cơ sở INACTIVE và cộng dồn khớp tuyệt đối
        JsonNode byHomestay = data.path("byHomestay");
        boolean foundInactive = false;
        long sumHomestayOccupied = 0L;
        long sumHomestayRooms = 0L;
        for (JsonNode hs : byHomestay) {
            sumHomestayOccupied += hs.path("occupiedRoomNights").asLong();
            sumHomestayRooms += hs.path("totalRooms").asLong();
            if (hs.path("homestayId").asLong() == inactiveHomestay.getId()) {
                foundInactive = true;
                assertEquals("INACTIVE", hs.path("status").asText());
                assertEquals(0L, hs.path("occupiedRoomNights").asLong());
            }
        }
        assertTrue(foundInactive, "Cơ sở INACTIVE phải xuất hiện trong byHomestay");
        assertEquals(4L, sumHomestayOccupied);
        assertEquals(totalRooms, sumHomestayRooms);

        // Kiểm tra byRoomType toàn chuỗi (roomTypeId = null) cộng dồn khớp tuyệt đối
        JsonNode byRoomType = data.path("byRoomType");
        assertTrue(byRoomType.isArray() && byRoomType.size() > 0);
        long sumRtOccupied = 0L;
        long sumRtRooms = 0L;
        for (JsonNode rt : byRoomType) {
            assertTrue(rt.path("roomTypeId").isNull(), "Toàn chuỗi gom theo tên nên roomTypeId = null");
            sumRtOccupied += rt.path("occupiedRoomNights").asLong();
            sumRtRooms += rt.path("totalRooms").asLong();
        }
        assertEquals(4L, sumRtOccupied);
        assertEquals(totalRooms, sumRtRooms);

        // 2. Đối soát lọc theo Mai Châu với API-REPORT-MGR-03 của Manager Mai Châu
        MvcResult dirScoped = mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("homestayId", String.valueOf(maiChauManager.getHomestayId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.homestayCount", is(1)))
                .andExpect(jsonPath("$.data.occupiedRoomNights", is(3)))
                .andReturn();

        MvcResult mgrRes = mockMvc.perform(get("/api/v1/manager/reports/occupancy")
                        .header("Authorization", "Bearer " + maiChauManagerToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString()))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode dirScopedData = objectMapper.readTree(dirScoped.getResponse().getContentAsString()).path("data");
        JsonNode mgrData = objectMapper.readTree(mgrRes.getResponse().getContentAsString()).path("data");
        assertEquals(mgrData.path("totalRooms").asLong(), dirScopedData.path("totalRooms").asLong());
        assertEquals(mgrData.path("activeRooms").asLong(), dirScopedData.path("activeRooms").asLong());
        assertEquals(mgrData.path("capacityRoomNights").asLong(), dirScopedData.path("capacityRoomNights").asLong());
        assertEquals(mgrData.path("occupiedRoomNights").asLong(), dirScopedData.path("occupiedRoomNights").asLong());
        assertEquals(mgrData.path("vacantRoomNights").asLong(), dirScopedData.path("vacantRoomNights").asLong());
        assertEquals(mgrData.path("occupancyRate").asDouble(), dirScopedData.path("occupancyRate").asDouble());
        for (int i = 0; i < 3; i++) {
            assertEquals(
                    mgrData.path("byDate").get(i).path("occupiedRooms").asLong(),
                    dirScopedData.path("byDate").get(i).path("occupiedRooms").asLong());
        }

        // Khi lọc theo 1 cơ sở, byRoomType phải giữ nguyên roomTypeId thực tế
        assertTrue(dirScopedData.path("byRoomType").size() > 0);
        assertNotNull(dirScopedData.path("byRoomType").get(0).path("roomTypeId").asLong());
        assertEquals(
                maiChauManager.getHomestayId().longValue(),
                dirScopedData.path("byRoomType").get(0).path("homestayId").asLong());
    }

    @Test
    @DisplayName("API-REPORT-DIR-03: lọc theo roomTypeId, kiểm tra ràng buộc phạm vi, khoảng ngày và phân quyền")
    void occupancyFiltersByRoomTypeAndEnforcesValidationAndAuthorization() throws Exception {
        Long maiChauId = maiChauManager.getHomestayId();
        Long mocChauId = mocChauManager.getHomestayId();
        Long maiChauRtId = roomTypeRepository.findByHomestayIdOrderByNameAsc(maiChauId).get(0).getId();
        Long mocChauRtId = roomTypeRepository.findByHomestayIdOrderByNameAsc(mocChauId).get(0).getId();

        LocalDate fromDate = LocalDate.of(2047, 7, 1);
        LocalDate toDate = LocalDate.of(2047, 7, 5);

        // Lọc theo homestayId + roomTypeId hợp lệ -> trả đúng 1 hạng phòng & 1 cơ sở
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("homestayId", String.valueOf(maiChauId))
                        .param("roomTypeId", String.valueOf(maiChauRtId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.homestayCount", is(1)))
                .andExpect(jsonPath("$.data.byRoomType", hasSize(1)))
                .andExpect(jsonPath("$.data.byRoomType[0].roomTypeId", is(maiChauRtId.intValue())))
                .andExpect(jsonPath("$.data.byDate", hasSize(5)));

        // Lọc chỉ theo roomTypeId (không truyền homestayId) -> tự khoanh vùng đúng cơ sở sở hữu hạng phòng
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("roomTypeId", String.valueOf(maiChauRtId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.homestayCount", is(1)))
                .andExpect(jsonPath("$.data.byHomestay[0].homestayId", is(maiChauId.intValue())));

        // roomTypeId thuộc Mộc Châu nhưng lọc homestayId Mai Châu -> 404 ROOM_TYPE_NOT_FOUND
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", fromDate.toString())
                        .param("toDate", toDate.toString())
                        .param("homestayId", String.valueOf(maiChauId))
                        .param("roomTypeId", String.valueOf(mocChauRtId)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code", is("ROOM_TYPE_NOT_FOUND")));

        // Khoảng ngày vượt quá 366 ngày -> 400 INVALID_DATE_RANGE
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("fromDate", "2046-01-01")
                        .param("toDate", "2047-01-05"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        // roomTypeId không hợp lệ -> 400 INVALID_ROOM_TYPE_ID
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + directorToken)
                        .param("roomTypeId", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_ROOM_TYPE_ID")));

        // Phân quyền: Manager / Admin / Customer bị 403, không token bị 401
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + maiChauManagerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/director/reports/occupancy")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/v1/director/reports/occupancy"))
                .andExpect(status().isUnauthorized());
    }
}
