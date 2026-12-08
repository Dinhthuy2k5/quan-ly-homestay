package vn.edu.hust.homestay;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;
import vn.edu.hust.homestay.auth.entity.Role;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.entity.UserStatus;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.auth.security.JwtService;
import vn.edu.hust.homestay.booking.dto.ManagerAdjustBookingRequest;
import vn.edu.hust.homestay.booking.dto.ManagerCreateBookingRequest;
import vn.edu.hust.homestay.booking.service.BookingHoldExpirationService;
import vn.edu.hust.homestay.booking.service.ManagerBookingService;
import vn.edu.hust.homestay.service.dto.CustomerBookingServiceSelectionRequest;
import vn.edu.hust.homestay.service.dto.ManagerBookServiceRequest;
import vn.edu.hust.homestay.booking.entity.Booking;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.booking.entity.BookingRoom;
import vn.edu.hust.homestay.booking.entity.BookingRoomNight;
import vn.edu.hust.homestay.booking.repository.BookingRepository;
import vn.edu.hust.homestay.booking.repository.BookingRoomNightRepository;
import vn.edu.hust.homestay.booking.repository.BookingRoomRepository;
import vn.edu.hust.homestay.payment.entity.Payment;
import vn.edu.hust.homestay.payment.repository.PaymentRepository;
import vn.edu.hust.homestay.room.entity.Room;
import vn.edu.hust.homestay.room.entity.Room.RoomStatus;
import vn.edu.hust.homestay.room.repository.RoomRepository;
import vn.edu.hust.homestay.service.entity.BookingService;
import vn.edu.hust.homestay.service.entity.BookingService.BookingServiceStatus;
import vn.edu.hust.homestay.service.repository.BookingServiceRepository;
import vn.edu.hust.homestay.service.repository.ServiceRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Kiểm thử tích hợp & nghiệp vụ cho:
 * - API-MGR-BOOK-01: Danh sách booking cơ sở
 * - API-MGR-BOOK-02: Đặt phòng hộ khách
 */
@SpringBootTest
@Transactional
class ManagerBookingTests {

    @Autowired private WebApplicationContext context;
    @Autowired private UserRepository userRepository;
    @Autowired private RoomRepository roomRepository;
    @Autowired private BookingRepository bookingRepository;
    @Autowired private BookingRoomRepository bookingRoomRepository;
    @Autowired private PaymentRepository paymentRepository;
    @Autowired private BookingServiceRepository bookingServiceRepository;
    @Autowired private ServiceRepository serviceRepository;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private BookingRoomNightRepository bookingRoomNightRepository;
    @Autowired private JwtService jwtService;
    @Autowired private ManagerBookingService managerBookingService;
    @Autowired private BookingHoldExpirationService bookingHoldExpirationService;

    private MockMvc mockMvc;
    private final ObjectMapper objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());

    private User manager1;
    private User manager2;
    private String tokenMgr1;
    private String tokenMgr2;
    private Long homestay1Id;
    private Long homestay2Id;
    private Room room1;
    private Room room2;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(springSecurity())
                .build();

        manager1 = userRepository.findByEmail("manager.maichau@homestay.vn").orElseThrow();
        manager2 = userRepository.findByEmail("manager.mocchau@homestay.vn").orElseThrow();

        tokenMgr1 = jwtService.generateAccessToken(manager1);
        tokenMgr2 = jwtService.generateAccessToken(manager2);

        homestay1Id = manager1.getHomestayId();
        homestay2Id = manager2.getHomestayId();

        room1 = roomRepository.findByHomestayIdAndStatus(homestay1Id, RoomStatus.ACTIVE).stream().findFirst().orElseThrow();
        room2 = roomRepository.findByHomestayIdAndStatus(homestay2Id, RoomStatus.ACTIVE).stream().findFirst().orElseThrow();

        // Cô lập phòng test trong transaction @Transactional (tự rollback sau mỗi test, không ảnh hưởng DB thật)
        // để tránh dữ liệu dev/demo đang có đơn CHECKED_IN trên room1/room2 gây 409 ROOM_STILL_OCCUPIED.
        jdbcTemplate.update("""
                UPDATE bookings b
                JOIN booking_rooms br ON br.booking_id = b.id
                SET b.status = 'CHECKED_OUT'
                WHERE b.status = 'CHECKED_IN'
                  AND br.room_id IN (?, ?)
                """, room1.getId(), room2.getId());
    }

    @AfterEach
    void tearDown() {
        managerBookingService.setClock(Clock.system(ZoneId.of("Asia/Ho_Chi_Minh")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Manager xem danh sách booking của cơ sở thành công")
    void getHomestayBookingsSuccess() throws Exception {
        createSampleBooking(homestay1Id, room1, "HS-TEST-001", "0988111222", "Khách Test 1",
                LocalDate.now().plusDays(10), LocalDate.now().plusDays(12), BookingStatus.PENDING_DEPOSIT);

        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", notNullValue()))
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.data[0].id", notNullValue()))
                .andExpect(jsonPath("$.data[0].code", notNullValue()))
                .andExpect(jsonPath("$.data[0].status", notNullValue()))
                .andExpect(jsonPath("$.data[0].roomTotalPrice", notNullValue()))
                .andExpect(jsonPath("$.data[0].rooms", notNullValue()))
                .andExpect(jsonPath("$.meta.page", is(0)))
                .andExpect(jsonPath("$.meta.size", notNullValue()))
                .andExpect(jsonPath("$.meta.totalElements", greaterThanOrEqualTo(1)));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Lọc booking theo status")
    void getHomestayBookingsFilterByStatus() throws Exception {
        createSampleBooking(homestay1Id, room1, "HS-PENDING-" + UUID.randomUUID().toString().substring(0, 4),
                "0988111333", "Khách Chờ Cọc",
                LocalDate.now().plusDays(15), LocalDate.now().plusDays(17), BookingStatus.PENDING_DEPOSIT);

        createSampleBooking(homestay1Id, room1, "HS-CONFIRM-" + UUID.randomUUID().toString().substring(0, 4),
                "0988111444", "Khách Đã Xác Nhận",
                LocalDate.now().plusDays(20), LocalDate.now().plusDays(22), BookingStatus.CONFIRMED);

        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("status", "CONFIRMED")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", notNullValue()))
                .andExpect(jsonPath("$.data[*].status", everyItem(is("CONFIRMED"))));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Lọc booking theo khoảng ngày nhận phòng (fromDate, toDate)")
    void getHomestayBookingsFilterByDateRange() throws Exception {
        LocalDate targetCheckIn = LocalDate.now().plusDays(30);
        createSampleBooking(homestay1Id, room1, "HS-DATE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988111555", "Khách Đúng Ngày",
                targetCheckIn, targetCheckIn.plusDays(2), BookingStatus.CONFIRMED);

        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("fromDate", targetCheckIn.toString())
                        .param("toDate", targetCheckIn.toString())
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$.data[0].checkInDate", is(targetCheckIn.toString())));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Lọc booking theo từ khóa (keyword: mã đơn, SĐT, tên khách)")
    void getHomestayBookingsFilterByKeyword() throws Exception {
        String uniqueCode = "HS-KEYWORD-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        String uniquePhone = "0977888999";
        String uniqueName = "Ong Hoang Du Lich";

        createSampleBooking(homestay1Id, room1, uniqueCode, uniquePhone, uniqueName,
                LocalDate.now().plusDays(40), LocalDate.now().plusDays(42), BookingStatus.CONFIRMED);

        // 1. Tìm theo mã booking
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("keyword", uniqueCode)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].code", is(uniqueCode)));

        // 2. Tìm theo số điện thoại
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("keyword", uniquePhone)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].contactPhone", is(uniquePhone)));

        // 3. Tìm theo tên khách
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("keyword", "Hoang Du Lich")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(1)))
                .andExpect(jsonPath("$.data[0].contactName", is(uniqueName)));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Cách ly dữ liệu giữa các homestay (Data Isolation)")
    void getHomestayBookingsDataIsolation() throws Exception {
        String codeH1 = "HS1-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase();
        String codeH2 = "HS2-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase();

        createSampleBooking(homestay1Id, room1, codeH1, "0911000111", "Khách Cơ Sở 1",
                LocalDate.now().plusDays(50), LocalDate.now().plusDays(52), BookingStatus.PENDING_DEPOSIT);

        createSampleBooking(homestay2Id, room2, codeH2, "0922000222", "Khách Cơ Sở 2",
                LocalDate.now().plusDays(50), LocalDate.now().plusDays(52), BookingStatus.PENDING_DEPOSIT);

        // Manager 1 chỉ thấy booking của cơ sở 1, không thấy codeH2
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].code", hasItem(codeH1)))
                .andExpect(jsonPath("$.data[*].code", not(hasItem(codeH2))));

        // Manager 2 chỉ thấy booking của cơ sở 2, không thấy codeH1
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr2)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[*].code", hasItem(codeH2)))
                .andExpect(jsonPath("$.data[*].code", not(hasItem(codeH1))));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Từ chối khi Manager chưa được phân công cơ sở (HOMESTAY_NOT_ASSIGNED)")
    void getHomestayBookingsRejectsUnassignedManager() throws Exception {
        User unassignedMgr = userRepository.saveAndFlush(User.builder()
                .email("unassigned-" + UUID.randomUUID() + "@homestay.vn")
                .passwordHash("hashed")
                .fullName("Quản lý chưa gán cơ sở")
                .phone("0988000111")
                .role(Role.MANAGER)
                .status(UserStatus.ACTIVE)
                .homestayId(null)
                .build());
        String unassignedToken = jwtService.generateAccessToken(unassignedMgr);

        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + unassignedToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_ASSIGNED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Từ chối khi khoảng ngày không hợp lệ fromDate > toDate (INVALID_DATE_RANGE)")
    void getHomestayBookingsRejectsInvalidDateRange() throws Exception {
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("fromDate", "2026-11-15")
                        .param("toDate", "2026-11-10")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-01: Phân quyền - Người chưa đăng nhập hoặc Customer không được truy cập")
    void getHomestayBookingsRejectsUnauthorized() throws Exception {
        // Chưa đăng nhập
        mockMvc.perform(get("/api/v1/manager/bookings")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());

        // Tài khoản Customer
        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust-rbac-" + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách hàng")
                .phone("0988000222")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        String customerToken = jwtService.generateAccessToken(customer);

        mockMvc.perform(get("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }

    private Booking createSampleBooking(Long homestayId, Room room, String code,
                                        String phone, String name,
                                        LocalDate checkIn, LocalDate checkOut,
                                        BookingStatus status) {
        Booking booking = new Booking();
        booking.setCode(code);
        booking.setHomestayId(homestayId);
        booking.setCustomerId(null); // Đặt hộ hoặc khách vãng lai
        booking.setContactName(name);
        booking.setContactPhone(phone);
        booking.setContactEmail("test@example.com");
        booking.setCheckInDate(checkIn);
        booking.setCheckOutDate(checkOut);
        booking.setGuestCount((short) 2);
        booking.setStatus(status);
        booking.setRoomTotalPrice(1_000_000L);
        booking.setDepositAmount(300_000L);
        booking.setHoldExpiresAt(LocalDateTime.ofInstant(Instant.now().plusSeconds(86400), ZoneOffset.UTC));
        booking.setPolicySnapshot("{}");
        booking.setCreatedBy(manager1.getId());
        if (status == BookingStatus.CONFIRMED || status == BookingStatus.CHECKED_IN || status == BookingStatus.CHECKED_OUT) {
            booking.setApprovedBy(manager1.getId());
            booking.setApprovedAt(Instant.now());
        }
        Booking saved = bookingRepository.saveAndFlush(booking);

        BookingRoom br = new BookingRoom(saved.getId(), homestayId, room.getId());
        bookingRoomRepository.saveAndFlush(br);

        for (LocalDate d = checkIn; d.isBefore(checkOut); d = d.plusDays(1)) {
            BookingRoomNight brn = new BookingRoomNight(room.getId(), d, saved.getId(), homestayId, 500_000L, "BASE");
            bookingRoomNightRepository.saveAndFlush(brn);
        }

        return saved;
    }

    private Payment createPendingDeposit(Booking booking, long amount) {
        Payment payment = new Payment();
        payment.setBookingId(booking.getId());
        payment.setHomestayId(booking.getHomestayId());
        payment.setType(Payment.PaymentType.DEPOSIT);
        payment.setAmount(amount);
        payment.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        payment.setStatus(Payment.PaymentStatus.PENDING);
        payment.setReferenceCode(booking.getCode() + " DAT COC");
        payment.setProofUrl(null);
        payment.setCreatedBy(manager1.getId());
        return paymentRepository.saveAndFlush(payment);
    }

    // ── API-MGR-BOOK-02: Đặt phòng hộ khách ─────────────────────────────────

    @Test
    @DisplayName("API-MGR-BOOK-02: Manager đặt phòng hộ khách thành công (201 Created)")
    void createBookingSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(20);
        LocalDate checkOut = LocalDate.now().plusDays(22);
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Trần Văn Khách")
                .contactPhone("0987654321")
                .contactEmail("khach@example.com")
                .roomIds(List.of(room1.getId()))
                .checkInDate(checkIn)
                .checkOutDate(checkOut)
                .guestCount(2)
                .note("Khách gọi điện thoại đặt trực tiếp")
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.code", startsWith("HS-")))
                .andExpect(jsonPath("$.data.source", is("MANAGER")))
                .andExpect(jsonPath("$.data.status", is("PENDING_DEPOSIT")))
                .andExpect(jsonPath("$.data.roomTotalPrice", greaterThan(0)))
                .andExpect(jsonPath("$.data.depositAmount", greaterThan(0)))
                .andExpect(jsonPath("$.data.holdExpiresAt", notNullValue()));

        // Kiểm tra CSDL
        Booking saved = bookingRepository.findAll().stream()
                .filter(b -> "Trần Văn Khách".equals(b.getContactName()))
                .findFirst()
                .orElseThrow();
        assertEquals(manager1.getId(), saved.getCreatedBy());
        assertNull(saved.getCustomerId()); // Khách chưa có tài khoản
        assertEquals(homestay1Id, saved.getHomestayId());
        assertEquals(2, (int) saved.getGuestCount());

        List<BookingRoom> bRooms = bookingRoomRepository.findByBookingId(saved.getId());
        assertEquals(1, bRooms.size());
        assertEquals(room1.getId(), bRooms.get(0).getRoomId());

        List<BookingRoomNight> bNights = bookingRoomNightRepository.findByBookingId(saved.getId());
        assertEquals(2, bNights.size());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Đặt phòng hộ khách kèm dịch vụ thành công, lưu bản ghi booking_services")
    void createBookingWithServicesSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(25);
        LocalDate checkOut = LocalDate.now().plusDays(28);
        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        CustomerBookingServiceSelectionRequest svcReq = new CustomerBookingServiceSelectionRequest(
                room1.getId(),
                testSvc.getId(),
                2,
                checkIn.plusDays(1),
                "Ăn tối phục vụ tại phòng"
        );

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Lê Văn Kèm Dịch Vụ")
                .contactPhone("0981122334")
                .contactEmail("kemdv@example.com")
                .roomIds(List.of(room1.getId()))
                .checkInDate(checkIn)
                .checkOutDate(checkOut)
                .guestCount(2)
                .note("Đặt kèm dịch vụ")
                .services(List.of(svcReq))
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.code", startsWith("HS-")));

        Booking saved = bookingRepository.findAll().stream()
                .filter(b -> "Lê Văn Kèm Dịch Vụ".equals(b.getContactName()))
                .findFirst()
                .orElseThrow();

        List<BookingService> bServices = bookingServiceRepository.findByBookingIdOrderByIdAsc(saved.getId());
        assertEquals(1, bServices.size());
        BookingService bs = bServices.get(0);
        assertEquals(room1.getId(), bs.getRoomId());
        assertEquals(testSvc.getId(), bs.getServiceId());
        assertEquals(2, bs.getQuantity());
        assertEquals(testSvc.getUnitPrice(), bs.getUnitPrice());
        assertEquals(BookingServiceStatus.REGISTERED, bs.getStatus());
        assertEquals(checkIn.plusDays(1), bs.getServiceDate());
        assertEquals("Ăn tối phục vụ tại phòng", bs.getNote());
        assertEquals(manager1.getId(), bs.getRequestedBy());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Dịch vụ đăng ký phòng không thuộc booking thì trả về 400 ROOM_NOT_IN_BOOKING")
    void createBookingWithServiceInvalidRoom() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(30);
        LocalDate checkOut = LocalDate.now().plusDays(32);
        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        CustomerBookingServiceSelectionRequest svcReq = new CustomerBookingServiceSelectionRequest(
                room2.getId(), // room2 thuộc homestay2, không có trong booking
                testSvc.getId(),
                1,
                checkIn,
                null
        );

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Phạm Văn Lỗi Phòng DV")
                .contactPhone("0981122335")
                .roomIds(List.of(room1.getId()))
                .checkInDate(checkIn)
                .checkOutDate(checkOut)
                .guestCount(1)
                .services(List.of(svcReq))
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("ROOM_NOT_IN_BOOKING")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Dịch vụ đăng ký ngày nằm ngoài khoảng lưu trú thì trả về 400 SERVICE_DATE_OUTSIDE_BOOKING")
    void createBookingWithServiceDateOutsideBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(35);
        LocalDate checkOut = LocalDate.now().plusDays(37);
        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        CustomerBookingServiceSelectionRequest svcReq = new CustomerBookingServiceSelectionRequest(
                room1.getId(),
                testSvc.getId(),
                1,
                checkOut.plusDays(1), // Ngoài khoảng checkIn - checkOut
                null
        );

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Vũ Văn Lỗi Ngày DV")
                .contactPhone("0981122336")
                .roomIds(List.of(room1.getId()))
                .checkInDate(checkIn)
                .checkOutDate(checkOut)
                .guestCount(1)
                .services(List.of(svcReq))
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("SERVICE_DATE_OUTSIDE_BOOKING")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Khách đã có tài khoản theo SĐT thì tự động liên kết customerId")
    void createBookingWithRegisteredCustomerPhone() throws Exception {
        String phone = "0989998877";
        User existingCust = userRepository.saveAndFlush(User.builder()
                .email("existing-cust-" + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Lê Khách Cũ")
                .phone(phone)
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Lê Khách Cũ")
                .contactPhone(phone)
                .contactEmail("existing@example.com")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(25))
                .checkOutDate(LocalDate.now().plusDays(27))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)));

        Booking saved = bookingRepository.findAll().stream()
                .filter(b -> phone.equals(b.getContactPhone()))
                .findFirst()
                .orElseThrow();
        assertEquals(existingCust.getId(), saved.getCustomerId());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02 Tra cứu tài khoản khách hàng theo SĐT hoặc Email thành công")
    void lookupCustomerByPhoneAndEmail() throws Exception {
        String phone = "0981239999";
        String email = "cust-lookup-" + UUID.randomUUID() + "@example.com";
        User customer = userRepository.saveAndFlush(User.builder()
                .email(email)
                .passwordHash("hashed")
                .fullName("Nguyễn Khách Lookup")
                .phone(phone)
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());

        // Tra cứu theo SĐT
        mockMvc.perform(get("/api/v1/manager/bookings/customer-lookup?phone=" + phone)
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(customer.getId().intValue())))
                .andExpect(jsonPath("$.data.fullName", is("Nguyễn Khách Lookup")));

        // Tra cứu theo Email
        mockMvc.perform(get("/api/v1/manager/bookings/customer-lookup?email=" + email)
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(customer.getId().intValue())));

        // Không tìm thấy
        mockMvc.perform(get("/api/v1/manager/bookings/customer-lookup?phone=0900000000")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data").doesNotExist());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Đặt phòng khớp theo Email khi khách đổi SĐT khác")
    void createBookingMatchesCustomerByEmail() throws Exception {
        String regPhone = "0989111222";
        String newPhone = "0989333444";
        String email = "cust-email-match-" + UUID.randomUUID() + "@example.com";
        User customer = userRepository.saveAndFlush(User.builder()
                .email(email)
                .passwordHash("hashed")
                .fullName("Trần Khách Đổi Số")
                .phone(regPhone)
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Trần Khách Đổi Số")
                .contactPhone(newPhone)
                .contactEmail(email)
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(40))
                .checkOutDate(LocalDate.now().plusDays(42))
                .guestCount(1)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)));

        Booking saved = bookingRepository.findAll().stream()
                .filter(b -> newPhone.equals(b.getContactPhone()))
                .findFirst()
                .orElseThrow();
        assertEquals(customer.getId(), saved.getCustomerId());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Không tự động liên kết customerId nếu SĐT thuộc về tài khoản MANAGER hoặc ADMIN")
    void createBookingDoesNotLinkManagerOrAdminAccount() throws Exception {
        String adminPhone = "0988999111";
        userRepository.saveAndFlush(User.builder()
                .email("admin-acc-" + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Quản Trị Viên")
                .phone(adminPhone)
                .role(Role.ADMIN)
                .status(UserStatus.ACTIVE)
                .build());

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Trùng SĐT Admin")
                .contactPhone(adminPhone)
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(45))
                .checkOutDate(LocalDate.now().plusDays(47))
                .guestCount(1)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)));

        Booking saved = bookingRepository.findAll().stream()
                .filter(b -> adminPhone.equals(b.getContactPhone()))
                .findFirst()
                .orElseThrow();
        assertNull(saved.getCustomerId()); // Không bị gán nhầm tài khoản ADMIN!
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Manager chưa được gán cơ sở bị từ chối 400 HOMESTAY_NOT_ASSIGNED")
    void createBookingRejectsUnassignedManager() throws Exception {
        User unassigned = userRepository.saveAndFlush(User.builder()
                .email("mgr-unassigned-book-" + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Quản lý chưa gán")
                .phone("0988000444")
                .role(Role.MANAGER)
                .status(UserStatus.ACTIVE)
                .homestayId(null)
                .build());
        String token = jwtService.generateAccessToken(unassigned);

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_ASSIGNED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Manager không được đặt phòng thuộc cơ sở khác 400 ROOM_NOT_AVAILABLE")
    void createBookingRejectsRoomFromAnotherHomestay() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(room2.getId())) // room2 thuộc homestay 2
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_NOT_AVAILABLE")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Không được đặt phòng đang LOCKED 409 ROOM_LOCKED")
    void createBookingRejectsLockedRoom() throws Exception {
        Room lockedRoom = new Room();
        lockedRoom.setHomestayId(homestay1Id);
        lockedRoom.setRoomTypeId(room1.getRoomTypeId());
        lockedRoom.setName("Phòng Khóa 999");
        lockedRoom.setMaxGuests((byte) 2);
        lockedRoom.setStatus(RoomStatus.LOCKED);
        lockedRoom = roomRepository.saveAndFlush(lockedRoom);

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(lockedRoom.getId()))
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_LOCKED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Số khách vượt quá sức chứa trả về 400 ROOM_CAPACITY_EXCEEDED")
    void createBookingRejectsCapacityExceeded() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount((int) room1.getMaxGuests() + 1)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_CAPACITY_EXCEEDED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Ngày nhận phòng ở quá khứ trả về 400 INVALID_DATE_RANGE")
    void createBookingRejectsDateInPast() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().minusDays(1))
                .checkOutDate(LocalDate.now().plusDays(2))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Phòng bị trùng lịch giữ chỗ trả về 409 ROOM_NOT_AVAILABLE")
    void createBookingRejectsConflictingDates() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(30);
        LocalDate checkOut = LocalDate.now().plusDays(33);

        createSampleBooking(homestay1Id, room1, "HS-CONF-001", "0988111999", "Khách 1",
                checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Trùng Lịch")
                .contactPhone("0987333444")
                .roomIds(List.of(room1.getId()))
                .checkInDate(checkIn.plusDays(1)) // Gối lên ngày của booking trên
                .checkOutDate(checkOut.plusDays(1))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_NOT_AVAILABLE")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Chưa đăng nhập trả về 401 hoặc Customer trả về 403")
    void createBookingRejectsUnauthorized() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Thử")
                .contactPhone("0987111222")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount(2)
                .build();

        // Chưa đăng nhập
        mockMvc.perform(post("/api/v1/manager/bookings")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isUnauthorized());

        // Customer
        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust-book-mgr-" + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách hàng")
                .phone("0988000555")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        String customerToken = jwtService.generateAccessToken(customer);

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Email sai định dạng biểu thức chính quy trả về 400 VALIDATION_ERROR")
    void createBookingRejectsInvalidEmail() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Email Sai")
                .contactPhone("0987111222")
                .contactEmail("khach-invalid-email")
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(10))
                .checkOutDate(LocalDate.now().plusDays(12))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-02: Email là null (không bắt buộc) vẫn tạo đơn thành công (201 Created)")
    void createBookingWithNullEmailSuccess() throws Exception {
        ManagerCreateBookingRequest req = ManagerCreateBookingRequest.builder()
                .contactName("Khách Không Có Email")
                .contactPhone("0987999888")
                .contactEmail(null)
                .roomIds(List.of(room1.getId()))
                .checkInDate(LocalDate.now().plusDays(40))
                .checkOutDate(LocalDate.now().plusDays(42))
                .guestCount(2)
                .build();

        mockMvc.perform(post("/api/v1/manager/bookings")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.code", startsWith("HS-")));
    }

    // ── API-MGR-BOOK-03: Chi tiết booking ────────────────────────────────────

    @Test
    @DisplayName("API-MGR-BOOK-03: Manager xem chi tiết booking thành công (200 OK)")
    void getBookingDetailSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(50);
        LocalDate checkOut = LocalDate.now().plusDays(52);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DET-" + UUID.randomUUID().toString().substring(0, 4),
                "0988555666", "Khách Chi Tiết", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.code", is(booking.getCode())))
                .andExpect(jsonPath("$.data.homestayId", is(homestay1Id.intValue())))
                .andExpect(jsonPath("$.data.homestayName", notNullValue()))
                .andExpect(jsonPath("$.data.contactName", is("Khách Chi Tiết")))
                .andExpect(jsonPath("$.data.contactPhone", is("0988555666")))
                .andExpect(jsonPath("$.data.contactEmail", is("test@example.com")))
                .andExpect(jsonPath("$.data.source", is("MANAGER")))
                .andExpect(jsonPath("$.data.status", is("PENDING_DEPOSIT")))
                .andExpect(jsonPath("$.data.roomTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.depositAmount", is(300_000)))
                .andExpect(jsonPath("$.data.paidAmount", is(0)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(1_000_000)))
                .andExpect(jsonPath("$.data.holdExpiresAt", notNullValue()))
                .andExpect(jsonPath("$.data.paymentInstruction", notNullValue()))
                .andExpect(jsonPath("$.data.rooms", hasSize(1)))
                .andExpect(jsonPath("$.data.rooms[0].roomId", is(room1.getId().intValue())))
                .andExpect(jsonPath("$.data.rooms[0].name", is(room1.getName())))
                .andExpect(jsonPath("$.data.rooms[0].roomName", is(room1.getName())))
                .andExpect(jsonPath("$.data.rooms[0].nights", hasSize(2)))
                .andExpect(jsonPath("$.data.rooms[0].nights[0].nightlyPrice", is(500_000)))
                .andExpect(jsonPath("$.data.rooms[0].nights[0].appliedRuleName", is("BASE")))
                .andExpect(jsonPath("$.data.services", notNullValue()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Chi tiết booking lấy kèm danh sách dịch vụ đã đăng ký")
    void getBookingDetailWithServicesSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(50);
        LocalDate checkOut = LocalDate.now().plusDays(52);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-" + UUID.randomUUID().toString().substring(0, 4),
                "0988555666", "Khách Dịch Vụ", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        // Tạo 1 dịch vụ thuộc homestay 1 nếu chưa có
        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseGet(() -> {
            vn.edu.hust.homestay.service.entity.Service s = new vn.edu.hust.homestay.service.entity.Service();
            s.setHomestayId(homestay1Id);
            s.setCategoryId(1L);
            s.setName("Bữa sáng tự chọn " + UUID.randomUUID().toString().substring(0, 5));
            s.setUnit("suất");
            s.setUnitPrice(70_000L);
            s.setStatus(vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE);
            return serviceRepository.saveAndFlush(s);
        });

        // Tạo 1 BookingService cho booking này
        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(2);
        bs.setUnitPrice(testSvc.getUnitPrice());
        bs.setTotalPrice(testSvc.getUnitPrice() * 2);
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setNote("Không hành lá");
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.services", hasSize(1)))
                .andExpect(jsonPath("$.data.services[0].id", is(bs.getId().intValue())))
                .andExpect(jsonPath("$.data.services[0].roomId", is(room1.getId().intValue())))
                .andExpect(jsonPath("$.data.services[0].roomName", is(room1.getName())))
                .andExpect(jsonPath("$.data.services[0].serviceId", is(testSvc.getId().intValue())))
                .andExpect(jsonPath("$.data.services[0].serviceName", is(testSvc.getName())))
                .andExpect(jsonPath("$.data.services[0].unit", is(testSvc.getUnit())))
                .andExpect(jsonPath("$.data.services[0].quantity", is(2)))
                .andExpect(jsonPath("$.data.services[0].unitPrice", is(testSvc.getUnitPrice().intValue())))
                .andExpect(jsonPath("$.data.services[0].totalPrice", is((int) (testSvc.getUnitPrice() * 2))))
                .andExpect(jsonPath("$.data.services[0].status", is("REGISTERED")))
                .andExpect(jsonPath("$.data.services[0].note", is("Không hành lá")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Booking không tồn tại trả về 404 BOOKING_NOT_FOUND")
    void getBookingDetailRejectsNotFound() throws Exception {
        mockMvc.perform(get("/api/v1/manager/bookings/99999999")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Manager xem booking thuộc cơ sở khác trả về 403 HOMESTAY_SCOPE_VIOLATION")
    void getBookingDetailRejectsScopeViolation() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(55);
        LocalDate checkOut = LocalDate.now().plusDays(57);
        // Tạo booking thuộc cơ sở 2 (Mộc Châu)
        Booking bookingHomestay2 = createSampleBooking(homestay2Id, room2, "HS-MOC-" + UUID.randomUUID().toString().substring(0, 4),
                "0988777888", "Khách Mộc Châu", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        // Manager 1 (quản lý cơ sở 1 Mai Châu) cố tình truy cập booking cơ sở 2
        mockMvc.perform(get("/api/v1/manager/bookings/" + bookingHomestay2.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Manager chưa phân công cơ sở trả về 400 HOMESTAY_NOT_ASSIGNED")
    void getBookingDetailRejectsUnassignedManager() throws Exception {
        User unassigned = userRepository.saveAndFlush(User.builder()
                .email("unassigned.mgr.detail." + UUID.randomUUID() + "@homestay.vn")
                .passwordHash("hashed")
                .fullName("Quản lý chưa gán")
                .phone("0988000777")
                .role(Role.MANAGER)
                .status(UserStatus.ACTIVE)
                .build());
        String unassignedToken = jwtService.generateAccessToken(unassigned);

        mockMvc.perform(get("/api/v1/manager/bookings/1")
                        .header("Authorization", "Bearer " + unassignedToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_ASSIGNED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Chưa đăng nhập hoặc Customer truy cập trả về 401/403")
    void getBookingDetailRejectsUnauthorized() throws Exception {
        // 1. Chưa đăng nhập -> 401
        mockMvc.perform(get("/api/v1/manager/bookings/1")
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isUnauthorized());

        // 2. Customer -> 403
        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust.access.mgr.detail." + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách hàng thường")
                .phone("0988000888")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        String custToken = jwtService.generateAccessToken(customer);

        mockMvc.perform(get("/api/v1/manager/bookings/1")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API-MGR-BOOK-03: Đơn đã CONFIRMED không còn thông tin hướng dẫn nộp cọc")
    void getBookingDetailConfirmedHasNoPaymentInstruction() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(60);
        LocalDate checkOut = LocalDate.now().plusDays(62);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-CONF-" + UUID.randomUUID().toString().substring(0, 4),
                "0988999111", "Khách Đã Xác Nhận", checkIn, checkOut, BookingStatus.CONFIRMED);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.paymentInstruction").doesNotExist());
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 duyệt đủ cọc: payment và booking được xác nhận đồng thời trong database")
    void approveDepositConfirmsPaymentAndBookingInDatabase() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(45);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-OK-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001777", "Khách nộp đủ cọc", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment payment = createPendingDeposit(booking, booking.getDepositAmount());
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", payment.getId(), "decision", "APPROVE"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingStatus", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.paymentStatus", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.approvedAt", notNullValue()));

        assertEquals("CONFIRMED", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject(
                "SELECT approved_by FROM bookings WHERE id = ?", Long.class, booking.getId()));
        assertNotNull(jdbcTemplate.queryForObject(
                "SELECT approved_at FROM bookings WHERE id = ?", java.sql.Timestamp.class, booking.getId()));
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, payment.getId()));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject(
                "SELECT confirmed_by FROM payments WHERE id = ?", Long.class, payment.getId()));
        assertNotNull(jdbcTemplate.queryForObject(
                "SELECT confirmed_at FROM payments WHERE id = ?", java.sql.Timestamp.class, payment.getId()));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 duyệt cọc một phần: payment CONFIRMED nhưng booking còn PENDING_DEPOSIT")
    void approvePartialDepositKeepsBookingPendingDeposit() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(48);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-PART-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001778", "Khách cọc một phần", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment payment = createPendingDeposit(booking, booking.getDepositAmount() / 2);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", payment.getId(), "decision", "APPROVE"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingStatus", is("PENDING_DEPOSIT")))
                .andExpect(jsonPath("$.data.paymentStatus", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.approvedAt").doesNotExist());

        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, payment.getId()));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 từ chối chứng từ khi còn hạn: lưu lý do và trả booking về PENDING_DEPOSIT")
    void rejectDepositStoresReasonAndReturnsBookingToPendingDeposit() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(52);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-REJ-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001779", "Khách gửi sai chứng từ", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment payment = createPendingDeposit(booking, 100_000L);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", payment.getId(), "decision", "REJECT", "reason", "Giao dịch không khớp nội dung chuyển khoản"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingStatus", is("PENDING_DEPOSIT")))
                .andExpect(jsonPath("$.data.paymentStatus", is("REJECTED")))
                .andExpect(jsonPath("$.data.rejectionReason", is("Giao dịch không khớp nội dung chuyển khoản")));

        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals("REJECTED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, payment.getId()));
        assertEquals("Giao dịch không khớp nội dung chuyển khoản", jdbcTemplate.queryForObject(
                "SELECT rejection_reason FROM payments WHERE id = ?", String.class, payment.getId()));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 từ chối sau hạn giữ phòng: chuyển EXPIRED và giải phóng booking_room_nights")
    void rejectDepositAfterHoldExpiryReleasesRoomNights() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(55);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-EXP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001780", "Khách gửi chứng từ quá hạn", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        booking.setHoldExpiresAt(LocalDateTime.ofInstant(Instant.now().minusSeconds(60), ZoneOffset.UTC));
        bookingRepository.saveAndFlush(booking);
        Payment payment = createPendingDeposit(booking, 100_000L);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", payment.getId(), "decision", "REJECT", "reason", "Chứng từ không hợp lệ"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingStatus", is("EXPIRED")))
                .andExpect(jsonPath("$.data.paymentStatus", is("REJECTED")));

        assertEquals("EXPIRED", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
        assertEquals("REJECTED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, payment.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 từ chối thiếu lý do: không cập nhật payment hoặc booking")
    void rejectDepositWithoutReasonDoesNotChangeDatabase() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(58);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-NOR-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001781", "Khách chứng từ thiếu lý do", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment payment = createPendingDeposit(booking, 100_000L);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", payment.getId(), "decision", "REJECT", "reason", "   "));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("VALIDATION_ERROR")));

        assertEquals("PENDING_APPROVAL", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals("PENDING", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, payment.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-05 chặn duyệt chứng từ thủ công trên giao dịch VNPay (400 PAYMENT_METHOD_NOT_REVIEWABLE) và tự đóng VNPay PENDING khi duyệt cọc chuyển khoản")
    void reviewDepositBlocksVnPayAndClosesLeftoverPendingVnPayWhenApprovingManual() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(60);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DEP-VNP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001782", "Khách bỏ dở VNPay chuyển sang CK", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment manualPayment = createPendingDeposit(booking, booking.getDepositAmount());

        // Tạo 1 phiên VNPay PENDING còn sót lại (mô phỏng dữ liệu cũ trên đơn đang chờ duyệt)
        Payment leftoverVnPay = new Payment();
        leftoverVnPay.setBookingId(booking.getId());
        leftoverVnPay.setHomestayId(booking.getHomestayId());
        leftoverVnPay.setType(Payment.PaymentType.DEPOSIT);
        leftoverVnPay.setAmount(booking.getDepositAmount());
        leftoverVnPay.setMethod(Payment.PaymentMethod.VNPAY);
        leftoverVnPay.setStatus(Payment.PaymentStatus.PENDING);
        leftoverVnPay.setProviderOrderId("DEP_" + booking.getId() + "_20261129152548_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        leftoverVnPay.setCreatedBy(booking.getCreatedBy());
        leftoverVnPay = paymentRepository.saveAndFlush(leftoverVnPay);

        // 1. Cố duyệt thủ công trên khoản VNPay -> 400 PAYMENT_METHOD_NOT_REVIEWABLE
        String vnPayApproveBody = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", leftoverVnPay.getId(), "decision", "APPROVE"));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(vnPayApproveBody))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("PAYMENT_METHOD_NOT_REVIEWABLE")));

        assertEquals("PENDING_APPROVAL", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));

        // 2. Duyệt khoản chuyển khoản thủ công -> booking CONFIRMED và tự đóng phiên VNPay PENDING còn sót lại
        String manualApproveBody = objectMapper.writeValueAsString(java.util.Map.of(
                "paymentId", manualPayment.getId(), "decision", "APPROVE"));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/deposit-review")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(manualApproveBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingStatus", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.paymentStatus", is("CONFIRMED")));

        assertEquals("REJECTED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, leftoverVnPay.getId()));
    }

    @Test
    @DisplayName("API-PAY-02 ghi nhận đủ tiền mặt: payment CONFIRMED và booking CONFIRMED trong database")
    void recordDirectCashDepositConfirmsBookingAndPersistsPayment() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(90);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-CASH-FULL-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001901", "Khách đặt cọc tiền mặt đủ", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "type", "DEPOSIT", "amount", booking.getDepositAmount(), "method", "CASH", "note", "Khách nộp trực tiếp"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/payments")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.type", is("DEPOSIT")))
                .andExpect(jsonPath("$.data.amount", is(booking.getDepositAmount().intValue())))
                .andExpect(jsonPath("$.data.method", is("CASH")))
                .andExpect(jsonPath("$.data.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.bookingStatus", is("CONFIRMED")));

        Long paymentId = jdbcTemplate.queryForObject(
                "SELECT id FROM payments WHERE booking_id = ? AND type = 'DEPOSIT' AND method = 'CASH'",
                Long.class, booking.getId());
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject("SELECT status FROM payments WHERE id = ?", String.class, paymentId));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject("SELECT created_by FROM payments WHERE id = ?", Long.class, paymentId));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject("SELECT confirmed_by FROM payments WHERE id = ?", Long.class, paymentId));
        assertNotNull(jdbcTemplate.queryForObject("SELECT confirmed_at FROM payments WHERE id = ?", LocalDateTime.class, paymentId));
        assertEquals("Khách nộp trực tiếp", jdbcTemplate.queryForObject("SELECT note FROM payments WHERE id = ?", String.class, paymentId));
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject("SELECT approved_by FROM bookings WHERE id = ?", Long.class, booking.getId()));
        assertNotNull(jdbcTemplate.queryForObject("SELECT approved_at FROM bookings WHERE id = ?", java.sql.Timestamp.class, booking.getId()));
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-PAY-02 ghi nhận cọc một phần: lưu tiền đã nhận nhưng booking vẫn chờ cọc")
    void recordPartialDirectCashDepositKeepsBookingPendingDeposit() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(92);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-CASH-PART-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001902", "Khách đặt cọc một phần", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        long partialAmount = booking.getDepositAmount() / 2;
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "type", "DEPOSIT", "amount", partialAmount, "method", "CASH"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/payments")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.bookingStatus", is("PENDING_DEPOSIT")));

        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(partialAmount, jdbcTemplate.queryForObject(
                "SELECT SUM(amount) FROM payments WHERE booking_id = ? AND type = 'DEPOSIT' AND status = 'CONFIRMED'",
                Long.class, booking.getId()));
        assertNull(jdbcTemplate.queryForObject("SELECT approved_at FROM bookings WHERE id = ?", java.sql.Timestamp.class, booking.getId()));
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-PAY-02 từ chối khoản thu lớn hơn số cọc còn thiếu và không ghi thay đổi vào database")
    void recordDirectDepositAboveRemainingAmountDoesNotChangeDatabase() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(94);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-CASH-OVER-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001903", "Khách nộp thừa", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "type", "DEPOSIT", "amount", booking.getDepositAmount() + 1, "method", "CASH"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/payments")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("DEPOSIT_AMOUNT_EXCEEDS_REMAINING")));

        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM payments WHERE booking_id = ?", Integer.class, booking.getId()));
        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
    }

    @Test
    @DisplayName("API-PAY-02 ghi nhận cọc qua chuyển khoản (BANK_TRANSFER) kèm mã giao dịch")
    void recordDirectBankTransferDepositConfirmsBookingAndPersistsPayment() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(91);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-BANK-FULL-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001904", "Khách chuyển khoản cọc", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "type", "DEPOSIT",
                "amount", booking.getDepositAmount(),
                "method", "BANK_TRANSFER",
                "referenceCode", "MB-TRF-99999",
                "note", "Khách gửi bill qua Zalo"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/payments")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.type", is("DEPOSIT")))
                .andExpect(jsonPath("$.data.amount", is(booking.getDepositAmount().intValue())))
                .andExpect(jsonPath("$.data.method", is("BANK_TRANSFER")))
                .andExpect(jsonPath("$.data.referenceCode", is("MB-TRF-99999")))
                .andExpect(jsonPath("$.data.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.bookingStatus", is("CONFIRMED")));

        Long paymentId = jdbcTemplate.queryForObject(
                "SELECT id FROM payments WHERE booking_id = ? AND type = 'DEPOSIT' AND method = 'BANK_TRANSFER'",
                Long.class, booking.getId());
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject("SELECT status FROM payments WHERE id = ?", String.class, paymentId));
        assertEquals("MB-TRF-99999", jdbcTemplate.queryForObject("SELECT reference_code FROM payments WHERE id = ?", String.class, paymentId));
        assertEquals("Khách gửi bill qua Zalo", jdbcTemplate.queryForObject("SELECT note FROM payments WHERE id = ?", String.class, paymentId));
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
    }

    @Test
    @DisplayName("API-PAY-02 từ chối ghi nhận cọc trực tiếp cho đơn do khách hàng tự đặt trực tuyến")
    void recordDirectDepositRejectsCustomerOnlineBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(93);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-ONLINE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988001905", "Khách tự đặt", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);

        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust.online.pay02." + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách tự đặt online")
                .phone("0988001905")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        booking.setCustomerId(customer.getId());
        booking.setCreatedBy(customer.getId());
        bookingRepository.saveAndFlush(booking);

        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "type", "DEPOSIT", "amount", booking.getDepositAmount(), "method", "CASH"));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/payments")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("BOOKING_NOT_MANAGER_CREATED")));

        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM payments WHERE booking_id = ?", Integer.class, booking.getId()));
        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
    }

    // ── API-MGR-BOOK-04: Điều chỉnh booking ─────────────────────────────────

    @Test
    @DisplayName("API-MGR-BOOK-04: Điều chỉnh booking PENDING_DEPOSIT thành công (200 OK)")
    void adjustBookingPendingDepositSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(70);
        LocalDate checkOut = LocalDate.now().plusDays(72);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-ADJ-" + UUID.randomUUID().toString().substring(0, 4),
                "0988111222", "Khách Điều Chỉnh", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        // Kéo dài thêm 1 đêm (70 đến 73 = 3 đêm = 1.500.000đ, cọc 30% = 450.000đ)
        LocalDate newCheckOut = LocalDate.now().plusDays(73);
        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .checkInDate(checkIn)
                .checkOutDate(newCheckOut)
                .guestCount(2)
                .reason("Khách yêu cầu thêm 1 đêm")
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("PENDING_DEPOSIT")))
                .andExpect(jsonPath("$.data.checkInDate", is(checkIn.toString())))
                .andExpect(jsonPath("$.data.checkOutDate", is(newCheckOut.toString())))
                .andExpect(jsonPath("$.data.roomTotalPrice", greaterThan(0)))
                .andExpect(jsonPath("$.data.depositAmount", greaterThan(0)))
                .andExpect(jsonPath("$.data.updatedAt", notNullValue()));

        // Kiểm tra database: 3 đêm đã được tạo mới
        assertEquals(3, bookingRoomNightRepository.findByBookingId(booking.getId()).size());
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Manager không được điều chỉnh booking do Customer tự đặt")
    void adjustBookingRejectsCustomerCreatedBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(70);
        LocalDate checkOut = LocalDate.now().plusDays(72);
        Booking booking = createSampleBooking(homestay1Id, room1,
                "HS-CUSTOMER-ADJ-" + UUID.randomUUID().toString().substring(0, 4),
                "0988000999", "Booking do khách tự đặt", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);
        User customer = userRepository.saveAndFlush(User.builder()
                .email("customer.booking.adjust." + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách tự đặt")
                .phone("0988000999")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        booking.setCustomerId(customer.getId());
        booking.setCreatedBy(customer.getId());
        bookingRepository.saveAndFlush(booking);

        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .checkOutDate(checkOut.plusDays(1))
                .reason("Thử chỉnh booking khách tự đặt")
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("BOOKING_NOT_MANAGER_CREATED")));

        Booking unchanged = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(checkIn, unchanged.getCheckInDate());
        assertEquals(checkOut, unchanged.getCheckOutDate());
        assertEquals(2, bookingRoomNightRepository.findByBookingId(booking.getId()).size());
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Điều chỉnh booking CONFIRMED giữ nguyên tiền cọc đã chuyển (200 OK)")
    void adjustBookingConfirmedSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(80);
        LocalDate checkOut = LocalDate.now().plusDays(82);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-ADJ-CONF-" + UUID.randomUUID().toString().substring(0, 4),
                "0988222333", "Khách Đã Cọc", checkIn, checkOut, BookingStatus.CONFIRMED);
        Long originalDeposit = booking.getDepositAmount();

        LocalDate newCheckOut = LocalDate.now().plusDays(83); // Thêm 1 đêm
        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .checkInDate(checkIn)
                .checkOutDate(newCheckOut)
                .guestCount(1)
                .reason("Khách kéo dài đêm, tiền cọc cũ giữ nguyên")
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CONFIRMED")))
                .andExpect(jsonPath("$.data.guestCount", is(1)))
                .andExpect(jsonPath("$.data.depositAmount", is(originalDeposit.intValue())));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Điều chỉnh booking PENDING_APPROVAL giữ nguyên tiền cọc đã chuyển (200 OK)")
    void adjustBookingPendingApprovalSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(95);
        LocalDate checkOut = LocalDate.now().plusDays(97);
        Booking bookingApproval = createSampleBooking(homestay1Id, room1, "HS-APPR-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666777", "Khách Chờ Duyệt", checkIn, checkOut, BookingStatus.PENDING_APPROVAL);
        Long originalDeposit = bookingApproval.getDepositAmount();

        LocalDate newCheckOut = LocalDate.now().plusDays(98); // Kéo dài thêm 1 đêm
        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .checkInDate(checkIn)
                .checkOutDate(newCheckOut)
                .guestCount(2)
                .reason("Khách yêu cầu thêm đêm khi đang chờ duyệt cọc")
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + bookingApproval.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("PENDING_APPROVAL")))
                .andExpect(jsonPath("$.data.roomTotalPrice", greaterThan(0)))
                .andExpect(jsonPath("$.data.depositAmount", is(originalDeposit.intValue())));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Booking không tồn tại trả về 404 BOOKING_NOT_FOUND")
    void adjustBookingRejectsNotFound() throws Exception {
        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .guestCount(2)
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/99999999")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Manager cơ sở khác cố tình điều chỉnh trả về 403 HOMESTAY_SCOPE_VIOLATION")
    void adjustBookingRejectsScopeViolation() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(85);
        LocalDate checkOut = LocalDate.now().plusDays(87);
        Booking bookingHomestay2 = createSampleBooking(homestay2Id, room2, "HS-MOC-ADJ-" + UUID.randomUUID().toString().substring(0, 4),
                "0988444555", "Khách Homestay 2", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .guestCount(2)
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + bookingHomestay2.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Trạng thái CANCELLED trả về 409 BOOKING_STATE_CONFLICT")
    void adjustBookingRejectsStateConflict() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(90);
        LocalDate checkOut = LocalDate.now().plusDays(92);
        Booking bookingCancelled = createSampleBooking(homestay1Id, room1, "HS-CANC-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666777", "Khách Đã Hủy", checkIn, checkOut, BookingStatus.CANCELLED);

        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .guestCount(1)
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + bookingCancelled.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Booking CONFIRMED quá hạn điều chỉnh (< 3 ngày) trả về 400 ADJUSTMENT_WINDOW_CLOSED")
    void adjustBookingRejectsWindowClosed() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(1); // Chỉ còn 1 ngày trước check-in
        LocalDate checkOut = LocalDate.now().plusDays(3);
        Booking bookingTooLate = createSampleBooking(homestay1Id, room1, "HS-LATE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988777999", "Khách Quá Hạn Điều Chỉnh", checkIn, checkOut, BookingStatus.CONFIRMED);

        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .guestCount(1)
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + bookingTooLate.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ADJUSTMENT_WINDOW_CLOSED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Đổi sang phòng đang bị khóa trả về 409 ROOM_LOCKED")
    void adjustBookingRejectsLockedRoom() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(100);
        LocalDate checkOut = LocalDate.now().plusDays(102);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-ADJ-LOCK-" + UUID.randomUUID().toString().substring(0, 4),
                "0988999888", "Khách Thử Đổi Phòng Khóa", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        Room lockedRoom = new Room();
        lockedRoom.setHomestayId(homestay1Id);
        lockedRoom.setRoomTypeId(room1.getRoomTypeId());
        lockedRoom.setName("Phòng Khóa Điều Chỉnh");
        lockedRoom.setMaxGuests((byte) 2);
        lockedRoom.setStatus(RoomStatus.LOCKED);
        lockedRoom = roomRepository.saveAndFlush(lockedRoom);

        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder()
                .roomIds(List.of(lockedRoom.getId()))
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_LOCKED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Ngày nhận phòng ở quá khứ hoặc checkout <= checkin trả về 400 INVALID_DATE_RANGE")
    void adjustBookingRejectsInvalidDates() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(105);
        LocalDate checkOut = LocalDate.now().plusDays(107);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-ADJ-DATE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988111333", "Khách Thử Ngày Sai", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        // Checkout <= Checkin
        ManagerAdjustBookingRequest requestInvalidRange = ManagerAdjustBookingRequest.builder()
                .checkInDate(checkIn)
                .checkOutDate(checkIn)
                .build();

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestInvalidRange)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-04: Chưa đăng nhập (401) hoặc Customer truy cập (403)")
    void adjustBookingRejectsUnauthorized() throws Exception {
        ManagerAdjustBookingRequest request = ManagerAdjustBookingRequest.builder().guestCount(2).build();

        // 1. Chưa đăng nhập
        mockMvc.perform(patch("/api/v1/manager/bookings/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isUnauthorized());

        // 2. Customer
        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust.mgr.adj." + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách hàng")
                .phone("0988000999")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        String customerToken = jwtService.generateAccessToken(customer);

        mockMvc.perform(patch("/api/v1/manager/bookings/1")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 hủy booking CONFIRMED: tính hoàn, tạo REFUND và giải phóng đêm phòng trong database")
    void cancelConfirmedBookingCalculatesRefundAndUpdatesDatabase() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(120 + (int) (System.nanoTime() % 150));
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-CANCEL-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001881", "Khách hủy booking", checkIn, checkIn.plusDays(2), BookingStatus.CONFIRMED);
        booking.setPolicySnapshot("{\"refundRules\":[{\"days_before_checkin\":0,\"refund_percent\":25}]}");
        bookingRepository.saveAndFlush(booking);

        Payment deposit = new Payment();
        deposit.setBookingId(booking.getId());
        deposit.setHomestayId(homestay1Id);
        deposit.setType(Payment.PaymentType.DEPOSIT);
        deposit.setAmount(booking.getDepositAmount());
        deposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        deposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        deposit.setCreatedBy(manager1.getId());
        deposit.setConfirmedBy(manager1.getId());
        deposit.setConfirmedAt(LocalDateTime.now(ZoneOffset.UTC));
        paymentRepository.saveAndFlush(deposit);

        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "reason", "Khách đề nghị hủy chuyến", "requestedByCustomer", true));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("CANCELLED")))
                .andExpect(jsonPath("$.data.refundAmount", is(75_000)))
                .andExpect(jsonPath("$.data.refundRequired", is(true)));

        assertEquals("CANCELLED", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(75_000L, jdbcTemplate.queryForObject("SELECT refund_amount FROM bookings WHERE id = ?", Long.class, booking.getId()));
        assertEquals(manager1.getId(), jdbcTemplate.queryForObject("SELECT cancelled_by FROM bookings WHERE id = ?", Long.class, booking.getId()));
        assertEquals("Khách yêu cầu: Khách đề nghị hủy chuyến", jdbcTemplate.queryForObject("SELECT cancel_reason FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
        assertEquals(1, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM payments WHERE booking_id = ? AND type = 'REFUND' AND status = 'PENDING' AND amount = 75000", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 Quản lý hủy hộ khách có hoàn tiền và nhập STK khách: lưu đúng thông tin ngân hàng")
    void cancelConfirmedBookingWithCustomerBankDetailsPersistsBankInfo() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(130 + (int) (System.nanoTime() % 150));
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-C-BANK-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001899", "Khách gọi nhờ hủy", checkIn, checkIn.plusDays(2), BookingStatus.CONFIRMED);
        booking.setPolicySnapshot("{\"refundRules\":[{\"days_before_checkin\":0,\"refund_percent\":50}]}");
        bookingRepository.saveAndFlush(booking);

        Payment deposit = new Payment();
        deposit.setBookingId(booking.getId());
        deposit.setHomestayId(homestay1Id);
        deposit.setType(Payment.PaymentType.DEPOSIT);
        deposit.setAmount(booking.getDepositAmount());
        deposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        deposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        deposit.setCreatedBy(manager1.getId());
        deposit.setConfirmedBy(manager1.getId());
        deposit.setConfirmedAt(LocalDateTime.now(ZoneOffset.UTC));
        paymentRepository.saveAndFlush(deposit);

        String body = objectMapper.writeValueAsString(java.util.Map.of(
                "reason", "Khách gọi nhờ hủy chuyển khoản hoàn",
                "requestedByCustomer", true,
                "bankName", "Vietcombank",
                "bankAccountNumber", "0123456789",
                "bankAccountHolder", "tran van b"
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("CANCELLED")))
                .andExpect(jsonPath("$.data.refundRequired", is(true)));

        Map<String, Object> refund = jdbcTemplate.queryForMap(
                "SELECT bank_name, bank_account_number, bank_account_holder FROM payments WHERE booking_id = ? AND type = 'REFUND'",
                booking.getId());
        assertEquals("Vietcombank", refund.get("bank_name"));
        assertEquals("0123456789", refund.get("bank_account_number"));
        assertEquals("TRAN VAN B", refund.get("bank_account_holder"));

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.payments[?(@.paymentType == 'REFUND')].bankName").value(hasItem("Vietcombank")))
                .andExpect(jsonPath("$.data.payments[?(@.paymentType == 'REFUND')].bankAccountNumber").value(hasItem("0123456789")))
                .andExpect(jsonPath("$.data.payments[?(@.paymentType == 'REFUND')].bankAccountHolder").value(hasItem("TRAN VAN B")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 Quản lý nhập STK hoặc tên chủ tài khoản không hợp lệ -> 400")
    void cancelWithInvalidBankDetailsReturnsBadRequest() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(140 + (int) (System.nanoTime() % 150));
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-C-INV-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001898", "Khách hủy", checkIn, checkIn.plusDays(2), BookingStatus.CONFIRMED);

        // STK chứa chữ cái -> 400
        String bodyInvalidAcc = objectMapper.writeValueAsString(java.util.Map.of(
                "reason", "Khách nhờ hủy",
                "requestedByCustomer", true,
                "bankName", "Vietcombank",
                "bankAccountNumber", "123abc456",
                "bankAccountHolder", "TRAN VAN B"
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyInvalidAcc))
                .andExpect(status().isBadRequest());

        // Tên chủ TK chứa số -> 400
        String bodyInvalidHolder = objectMapper.writeValueAsString(java.util.Map.of(
                "reason", "Khách nhờ hủy",
                "requestedByCustomer", true,
                "bankName", "Vietcombank",
                "bankAccountNumber", "0123456789",
                "bankAccountHolder", "TRAN VAN 999"
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyInvalidHolder))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 từ chối booking PENDING_APPROVAL và booking ngoài homestay; database không đổi")
    void cancelRejectsUnreviewedDepositAndOutOfScopeBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(190 + (int) (System.nanoTime() % 150));
        Booking unreviewed = createSampleBooking(homestay1Id, room1, "HS-C-PEND-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001882", "Khách đang chờ duyệt cọc", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Booking otherHomestay = createSampleBooking(homestay2Id, room2, "HS-C-SCOPE-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001883", "Khách cơ sở khác", checkIn.plusDays(3), checkIn.plusDays(5), BookingStatus.CONFIRMED);
        String body = objectMapper.writeValueAsString(java.util.Map.of("reason", "Sự cố", "requestedByCustomer", false));

        mockMvc.perform(post("/api/v1/manager/bookings/" + unreviewed.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
        mockMvc.perform(post("/api/v1/manager/bookings/" + otherHomestay.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));

        assertEquals("PENDING_APPROVAL", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, unreviewed.getId()));
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, unreviewed.getId()));
        assertEquals("CONFIRMED", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, otherHomestay.getId()));
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM payments WHERE booking_id IN (?, ?) AND type = 'REFUND'", Integer.class, unreviewed.getId(), otherHomestay.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 bắt buộc có lý do hủy và không đổi database nếu thiếu lý do")
    void cancelRequiresReasonAndLeavesDatabaseUntouched() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(80 + (int) (System.nanoTime() % 100));
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-C-REASON-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001884", "Booking thiếu lý do", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        String body = objectMapper.writeValueAsString(java.util.Map.of("requestedByCustomer", false));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());

        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject("SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertNull(jdbcTemplate.queryForObject("SELECT cancel_reason FROM bookings WHERE id = ?", String.class, booking.getId()));
        assertEquals(2, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, booking.getId()));
        assertEquals(0, jdbcTemplate.queryForObject("SELECT COUNT(*) FROM payments WHERE booking_id = ? AND type = 'REFUND'", Integer.class, booking.getId()));
    }

    @Test
    @DisplayName("API-MGR-BOOK-03 chỉ hiển thị các khoản cọc đã xác nhận trong tổng tiền đã thu")
    void managerBookingDetailUsesConfirmedPaymentsFromDatabase() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(95 + (int) (System.nanoTime() % 100));
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-PAID-" + UUID.randomUUID().toString().substring(0, 6),
                "0988001885", "Khách có cọc", checkIn, checkIn.plusDays(2), BookingStatus.CONFIRMED);
        Payment confirmedDeposit = new Payment();
        confirmedDeposit.setBookingId(booking.getId());
        confirmedDeposit.setHomestayId(homestay1Id);
        confirmedDeposit.setType(Payment.PaymentType.DEPOSIT);
        confirmedDeposit.setAmount(180_000L);
        confirmedDeposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        confirmedDeposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        confirmedDeposit.setCreatedBy(manager1.getId());
        confirmedDeposit.setConfirmedBy(manager1.getId());
        confirmedDeposit.setConfirmedAt(LocalDateTime.now(ZoneOffset.UTC));
        paymentRepository.saveAndFlush(confirmedDeposit);

        Payment pendingDeposit = createPendingDeposit(booking, 250_000L);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.paidAmount", is(180_000)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(820_000)));

        assertEquals(180_000L, jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(amount), 0) FROM payments WHERE booking_id = ? AND type = 'DEPOSIT' AND status = 'CONFIRMED'",
                Long.class, booking.getId()));
        assertEquals("PENDING", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, pendingDeposit.getId()));
    }

    @Test
    @DisplayName("API-MGR-SVC-05 đặt dịch vụ hộ khách thành công trả về 201 Created")
    void bookServiceForGuestSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(100 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(3);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-ADD-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666777", "Khách Đặt DV Hộ", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseGet(() -> {
            vn.edu.hust.homestay.service.entity.Service s = new vn.edu.hust.homestay.service.entity.Service();
            s.setHomestayId(homestay1Id);
            s.setCategoryId(1L);
            s.setName("Nước dừa tươi " + UUID.randomUUID().toString().substring(0, 5));
            s.setUnit("trái");
            s.setUnitPrice(35_000L);
            s.setStatus(vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE);
            return serviceRepository.saveAndFlush(s);
        });

        ManagerBookServiceRequest request = new ManagerBookServiceRequest(
                room1.getId(),
                testSvc.getId(),
                3,
                checkIn.plusDays(1),
                "Phục vụ lúc 8h sáng"
        );

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/services")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.id", notNullValue()))
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.roomId", is(room1.getId().intValue())))
                .andExpect(jsonPath("$.data.serviceId", is(testSvc.getId().intValue())))
                .andExpect(jsonPath("$.data.serviceName", is(testSvc.getName())))
                .andExpect(jsonPath("$.data.quantity", is(3)))
                .andExpect(jsonPath("$.data.unitPrice", is(testSvc.getUnitPrice().intValue())))
                .andExpect(jsonPath("$.data.totalPrice", is((int) (testSvc.getUnitPrice() * 3))))
                .andExpect(jsonPath("$.data.status", is("REGISTERED")))
                .andExpect(jsonPath("$.data.serviceDate", is(checkIn.plusDays(1).toString())))
                .andExpect(jsonPath("$.data.note", is("Phục vụ lúc 8h sáng")));

        assertEquals(1, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_services WHERE booking_id = ? AND service_id = ? AND quantity = 3",
                Integer.class, booking.getId(), testSvc.getId()));
    }

    @Test
    @DisplayName("API-MGR-SVC-05 thất bại khi phòng không thuộc booking (ROOM_NOT_IN_BOOKING)")
    void bookServiceForGuestRoomNotInBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(110 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-R-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666778", "Khách Phòng Sai", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        ManagerBookServiceRequest request = new ManagerBookServiceRequest(
                room2.getId(), // phòng thuộc homestay khác hoặc không có trong booking
                testSvc.getId(),
                1,
                checkIn,
                null
        );

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/services")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_NOT_IN_BOOKING")));
    }

    @Test
    @DisplayName("API-MGR-SVC-05 thất bại khi dịch vụ không tồn tại (SERVICE_NOT_FOUND)")
    void bookServiceForGuestServiceNotFound() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(115 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-NF-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666779", "Khách DV K Tồn Tại", checkIn, checkOut, BookingStatus.CONFIRMED);

        ManagerBookServiceRequest request = new ManagerBookServiceRequest(
                room1.getId(),
                999999L,
                1,
                checkIn,
                null
        );

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/services")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("SERVICE_NOT_FOUND")));
    }

    @Test
    @DisplayName("API-MGR-SVC-05 thất bại khi booking đã bị hủy (BOOKING_STATE_CONFLICT)")
    void bookServiceForGuestBookingCancelled() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(120 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-CAN-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666780", "Khách Booking Hủy", checkIn, checkOut, BookingStatus.CANCELLED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        ManagerBookServiceRequest request = new ManagerBookServiceRequest(
                room1.getId(),
                testSvc.getId(),
                1,
                checkIn,
                null
        );

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/services")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
    }

    @Test
    @DisplayName("API-MGR-SVC-05 thất bại khi ngày dịch vụ nằm ngoài kỳ lưu trú (SERVICE_DATE_OUTSIDE_BOOKING)")
    void bookServiceForGuestServiceDateOutsideBooking() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(125 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-DATE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666781", "Khách Ngày DV Sai", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        ManagerBookServiceRequest request = new ManagerBookServiceRequest(
                room1.getId(),
                testSvc.getId(),
                1,
                checkOut.plusDays(1), // ngày dịch vụ sau check-out
                null
        );

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/services")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("SERVICE_DATE_OUTSIDE_BOOKING")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-06 khi hủy booking chuyển toàn bộ dịch vụ REGISTERED sang CANCELLED")
    void cancelBookingCancelsRegisteredServices() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(130 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(3);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-CAN-ALL-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666782", "Khách Hủy Đơn Kèm DV", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(2);
        bs.setUnitPrice(testSvc.getUnitPrice());
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn.plusDays(1));
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        String cancelBody = objectMapper.writeValueAsString(Map.of(
                "reason", "Khách báo bận việc đột xuất",
                "requestedByCustomer", true
        ));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cancelBody))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));

        BookingService updatedBs = bookingServiceRepository.findById(bs.getId()).orElseThrow();
        assertEquals(BookingServiceStatus.CANCELLED, updatedBs.getStatus());
    }

    @Test
    @DisplayName("API-MGR-BOOK-04 điều chỉnh booking tự động dọn các dịch vụ bị mất phòng hoặc lệch ngày lưu trú")
    void adjustBookingInvalidatesOutdatedServices() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(140 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(4);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-ADJ-CLN-" + UUID.randomUUID().toString().substring(0, 4),
                "0988666783", "Khách Đổi Ngày Kèm DV", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        // DV1: ngày checkIn (sẽ còn nằm trong khoảng sau khi thu ngắn)
        BookingService bs1 = new BookingService();
        bs1.setBookingId(booking.getId());
        bs1.setHomestayId(homestay1Id);
        bs1.setRoomId(room1.getId());
        bs1.setServiceId(testSvc.getId());
        bs1.setQuantity(1);
        bs1.setUnitPrice(testSvc.getUnitPrice());
        bs1.setStatus(BookingServiceStatus.REGISTERED);
        bs1.setServiceDate(checkIn);
        bs1.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs1);

        // DV2: ngày checkIn + 3 (sẽ bị rớt ra ngoài khi thu ngắn còn 2 đêm)
        BookingService bs2 = new BookingService();
        bs2.setBookingId(booking.getId());
        bs2.setHomestayId(homestay1Id);
        bs2.setRoomId(room1.getId());
        bs2.setServiceId(testSvc.getId());
        bs2.setQuantity(1);
        bs2.setUnitPrice(testSvc.getUnitPrice());
        bs2.setStatus(BookingServiceStatus.REGISTERED);
        bs2.setServiceDate(checkIn.plusDays(3));
        bs2.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs2);

        // Thu ngắn kỳ lưu trú thành checkIn -> checkIn + 2 (ngày checkIn + 3 bị loại)
        ManagerAdjustBookingRequest adjustReq = new ManagerAdjustBookingRequest(
                checkIn,
                checkIn.plusDays(2),
                List.of(room1.getId()),
                2,
                "Rút ngắn số đêm"
        );

        mockMvc.perform(patch("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(adjustReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)));

        // bs1 vẫn còn
        assertTrue(bookingServiceRepository.findById(bs1.getId()).isPresent());
        // bs2 đã bị xóa
        assertTrue(bookingServiceRepository.findById(bs2.getId()).isEmpty());
    }

    // ===========================
    // API-MGR-SVC-06: Hủy dịch vụ hộ khách
    // ===========================

    @Test
    @DisplayName("API-MGR-SVC-06 hủy dịch vụ REGISTERED thành công, trả về status CANCELLED")
    void cancelBookingServiceForGuestSuccess() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(150 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-C06-OK-" + UUID.randomUUID().toString().substring(0, 4),
                "0988700001", "Khách Hủy DV OK", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(testSvc.getUnitPrice());
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        mockMvc.perform(delete("/api/v1/manager/bookings/" + booking.getId() + "/services/" + bs.getId())
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CANCELLED")));

        BookingService updated = bookingServiceRepository.findById(bs.getId()).orElseThrow();
        assertEquals(BookingServiceStatus.CANCELLED, updated.getStatus());
    }

    @Test
    @DisplayName("API-MGR-SVC-06 hủy dịch vụ USED trả về 409 SERVICE_ALREADY_USED")
    void cancelBookingServiceForGuestAlreadyUsed() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(160 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-C06-USED-" + UUID.randomUUID().toString().substring(0, 4),
                "0988700002", "Khách Hủy DV Used", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(testSvc.getUnitPrice());
        bs.setStatus(BookingServiceStatus.USED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        mockMvc.perform(delete("/api/v1/manager/bookings/" + booking.getId() + "/services/" + bs.getId())
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("SERVICE_ALREADY_USED")));
    }

    @Test
    @DisplayName("API-MGR-SVC-06 manager thuộc cơ sở khác không thể hủy dịch vụ — HOMESTAY_SCOPE_VIOLATION")
    void cancelBookingServiceForGuestOutOfScope() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(170 + (int) (System.nanoTime() % 100));
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-SVC-C06-SCP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988700003", "Khách Ngoài Phạm Vi", checkIn, checkOut, BookingStatus.CONFIRMED);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(testSvc.getUnitPrice());
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        // manager2 thuộc homestay2 cố hủy dịch vụ của booking thuộc homestay1
        mockMvc.perform(delete("/api/v1/manager/bookings/" + booking.getId() + "/services/" + bs.getId())
                        .header("Authorization", "Bearer " + tokenMgr2))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));
    }

    // =========================================================================
    // API-MGR-STAY-01: Check-in (Nhận phòng)
    // =========================================================================

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thành công cho booking CONFIRMED không có body (check-in đúng ngày)")
    void checkIn_ConfirmedBooking_Success() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-01-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800001", "Khách CheckIn 1", checkIn, checkOut, BookingStatus.CONFIRMED);

        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkIn, LocalTime.of(14, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("CHECKED_IN")));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_IN, updated.getStatus());
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại vào sáng ngày trả phòng (kể cả trước 08:00) - 400 CHECK_IN_EXPIRED")
    void checkIn_OnCheckoutMorning_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(2);
        LocalDate checkOut = LocalDate.now();
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-COM-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800013", "Khách Sáng Checkout", checkIn, checkOut, BookingStatus.CONFIRMED);

        // 07:00 sáng ngày trả phòng (dù trước deadline 08:00 của checkout) -> vẫn bị từ chối check-in vì đã đến ngày checkout
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkOut, LocalTime.of(7, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("CHECK_IN_EXPIRED")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thành công khi khách đến muộn (Late check-in trong kỳ lưu trú)")
    void checkIn_LateCheckIn_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-LATE-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800010", "Khách Đến Muộn", checkIn, checkOut, BookingStatus.CONFIRMED);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("CHECKED_IN")));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_IN, updated.getStatus());
        assertEquals(checkIn, updated.getCheckInDate());
        assertEquals(checkOut, updated.getCheckOutDate());
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi chưa đến ngày nhận phòng - 400 CHECK_IN_TOO_EARLY")
    void checkIn_TooEarly_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(2);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-EARLY-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800011", "Khách CheckIn Sớm", checkIn, checkOut, BookingStatus.CONFIRMED);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("CHECK_IN_TOO_EARLY")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi chưa đến 11:00 ngày nhận phòng - 400 CHECK_IN_TOO_EARLY")
    void checkIn_Before11AM_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-E11-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800099", "Khách Đến 10h", checkIn, checkOut, BookingStatus.CONFIRMED);

        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkIn, LocalTime.of(10, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("CHECK_IN_TOO_EARLY")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi đã đến hoặc quá ngày trả phòng - 400 CHECK_IN_EXPIRED")
    void checkIn_Expired_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(3);
        LocalDate checkOut = LocalDate.now().minusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-EXP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800012", "Khách Quá Hạn", checkIn, checkOut, BookingStatus.CONFIRMED);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("CHECK_IN_EXPIRED")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thành công với actualGuestCount và note")
    void checkIn_WithActualGuestCountAndNote_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = checkIn.plusDays(3);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-02-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800002", "Khách CheckIn 2", checkIn, checkOut, BookingStatus.CONFIRMED);

        String body = """
                {
                    "actualGuestCount": 1,
                    "note": "Đã kiểm tra CCCD, nhận phòng"
                }
                """;

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("CHECKED_IN")));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_IN, updated.getStatus());
        assertEquals(1, (int) updated.getGuestCount());
        assertTrue(updated.getNote() != null && updated.getNote().contains("Đã kiểm tra CCCD, nhận phòng"));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi actualGuestCount vượt quá sức chứa phòng - 400 ROOM_CAPACITY_EXCEEDED")
    void checkIn_ExceedCapacity_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-03-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800003", "Khách CheckIn 3", checkIn, checkOut, BookingStatus.CONFIRMED);

        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkIn, LocalTime.of(12, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        // Gửi số khách vượt quá sức chứa tối đa của phòng
        String body = String.format("""
                {
                    "actualGuestCount": %d,
                    "note": "Đi đông người"
                }
                """, (int) room1.getMaxGuests() + 5);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_CAPACITY_EXCEEDED")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi booking không ở trạng thái CONFIRMED - 409 BOOKING_STATE_CONFLICT")
    void checkIn_WrongStatus_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(225);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-04-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800004", "Khách CheckIn 4", checkIn, checkOut, BookingStatus.PENDING_DEPOSIT);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi booking đã CHECKED_IN - 409 BOOKING_STATE_CONFLICT")
    void checkIn_AlreadyCheckedIn_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(230);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-05-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800005", "Khách CheckIn 5", checkIn, checkOut, BookingStatus.CHECKED_IN);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi booking thuộc cơ sở homestay khác - 403 HOMESTAY_SCOPE_VIOLATION")
    void checkIn_WrongHomestay_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-06-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800006", "Khách CheckIn 6", checkIn, checkOut, BookingStatus.CONFIRMED);

        // tokenMgr2 thuộc homestay 2
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr2))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in thất bại khi manager chưa được phân công cơ sở - 400 HOMESTAY_NOT_ASSIGNED")
    void checkIn_UnassignedManager_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-STAY-07-" + UUID.randomUUID().toString().substring(0, 4),
                "0988800007", "Khách CheckIn 7", checkIn, checkOut, BookingStatus.CONFIRMED);

        User unassigned = userRepository.saveAndFlush(User.builder()
                .email("unassigned.mgr.checkin." + UUID.randomUUID() + "@homestay.vn")
                .passwordHash("hashed")
                .fullName("Quản lý chưa gán")
                .phone("0988000778")
                .role(Role.MANAGER)
                .status(UserStatus.ACTIVE)
                .build());
        String unassignedToken = jwtService.generateAccessToken(unassigned);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + unassignedToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_NOT_ASSIGNED")));
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Khách hàng hoặc người chưa đăng nhập không thể gọi API check-in - 401/403")
    void checkIn_CustomerOrAnonymous_Fails() throws Exception {
        // 1. Chưa đăng nhập -> 401
        mockMvc.perform(post("/api/v1/manager/bookings/1/check-in"))
                .andExpect(status().isUnauthorized());

        // 2. Customer -> 403
        User customer = userRepository.saveAndFlush(User.builder()
                .email("cust.access.mgr.checkin." + UUID.randomUUID() + "@example.com")
                .passwordHash("hashed")
                .fullName("Khách hàng thường")
                .phone("0988000889")
                .role(Role.CUSTOMER)
                .status(UserStatus.ACTIVE)
                .build());
        String custToken = jwtService.generateAccessToken(customer);

        mockMvc.perform(post("/api/v1/manager/bookings/1/check-in")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("API-MGR-STAY-01: Check-in đơn không tồn tại - 404 BOOKING_NOT_FOUND")
    void checkIn_NotFound_Fails() throws Exception {
        mockMvc.perform(post("/api/v1/manager/bookings/999999/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("BOOKING_NOT_FOUND")));
    }

    // =========================================================================
    // API-MGR-STAY-02: Check-out & API-MGR-BOOK-07: Balance
    // =========================================================================

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thành công cho booking đã thanh toán đủ và không có dịch vụ")
    void checkOut_FullyPaidNoServices_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-01-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900001", "Khách CheckOut 1", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // Khách đã thanh toán đủ 1.000.000 VND
        Payment payment = new Payment();
        payment.setBookingId(booking.getId());
        payment.setHomestayId(booking.getHomestayId());
        payment.setType(Payment.PaymentType.DEPOSIT);
        payment.setAmount(1_000_000L);
        payment.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        payment.setStatus(Payment.PaymentStatus.CONFIRMED);
        payment.setConfirmedBy(manager1.getId());
        payment.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        payment.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(payment);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.bookingId", is(booking.getId().intValue())))
                .andExpect(jsonPath("$.data.status", is("CHECKED_OUT")))
                .andExpect(jsonPath("$.data.roomTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.serviceTotalPrice", is(0)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.paidBeforeCheckout", is(1_000_000)))
                .andExpect(jsonPath("$.data.collectedAtCheckout", is(0)))
                .andExpect(jsonPath("$.data.totalCollected", is(1_000_000)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(0)));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_OUT, updated.getStatus());
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi đã thanh toán đủ mà vẫn gửi payment object - 400 PAYMENT_AMOUNT_MISMATCH")
    void checkOut_FullyPaid_WithPaymentObject_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-FP-PAY-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900010", "Khách Đã Thanh Toán Đủ", checkIn, checkOut, BookingStatus.CHECKED_IN);

        Payment payment = new Payment();
        payment.setBookingId(booking.getId());
        payment.setHomestayId(booking.getHomestayId());
        payment.setType(Payment.PaymentType.DEPOSIT);
        payment.setAmount(1_000_000L);
        payment.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        payment.setStatus(Payment.PaymentStatus.CONFIRMED);
        payment.setConfirmedBy(manager1.getId());
        payment.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        payment.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(payment);

        // Gửi payment object với amount = null khi nợ = 0 -> Phải bị từ chối
        String body = """
                {
                    "payment": {
                        "amount": null,
                        "method": null
                    }
                }
                """;

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("PAYMENT_AMOUNT_MISMATCH")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thành công kèm phân loại dịch vụ và thanh toán phần còn lại")
    void checkOut_WithServicesAndPayment_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-02-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900002", "Khách CheckOut 2", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // Đã cọc 300.000 VND
        Payment deposit = new Payment();
        deposit.setBookingId(booking.getId());
        deposit.setHomestayId(booking.getHomestayId());
        deposit.setType(Payment.PaymentType.DEPOSIT);
        deposit.setAmount(300_000L);
        deposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        deposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        deposit.setConfirmedBy(manager1.getId());
        deposit.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        deposit.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(deposit);

        // Tạo 2 dịch vụ REGISTERED
        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bsUsed = new BookingService();
        bsUsed.setBookingId(booking.getId());
        bsUsed.setHomestayId(homestay1Id);
        bsUsed.setRoomId(room1.getId());
        bsUsed.setServiceId(testSvc.getId());
        bsUsed.setQuantity(2);
        bsUsed.setUnitPrice(50_000L); // 100.000 VND
        bsUsed.setStatus(BookingServiceStatus.REGISTERED);
        bsUsed.setServiceDate(checkIn);
        bsUsed.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bsUsed);

        BookingService bsUnused = new BookingService();
        bsUnused.setBookingId(booking.getId());
        bsUnused.setHomestayId(homestay1Id);
        bsUnused.setRoomId(room1.getId());
        bsUnused.setServiceId(testSvc.getId());
        bsUnused.setQuantity(1);
        bsUnused.setUnitPrice(50_000L);
        bsUnused.setStatus(BookingServiceStatus.REGISTERED);
        bsUnused.setServiceDate(checkIn);
        bsUnused.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bsUnused);

        // Tổng tiền: Phòng 1.000.000 + Dịch vụ USED 100.000 = 1.100.000 VND. Đã cọc 300.000. Cần thu thêm = 800.000 VND.
        String body = String.format("""
                {
                    "usedBookingServiceIds": [%d],
                    "unusedBookingServiceIds": [%d],
                    "payment": {
                        "amount": 800000,
                        "method": "CASH",
                        "referenceCode": null,
                        "note": "Thu tiền mặt khi trả phòng"
                    },
                    "note": "Khách sử dụng đồ uống minibar"
                }
                """, bsUsed.getId(), bsUnused.getId());

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CHECKED_OUT")))
                .andExpect(jsonPath("$.data.roomTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.serviceTotalPrice", is(100_000)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(1_100_000)))
                .andExpect(jsonPath("$.data.paidBeforeCheckout", is(300_000)))
                .andExpect(jsonPath("$.data.collectedAtCheckout", is(800_000)))
                .andExpect(jsonPath("$.data.totalCollected", is(1_100_000)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(0)));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_OUT, updated.getStatus());

        BookingService updatedUsed = bookingServiceRepository.findById(bsUsed.getId()).orElseThrow();
        assertEquals(BookingServiceStatus.USED, updatedUsed.getStatus());
        assertEquals(manager1.getId(), updatedUsed.getRecordedBy());

        BookingService updatedUnused = bookingServiceRepository.findById(bsUnused.getId()).orElseThrow();
        assertEquals(BookingServiceStatus.CANCELLED, updatedUnused.getStatus());
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi còn công nợ mà không gửi thanh toán - 409 OUTSTANDING_BALANCE")
    void checkOut_OutstandingBalanceWithoutPayment_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-03-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900003", "Khách CheckOut 3", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // Chưa cọc hoặc chỉ cọc 300k, còn thiếu 700k. Gọi check-out không kèm payment
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("OUTSTANDING_BALANCE")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi số tiền thanh toán không khớp - 400 PAYMENT_AMOUNT_MISMATCH")
    void checkOut_PaymentAmountMismatch_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-04-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900004", "Khách CheckOut 4", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // Tiền phòng 1.000.000, chưa thanh toán đồng nào. Nhưng gửi payment 500.000
        String body = """
                {
                    "payment": {
                        "amount": 500000,
                        "method": "CASH"
                    }
                }
                """;

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("PAYMENT_AMOUNT_MISMATCH")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi phân loại dịch vụ chưa đầy đủ - 400 SERVICE_USAGE_SELECTION_INCOMPLETE")
    void checkOut_IncompleteServicesClassification_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-05-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900005", "Khách CheckOut 5", checkIn, checkOut, BookingStatus.CHECKED_IN);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(50_000L);
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        // Đã thanh toán 1tr tiền phòng, nhưng không phân loại dịch vụ bs đang REGISTERED
        Payment payment = new Payment();
        payment.setBookingId(booking.getId());
        payment.setHomestayId(booking.getHomestayId());
        payment.setType(Payment.PaymentType.DEPOSIT);
        payment.setAmount(1_000_000L);
        payment.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        payment.setStatus(Payment.PaymentStatus.CONFIRMED);
        payment.setConfirmedBy(manager1.getId());
        payment.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        payment.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(payment);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("SERVICE_USAGE_SELECTION_INCOMPLETE")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi danh sách dịch vụ chứa ID trùng lặp - 400 SERVICE_USAGE_SELECTION_INCOMPLETE")
    void checkOut_DuplicateIdsInList_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-DUP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900088", "Khách CheckOut Dup", checkIn, checkOut, BookingStatus.CHECKED_IN);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(50_000L);
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        String body = String.format("""
                {
                    "usedBookingServiceIds": [%d, %d],
                    "unusedBookingServiceIds": []
                }
                """, bs.getId(), bs.getId());

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("SERVICE_USAGE_SELECTION_INCOMPLETE")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi một ID vừa nằm ở used vừa ở unused - 400 SERVICE_USAGE_SELECTION_INCOMPLETE")
    void checkOut_OverlapIds_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OVL-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900089", "Khách CheckOut Overlap", checkIn, checkOut, BookingStatus.CHECKED_IN);

        vn.edu.hust.homestay.service.entity.Service testSvc = serviceRepository.findByHomestayIdAndStatusOrderByNameAsc(
                homestay1Id, vn.edu.hust.homestay.service.entity.Service.ServiceStatus.ACTIVE).stream().findFirst().orElseThrow();

        BookingService bs = new BookingService();
        bs.setBookingId(booking.getId());
        bs.setHomestayId(homestay1Id);
        bs.setRoomId(room1.getId());
        bs.setServiceId(testSvc.getId());
        bs.setQuantity(1);
        bs.setUnitPrice(50_000L);
        bs.setStatus(BookingServiceStatus.REGISTERED);
        bs.setServiceDate(checkIn);
        bs.setRequestedBy(manager1.getId());
        bookingServiceRepository.saveAndFlush(bs);

        String body = String.format("""
                {
                    "usedBookingServiceIds": [%d],
                    "unusedBookingServiceIds": [%d]
                }
                """, bs.getId(), bs.getId());

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("SERVICE_USAGE_SELECTION_INCOMPLETE")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi booking không ở trạng thái CHECKED_IN - 409 CHECKOUT_NOT_ALLOWED")
    void checkOut_NotAllowedWhenNotCheckedIn_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now();
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-06-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900006", "Khách CheckOut 6", checkIn, checkOut, BookingStatus.CONFIRMED);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("CHECKOUT_NOT_ALLOWED")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-07 & STAY-02: Trả phòng muộn sau 08:00 gợi ý đúng phụ thu 30% từ STAY.late_checkout_rules, chốt lateCheckoutFee và ghi dấu vết")
    void checkOut_After08AMDeadline_SucceedsAsLateCheckout() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(2);
        LocalDate checkOut = LocalDate.now();
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-L8-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900099", "Khách Trả Phòng Muộn", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // Giả lập đồng hồ lúc 10:00 sáng ngày trả phòng (muộn 120 phút so với hạn 08:00 -> mức 30% của đêm cuối 500k = 150k)
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkOut, LocalTime.of(10, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        // 1. API balance phải trả đúng cờ quá hạn + gợi ý phụ thu
        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/balance")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lateCheckoutFee", is(0)))
                .andExpect(jsonPath("$.data.isLateCheckOut", is(true)))
                .andExpect(jsonPath("$.data.overdueMinutes", is(120)))
                .andExpect(jsonPath("$.data.lastNightRoomPrice", is(500000)))
                .andExpect(jsonPath("$.data.suggestedLateCheckoutPercent", is(30)))
                .andExpect(jsonPath("$.data.suggestedLateCheckoutFee", is(150000)));

        // 2. Check-out áp dụng đúng mức phụ thu gợi ý 150.000đ -> tổng đơn 1.150.000đ
        String payload = """
                {
                  "usedBookingServiceIds": [],
                  "unusedBookingServiceIds": [],
                  "lateCheckoutFee": 150000,
                  "payment": {
                    "amount": 1150000,
                    "method": "CASH",
                    "note": "Thu đủ tiền phòng và phụ thu trả muộn lúc 10h"
                  },
                  "note": "Khách bàn giao phòng sạch sẽ"
                }
                """;

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CHECKED_OUT")))
                .andExpect(jsonPath("$.data.lateCheckoutFee", is(150000)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(1150000)))
                .andExpect(jsonPath("$.data.collectedAtCheckout", is(1150000)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(0)));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(BookingStatus.CHECKED_OUT, updated.getStatus());
        assertEquals(150_000L, updated.getLateCheckoutFee());
        assertTrue(updated.getNote() != null && updated.getNote().contains("Trả phòng muộn"));
        assertTrue(updated.getNote().contains("Khách bàn giao phòng sạch sẽ"));

        // 3. API chi tiết booking trả về lateCheckoutFee đã chốt
        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId())
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.lateCheckoutFee", is(150000)));
    }

    @Test
    @DisplayName("API-MGR-STAY-01 & 02: Chặn check-in khách mới khi phòng còn đơn cũ CHECKED_IN (409 ROOM_STILL_OCCUPIED), sau đó cho check-in ngay khi đơn cũ check-out muộn xong")
    void checkIn_BlockedWhenRoomStillOccupied_ThenSucceedsAfterLateCheckout() throws Exception {
        LocalDate turnoverDate = LocalDate.now();
        // Đơn cũ ở đêm hôm qua -> hôm nay, đã quá 08:00 nhưng vẫn đang CHECKED_IN
        Booking oldBooking = createSampleBooking(homestay1Id, room1, "HS-OLD-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900081", "Khách Cũ Trả Muộn", turnoverDate.minusDays(1), turnoverDate, BookingStatus.CHECKED_IN);
        // Đơn mới đặt cùng phòng room1 cho đêm hôm nay -> ngày mai (không trùng booking_room_nights)
        Booking newBooking = createSampleBooking(homestay1Id, room1, "HS-NEW-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900082", "Khách Mới Nhận Phòng", turnoverDate, turnoverDate.plusDays(1), BookingStatus.CONFIRMED);

        // Giả lập lúc 11:30 ngày giao ca (đã đến giờ check-in khách mới nhưng khách cũ chưa check-out)
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(turnoverDate, LocalTime.of(11, 30)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        // 1. Check-in đơn mới phải bị chặn với 409 ROOM_STILL_OCCUPIED
        mockMvc.perform(post("/api/v1/manager/bookings/" + newBooking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("ROOM_STILL_OCCUPIED")));

        // 2. Manager tiến hành check-out muộn cho đơn cũ (miễn phụ thu kèm lý do hợp lệ)
        String checkOutPayload = """
                {
                  "usedBookingServiceIds": [],
                  "unusedBookingServiceIds": [],
                  "lateCheckoutFee": 0,
                  "lateCheckoutReason": "Khách quen, quản lý đồng ý miễn phụ thu trả muộn",
                  "payment": {
                    "amount": 1000000,
                    "method": "CASH"
                  }
                }
                """;
        mockMvc.perform(post("/api/v1/manager/bookings/" + oldBooking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(checkOutPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("CHECKED_OUT")))
                .andExpect(jsonPath("$.data.lateCheckoutFee", is(0)));

        // 3. Ngay sau khi đơn cũ check-out xong, check-in đơn mới thành công
        mockMvc.perform(post("/api/v1/manager/bookings/" + newBooking.getId() + "/check-in")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CHECKED_IN")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Chặn thu phụ thu khi đúng hạn (400 INVALID_LATE_CHECKOUT_FEE), bắt buộc lý do khi miễn/điều chỉnh phụ thu (400 LATE_CHECKOUT_REASON_REQUIRED)")
    void checkOut_LateCheckoutFeeValidation_RequiresReasonOnWaiverAndRejectsFeeWhenOnTime() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(2);
        LocalDate checkOut = LocalDate.now();
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-LFV-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900091", "Khách Kiểm Tra Phụ Thu", checkIn, checkOut, BookingStatus.CHECKED_IN);

        // 1. Đúng hạn (07:30) nhưng cố truyền lateCheckoutFee > 0 → 400 INVALID_LATE_CHECKOUT_FEE
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkOut, LocalTime.of(7, 30)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "lateCheckoutFee": 100000,
                                  "payment": { "amount": 1100000, "method": "CASH" }
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_LATE_CHECKOUT_FEE")));

        // 2. Quá hạn lúc 10:00 (gợi ý 150k) nhưng miễn về 0 KHÔNG có lý do → 400 LATE_CHECKOUT_REASON_REQUIRED
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(checkOut, LocalTime.of(10, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "lateCheckoutFee": 0,
                                  "payment": { "amount": 1000000, "method": "CASH" }
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("LATE_CHECKOUT_REASON_REQUIRED")));

        // 3. Điều chỉnh phụ thu xuống 50.000đ KÈM lý do hợp lệ → 200 OK và ghi log lý do vào note
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "lateCheckoutFee": 50000,
                                  "lateCheckoutReason": "Thỏa thuận phụ thu nhẹ 50k do khách kẹt xe",
                                  "payment": { "amount": 1050000, "method": "CASH" }
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("CHECKED_OUT")))
                .andExpect(jsonPath("$.data.lateCheckoutFee", is(50000)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(1050000)));

        Booking updated = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(50_000L, updated.getLateCheckoutFee());
        assertTrue(updated.getNote() != null && updated.getNote().contains("Thỏa thuận phụ thu nhẹ 50k do khách kẹt xe"));
    }

    @Test
    @DisplayName("API-MGR-STAY-03: Xem trước & gia hạn lưu trú cho đơn CHECKED_IN (kể cả khi quá 08:00), giữ nguyên đêm cũ & tiền cọc, chặn trùng lịch và ràng buộc trạng thái/ngày")
    void extendStay_PreviewAndConfirm_AddsOnlyNewNightsAndBlocksConflicts() throws Exception {
        // Dùng mốc ngày tương lai (+150 ngày) với clock cố định để tránh trùng lịch với dữ liệu mẫu hiện tại
        LocalDate today = LocalDate.now().plusDays(150);
        LocalDate checkIn = today.minusDays(2);
        LocalDate oldCheckOut = today;
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-EXT-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900092", "Khách Gia Hạn Lưu Trú", checkIn, oldCheckOut, BookingStatus.CHECKED_IN);

        // Giả lập lúc 10:00 sáng ngày trả phòng (đã quá 08:00 nhưng khách xin ở thêm 2 đêm)
        managerBookingService.setClock(Clock.fixed(
                LocalDateTime.of(today, LocalTime.of(10, 0)).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),
                ZoneId.of("Asia/Ho_Chi_Minh")
        ));

        LocalDate newCheckOut = today.plusDays(2);

        // 1. Xem trước gia hạn (GET /extend-preview) → còn trống 2 đêm mới
        String previewJson = mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/extend-preview")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("newCheckOutDate", newCheckOut.toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.available", is(true)))
                .andExpect(jsonPath("$.data.conflicts", hasSize(0)))
                .andExpect(jsonPath("$.data.oldCheckOutDate", is(oldCheckOut.toString())))
                .andExpect(jsonPath("$.data.newCheckOutDate", is(newCheckOut.toString())))
                .andExpect(jsonPath("$.data.addedNights", is(2)))
                .andExpect(jsonPath("$.data.totalNightsAfterExtend", is(4)))
                .andExpect(jsonPath("$.data.addedRoomPrice", greaterThan(0)))
                .andExpect(jsonPath("$.data.addedNightBreakdown", hasSize(2)))
                .andReturn().getResponse().getContentAsString();
        long expectedAddedPrice = objectMapper.readTree(previewJson).at("/data/addedRoomPrice").asLong();

        // 2. Xác nhận gia hạn (POST /extend) → giữ nguyên cọc 300k & 2 đêm cũ, chỉ chèn thêm 2 đêm mới
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/extend")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "newCheckOutDate": "%s",
                                  "note": "Khách xin ở thêm 2 đêm ngắm mây"
                                }
                                """.formatted(newCheckOut)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.status", is("CHECKED_IN")))
                .andExpect(jsonPath("$.data.oldCheckOutDate", is(oldCheckOut.toString())))
                .andExpect(jsonPath("$.data.newCheckOutDate", is(newCheckOut.toString())))
                .andExpect(jsonPath("$.data.addedNights", is(2)))
                .andExpect(jsonPath("$.data.totalNights", is(4)))
                .andExpect(jsonPath("$.data.addedRoomPrice", is((int) expectedAddedPrice)))
                .andExpect(jsonPath("$.data.roomTotalPrice", is((int) (1_000_000L + expectedAddedPrice))));

        Booking extended = bookingRepository.findById(booking.getId()).orElseThrow();
        assertEquals(newCheckOut, extended.getCheckOutDate());
        assertEquals(300_000L, extended.getDepositAmount()); // Tiền cọc không đổi
        assertEquals(1_000_000L + expectedAddedPrice, extended.getRoomTotalPrice());
        assertTrue(extended.getNote() != null && extended.getNote().contains("Gia hạn lưu trú"));

        List<BookingRoomNight> nights = bookingRoomNightRepository.findByBookingIdOrderByIdRoomIdAscIdStayDateAsc(booking.getId());
        assertEquals(4, nights.size());
        // Hai đêm cũ giữ nguyên đơn giá 500.000đ và rule "BASE"
        assertEquals(500_000L, nights.get(0).getNightlyPrice());
        assertEquals("BASE", nights.get(0).getAppliedRuleNameSnapshot());
        assertEquals(500_000L, nights.get(1).getNightlyPrice());

        // 3. Tạo đơn khác chặn đêm newCheckOut -> newCheckOut+1, kiểm tra preview trả available=false và POST trả 409 ROOM_NOT_AVAILABLE
        createSampleBooking(homestay1Id, room1, "HS-BLK-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900093", "Khách Kế Tiếp", newCheckOut, newCheckOut.plusDays(1), BookingStatus.CONFIRMED);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/extend-preview")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .param("newCheckOutDate", newCheckOut.plusDays(1).toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.available", is(false)))
                .andExpect(jsonPath("$.data.conflicts", hasSize(greaterThanOrEqualTo(1))));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/extend")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newCheckOutDate\":\"" + newCheckOut.plusDays(1) + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("ROOM_NOT_AVAILABLE")));

        // 4. Ngày không hợp lệ (<= checkOutDate hiện tại) → 400 INVALID_DATE_RANGE; vượt max_nights → 400 MAX_NIGHTS_EXCEEDED
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/extend")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newCheckOutDate\":\"" + newCheckOut + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("INVALID_DATE_RANGE")));

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/extend")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newCheckOutDate\":\"" + today.plusDays(40) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code", is("MAX_NIGHTS_EXCEEDED")));

        // 5. Đơn không ở trạng thái CHECKED_IN (CONFIRMED) → 409 BOOKING_STATE_CONFLICT
        Booking confirmedBooking = createSampleBooking(homestay1Id, room1, "HS-CNF-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900094", "Khách Chưa CheckIn", today.plusDays(10), today.plusDays(12), BookingStatus.CONFIRMED);
        mockMvc.perform(post("/api/v1/manager/bookings/" + confirmedBooking.getId() + "/extend")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"newCheckOutDate\":\"" + today.plusDays(13) + "\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("BOOKING_STATE_CONFLICT")));
    }

    @Test
    @DisplayName("API-MGR-STAY-02: Check-out thất bại khi booking thuộc cơ sở khác - 403 HOMESTAY_SCOPE_VIOLATION")
    void checkOut_WrongHomestay_Fails() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-OUT-07-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900007", "Khách CheckOut 7", checkIn, checkOut, BookingStatus.CHECKED_IN);

        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/check-out")
                        .header("Authorization", "Bearer " + tokenMgr2))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.success", is(false)))
                .andExpect(jsonPath("$.error.code", is("HOMESTAY_SCOPE_VIOLATION")));
    }

    @Test
    @DisplayName("API-MGR-BOOK-07: Xem cân đối tài chính booking thành công")
    void getBookingBalance_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(1);
        LocalDate checkOut = LocalDate.now().plusDays(1);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-BAL-01-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900008", "Khách Cân Đối", checkIn, checkOut, BookingStatus.CHECKED_IN);

        Payment deposit = new Payment();
        deposit.setBookingId(booking.getId());
        deposit.setHomestayId(booking.getHomestayId());
        deposit.setType(Payment.PaymentType.DEPOSIT);
        deposit.setAmount(300_000L);
        deposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        deposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        deposit.setConfirmedBy(manager1.getId());
        deposit.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        deposit.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(deposit);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/balance")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.roomTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.serviceTotalPrice", is(0)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(1_000_000)))
                .andExpect(jsonPath("$.data.paidAmount", is(300_000)))
                .andExpect(jsonPath("$.data.refundedAmount", is(0)))
                .andExpect(jsonPath("$.data.outstandingAmount", is(700_000)))
                .andExpect(jsonPath("$.data.refundPendingAmount", is(0)));
    }

    @Test
    @DisplayName("API-MGR-BOOK-07: Xem cân đối tài chính cho booking CANCELLED - grandTotal và outstanding bằng null, tính refundPendingAmount")
    void getBookingBalance_CancelledBooking_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(5);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-BAL-CAN-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900011", "Khách Hủy Cân Đối", checkIn, checkOut, BookingStatus.CANCELLED);
        booking.setRefundAmount(200_000L);
        bookingRepository.saveAndFlush(booking);

        Payment deposit = new Payment();
        deposit.setBookingId(booking.getId());
        deposit.setHomestayId(booking.getHomestayId());
        deposit.setType(Payment.PaymentType.DEPOSIT);
        deposit.setAmount(300_000L);
        deposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        deposit.setStatus(Payment.PaymentStatus.CONFIRMED);
        deposit.setConfirmedBy(manager1.getId());
        deposit.setConfirmedAt(LocalDateTime.ofInstant(Instant.now(), ZoneOffset.UTC));
        deposit.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(deposit);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/balance")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(nullValue())))
                .andExpect(jsonPath("$.data.outstandingAmount", is(nullValue())))
                .andExpect(jsonPath("$.data.paidAmount", is(300_000)))
                .andExpect(jsonPath("$.data.refundedAmount", is(0)))
                .andExpect(jsonPath("$.data.refundPendingAmount", is(200_000)));
    }

    @Test
    @DisplayName("API-MGR-BOOK-07: Xem cân đối tài chính cho booking EXPIRED - grandTotal và outstanding bằng null")
    void getBookingBalance_ExpiredBooking_Success() throws Exception {
        LocalDate checkIn = LocalDate.now().minusDays(5);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-BAL-EXP-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900012", "Khách Hết Hạn Cân Đối", checkIn, checkOut, BookingStatus.EXPIRED);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/balance")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success", is(true)))
                .andExpect(jsonPath("$.data.grandTotalPrice", is(nullValue())))
                .andExpect(jsonPath("$.data.outstandingAmount", is(nullValue())))
                .andExpect(jsonPath("$.data.refundPendingAmount", is(nullValue())));
    }

    @Test
    @DisplayName("API-MGR-BOOK-07: Booking EXPIRED phát sinh hoàn tiền (do VNPay thanh toán trễ) trả đúng refundPendingAmount")
    void getBookingBalance_ExpiredBookingWithLateRefund_ReturnsRefundPendingAmount() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(12);
        LocalDate checkOut = checkIn.plusDays(2);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-BAL-EXR-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900013", "Khách Hết Hạn Hoàn Tiền", checkIn, checkOut, BookingStatus.EXPIRED);
        booking.setRefundAmount(480_000L);
        bookingRepository.saveAndFlush(booking);

        mockMvc.perform(get("/api/v1/manager/bookings/" + booking.getId() + "/balance")
                        .header("Authorization", "Bearer " + tokenMgr1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.grandTotalPrice", is(nullValue())))
                .andExpect(jsonPath("$.data.outstandingAmount", is(nullValue())))
                .andExpect(jsonPath("$.data.refundPendingAmount", is(480_000)));
    }

    @Test
    @DisplayName("API-MGR-BOOK-06: Chặn Quản lý hủy booking PENDING_DEPOSIT khi đang có phiên VNPay PENDING (409 BOOKING_HAS_PENDING_DEPOSIT)")
    void managerCancelBooking_BlockedWhilePendingVnPayDepositExists() throws Exception {
        LocalDate checkIn = LocalDate.now().plusDays(65);
        Booking booking = createSampleBooking(homestay1Id, room1, "HS-MGR-PVN-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900014", "Khách Đang Trả VNPay", checkIn, checkIn.plusDays(2), BookingStatus.PENDING_DEPOSIT);

        Payment pendingVnPay = new Payment();
        pendingVnPay.setBookingId(booking.getId());
        pendingVnPay.setHomestayId(booking.getHomestayId());
        pendingVnPay.setType(Payment.PaymentType.DEPOSIT);
        pendingVnPay.setAmount(booking.getDepositAmount());
        pendingVnPay.setMethod(Payment.PaymentMethod.VNPAY);
        pendingVnPay.setStatus(Payment.PaymentStatus.PENDING);
        pendingVnPay.setProviderOrderId("DEP_" + booking.getId() + "_20261130001000_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        pendingVnPay.setCreatedBy(manager1.getId());
        paymentRepository.saveAndFlush(pendingVnPay);

        String cancelBody = objectMapper.writeValueAsString(Map.of(
                "reason", "Khách yêu cầu hủy",
                "requestedByCustomer", true
        ));
        mockMvc.perform(post("/api/v1/manager/bookings/" + booking.getId() + "/cancel")
                        .header("Authorization", "Bearer " + tokenMgr1)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(cancelBody))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code", is("BOOKING_HAS_PENDING_DEPOSIT")));

        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, booking.getId()));
    }

    @Test
    @DisplayName("BookingHoldExpirationService: Bước 1 đóng VNPAY PENDING quá 20 phút (không đụng CK thủ công); Bước 2 tạm hoãn EXPIRED cho đơn đang có VNPAY PENDING còn hạn")
    void expirationCycle_ClosesStaleVnPayAndDefersOverdueBookingWithActiveVnPay() {
        Instant now = Instant.now();
        LocalDateTime expiredHoldUtc = LocalDateTime.ofInstant(now.minusSeconds(300), ZoneOffset.UTC);

        // 1. Booking A: quá holdExpiresAt 5 phút NHƯNG vừa mở VNPay cách đây 5 phút (< 20 phút) -> TẠM HOÃN EXPIRED, giữ nguyên đêm phòng
        LocalDate checkInA = LocalDate.now().plusDays(110);
        Booking bookingDeferred = createSampleBooking(homestay1Id, room1, "HS-EXP-DEF-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900015", "Khách Đang Nhập OTP", checkInA, checkInA.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        bookingDeferred.setHoldExpiresAt(expiredHoldUtc);
        bookingRepository.saveAndFlush(bookingDeferred);

        Payment freshVnPay = new Payment();
        freshVnPay.setBookingId(bookingDeferred.getId());
        freshVnPay.setHomestayId(homestay1Id);
        freshVnPay.setType(Payment.PaymentType.DEPOSIT);
        freshVnPay.setAmount(bookingDeferred.getDepositAmount());
        freshVnPay.setMethod(Payment.PaymentMethod.VNPAY);
        freshVnPay.setStatus(Payment.PaymentStatus.PENDING);
        freshVnPay.setProviderOrderId("DEP_" + bookingDeferred.getId() + "_20261130000500_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        freshVnPay.setCreatedBy(manager1.getId());
        freshVnPay.setCreatedAt(LocalDateTime.ofInstant(now.minusSeconds(5 * 60), ZoneOffset.UTC));
        freshVnPay = paymentRepository.saveAndFlush(freshVnPay);

        // 2. Booking B: quá holdExpiresAt 5 phút VÀ phiên VNPay tạo từ 25 phút trước (> 20 phút) -> Bước 1 đóng VNPay, Bước 2 chuyển EXPIRED & nhả phòng
        LocalDate checkInB = LocalDate.now().plusDays(115);
        Booking bookingExpired = createSampleBooking(homestay1Id, room1, "HS-EXP-OUT-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900016", "Khách Bỏ Ngang VNPay", checkInB, checkInB.plusDays(2), BookingStatus.PENDING_DEPOSIT);
        bookingExpired.setHoldExpiresAt(expiredHoldUtc);
        bookingRepository.saveAndFlush(bookingExpired);

        Payment staleVnPay = new Payment();
        staleVnPay.setBookingId(bookingExpired.getId());
        staleVnPay.setHomestayId(homestay1Id);
        staleVnPay.setType(Payment.PaymentType.DEPOSIT);
        staleVnPay.setAmount(bookingExpired.getDepositAmount());
        staleVnPay.setMethod(Payment.PaymentMethod.VNPAY);
        staleVnPay.setStatus(Payment.PaymentStatus.PENDING);
        staleVnPay.setProviderOrderId("DEP_" + bookingExpired.getId() + "_20261129234500_" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        staleVnPay.setCreatedBy(manager1.getId());
        staleVnPay.setCreatedAt(LocalDateTime.ofInstant(now.minusSeconds(25 * 60), ZoneOffset.UTC));
        staleVnPay = paymentRepository.saveAndFlush(staleVnPay);

        // 3. Booking C: đang PENDING_APPROVAL với BANK_TRANSFER PENDING từ 60 phút trước -> KHÔNG bị job đóng
        LocalDate checkInC = LocalDate.now().plusDays(120);
        Booking bookingManual = createSampleBooking(homestay1Id, room1, "HS-EXP-MAN-" + UUID.randomUUID().toString().substring(0, 4),
                "0988900017", "Khách CK Chờ Duyệt", checkInC, checkInC.plusDays(2), BookingStatus.PENDING_APPROVAL);
        Payment oldManualDeposit = new Payment();
        oldManualDeposit.setBookingId(bookingManual.getId());
        oldManualDeposit.setHomestayId(homestay1Id);
        oldManualDeposit.setType(Payment.PaymentType.DEPOSIT);
        oldManualDeposit.setAmount(bookingManual.getDepositAmount());
        oldManualDeposit.setMethod(Payment.PaymentMethod.BANK_TRANSFER);
        oldManualDeposit.setStatus(Payment.PaymentStatus.PENDING);
        oldManualDeposit.setCreatedBy(manager1.getId());
        oldManualDeposit.setCreatedAt(LocalDateTime.ofInstant(now.minusSeconds(60 * 60), ZoneOffset.UTC));
        oldManualDeposit = paymentRepository.saveAndFlush(oldManualDeposit);

        bookingHoldExpirationService.runExpirationCycle();

        // Kiểm chứng Booking A: được tạm hoãn EXPIRED, giữ nguyên phòng và phiên VNPay vẫn PENDING
        assertEquals("PENDING", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, freshVnPay.getId()));
        assertEquals("PENDING_DEPOSIT", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, bookingDeferred.getId()));
        assertEquals(2, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, bookingDeferred.getId()));

        // Kiểm chứng Booking B: phiên VNPay cũ đóng REJECTED, booking chuyển EXPIRED và đã giải phóng đêm phòng
        assertEquals("REJECTED", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, staleVnPay.getId()));
        assertEquals("EXPIRED", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, bookingExpired.getId()));
        assertEquals(0, jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM booking_room_nights WHERE booking_id = ?", Integer.class, bookingExpired.getId()));

        // Kiểm chứng Booking C: BANK_TRANSFER PENDING không bị đóng nhầm
        assertEquals("PENDING", jdbcTemplate.queryForObject(
                "SELECT status FROM payments WHERE id = ?", String.class, oldManualDeposit.getId()));
        assertEquals("PENDING_APPROVAL", jdbcTemplate.queryForObject(
                "SELECT status FROM bookings WHERE id = ?", String.class, bookingManual.getId()));
    }
}
