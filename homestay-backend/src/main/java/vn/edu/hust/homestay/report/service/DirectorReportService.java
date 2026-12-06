package vn.edu.hust.homestay.report.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.expense.repository.ExpenseCategoryRepository;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;
import vn.edu.hust.homestay.report.dto.DirectorReportFinanceResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportFinanceResponse.ExpenseCategoryBreakdown;
import vn.edu.hust.homestay.report.dto.DirectorReportFinanceResponse.HomestayFinanceItem;
import vn.edu.hust.homestay.report.dto.DirectorReportFinanceResponse.ReceiptPaymentMethodBreakdown;
import vn.edu.hust.homestay.report.dto.DirectorReportOverviewResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportOverviewResponse.HomestayOverviewItem;
import vn.edu.hust.homestay.report.repository.DirectorFinanceHomestayProjection;
import vn.edu.hust.homestay.report.repository.DirectorOverviewHomestayProjection;
import vn.edu.hust.homestay.report.repository.DirectorReportRepository;
import vn.edu.hust.homestay.report.repository.ManagerFinanceExpenseCategoryProjection;
import vn.edu.hust.homestay.report.repository.ManagerFinancePaymentMethodProjection;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;

/**
 * Service xử lý báo cáo hoạt động toàn công ty dành cho Giám đốc (API-REPORT-DIR-01..03).
 */
@Service
public class DirectorReportService {

    // Múi giờ nghiệp vụ Việt Nam (+07:00) dùng để xác định kỳ mặc định và ranh giới ngày báo cáo
    private static final ZoneId BUSINESS_TIME_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    // Các trạng thái booking hợp lệ đưa vào báo cáo vận hành (đồng nhất với ManagerReportService)
    private static final List<String> REPORTABLE_STATUSES = List.of(
            BookingStatus.CONFIRMED.name(), BookingStatus.CHECKED_IN.name(), BookingStatus.CHECKED_OUT.name());
    private static final List<String> OCCUPIED_STATUSES = REPORTABLE_STATUSES;

    private final DirectorReportRepository directorReportRepository;
    private final HomestayRepository homestayRepository;
    private final ExpenseCategoryRepository expenseCategoryRepository;

    public DirectorReportService(
            DirectorReportRepository directorReportRepository,
            HomestayRepository homestayRepository,
            ExpenseCategoryRepository expenseCategoryRepository
    ) {
        this.directorReportRepository = directorReportRepository;
        this.homestayRepository = homestayRepository;
        this.expenseCategoryRepository = expenseCategoryRepository;
    }

    /**
     * API-REPORT-DIR-01: Báo cáo tổng quan toàn công ty theo kỳ [fromDate, toDate].
     * Hỗ trợ lọc tùy chọn theo một homestayId cụ thể để xem chi tiết cơ sở đó.
     */
    @Transactional(readOnly = true)
    public DirectorReportOverviewResponse getOverviewReport(
            LocalDate requestedFromDate,
            LocalDate requestedToDate,
            Long homestayId
    ) {
        // Bước 1: Chuẩn hóa khoảng ngày báo cáo theo giờ Việt Nam và kiểm tra hợp lệ
        DateRange range = resolveDateRange(requestedFromDate, requestedToDate);

        // Bước 2: Nếu có lọc theo homestayId thì xác nhận ID dương và cơ sở tồn tại trong DB
        validateOptionalHomestayId(homestayId);

        // Bước 3: Truy vấn tổng hợp từng cơ sở trong phạm vi lọc
        List<DirectorOverviewHomestayProjection> rows = directorReportRepository.getOverviewByHomestay(
                range.fromDate(),
                range.toDate(),
                homestayId,
                REPORTABLE_STATUSES,
                OCCUPIED_STATUSES
        );

        // Bước 4: Cộng dồn số liệu toàn công ty trực tiếp từ breakdown từng cơ sở để đảm bảo đối soát tuyệt đối
        long activeHomestays = 0L;
        long totalBookingCount = 0L;
        long totalCheckIns = 0L;
        long totalCheckOuts = 0L;
        long totalActiveRooms = 0L;
        long totalRooms = 0L;
        long totalOccupiedRoomNights = 0L;

        List<HomestayOverviewItem> byHomestay = new ArrayList<>(rows.size());
        for (DirectorOverviewHomestayProjection row : rows) {
            if (HomestayStatus.ACTIVE.name().equals(row.getStatus())) {
                activeHomestays++;
            }
            long rowBookingCount = valueOrZero(row.getBookingCount());
            long rowCheckIns = valueOrZero(row.getCheckIns());
            long rowCheckOuts = valueOrZero(row.getCheckOuts());
            long rowActiveRooms = valueOrZero(row.getActiveRooms());
            long rowTotalRooms = valueOrZero(row.getTotalRooms());
            long rowOccupiedRoomNights = valueOrZero(row.getOccupiedRoomNights());

            totalBookingCount += rowBookingCount;
            totalCheckIns += rowCheckIns;
            totalCheckOuts += rowCheckOuts;
            totalActiveRooms += rowActiveRooms;
            totalRooms += rowTotalRooms;
            totalOccupiedRoomNights += rowOccupiedRoomNights;

            byHomestay.add(new HomestayOverviewItem(
                    row.getHomestayId(),
                    row.getName(),
                    row.getProvince(),
                    row.getStatus(),
                    rowBookingCount,
                    rowCheckIns,
                    rowCheckOuts,
                    rowActiveRooms,
                    rowTotalRooms,
                    rowOccupiedRoomNights
            ));
        }

        return new DirectorReportOverviewResponse(
                range.fromDate(),
                range.toDate(),
                homestayId,
                byHomestay.size(),
                activeHomestays,
                totalBookingCount,
                totalCheckIns,
                totalCheckOuts,
                totalActiveRooms,
                totalRooms,
                totalOccupiedRoomNights,
                byHomestay
        );
    }

    /**
     * API-REPORT-DIR-02: Báo cáo tài chính toàn công ty theo kỳ [fromDate, toDate].
     * - Hỗ trợ lọc tùy chọn theo homestayId và categoryId.
     * - Trả phân tích theo cơ sở (byHomestay), danh mục chi phí (expensesByCategory) và phương thức thu (receiptsByPaymentMethod).
     */
    @Transactional(readOnly = true)
    public DirectorReportFinanceResponse getFinanceReport(
            LocalDate requestedFromDate,
            LocalDate requestedToDate,
            Long homestayId,
            Long categoryId
    ) {
        // Bước 1: Chuẩn hóa khoảng ngày và xác thực homestayId, categoryId tùy chọn
        DateRange range = resolveDateRange(requestedFromDate, requestedToDate);
        validateOptionalHomestayId(homestayId);
        validateOptionalCategoryId(categoryId, homestayId);

        // Bước 2: Quy đổi [fromDate, toDate] theo giờ VN (+07:00) sang khoảng UTC [from, toExclusive)
        // vì cột payments.confirmed_at trong DB được lưu theo UTC.
        LocalDateTime confirmedFromUtc = range.fromDate()
                .atStartOfDay(BUSINESS_TIME_ZONE)
                .withZoneSameInstant(ZoneOffset.UTC)
                .toLocalDateTime();
        LocalDateTime confirmedToExclusiveUtc = range.toDate()
                .plusDays(1)
                .atStartOfDay(BUSINESS_TIME_ZONE)
                .withZoneSameInstant(ZoneOffset.UTC)
                .toLocalDateTime();

        // Bước 3: Truy vấn số liệu tài chính từng cơ sở, dòng thu theo phương thức và chi phí theo danh mục
        List<DirectorFinanceHomestayProjection> homestayRows = directorReportRepository.getFinanceByHomestay(
                confirmedFromUtc, confirmedToExclusiveUtc, range.fromDate(), range.toDate(), homestayId, categoryId);
        List<ManagerFinancePaymentMethodProjection> receiptRows = directorReportRepository.getFinanceReceiptsByPaymentMethod(
                confirmedFromUtc, confirmedToExclusiveUtc, homestayId);
        List<ManagerFinanceExpenseCategoryProjection> categoryRows = (homestayId == null && categoryId == null)
                ? directorReportRepository.getFinanceExpensesByCategoryCompanyWide(range.fromDate(), range.toDate())
                : directorReportRepository.getFinanceExpensesByCategoryScoped(
                        range.fromDate(), range.toDate(), homestayId, categoryId);

        // Bước 4: Cộng dồn số liệu toàn công ty trực tiếp từ breakdown cơ sở để đảm bảo đối soát tuyệt đối
        long totalGrossReceipts = 0L;
        long totalDepositReceipts = 0L;
        long totalSettlementReceipts = 0L;
        long totalRefunds = 0L;
        long totalReceiptCount = 0L;
        long totalRefundCount = 0L;
        long totalExpense = 0L;
        long totalExpenseCount = 0L;

        List<HomestayFinanceItem> byHomestay = new ArrayList<>(homestayRows.size());
        for (DirectorFinanceHomestayProjection row : homestayRows) {
            long rowGross = valueOrZero(row.getGrossReceipts());
            long rowDeposit = valueOrZero(row.getDepositReceipts());
            long rowSettlement = valueOrZero(row.getSettlementReceipts());
            long rowRefunds = valueOrZero(row.getRefunds());
            long rowRevenue = rowGross - rowRefunds;
            long rowExpense = valueOrZero(row.getExpense());
            long rowProfit = rowRevenue - rowExpense;

            totalGrossReceipts += rowGross;
            totalDepositReceipts += rowDeposit;
            totalSettlementReceipts += rowSettlement;
            totalRefunds += rowRefunds;
            totalReceiptCount += valueOrZero(row.getReceiptCount());
            totalRefundCount += valueOrZero(row.getRefundCount());
            totalExpense += rowExpense;
            totalExpenseCount += valueOrZero(row.getExpenseCount());

            byHomestay.add(new HomestayFinanceItem(
                    row.getHomestayId(),
                    row.getName(),
                    row.getStatus(),
                    rowGross,
                    rowRefunds,
                    rowRevenue,
                    rowExpense,
                    rowProfit,
                    calcProfitMargin(rowProfit, rowRevenue)
            ));
        }

        long totalRevenue = totalGrossReceipts - totalRefunds;
        long totalProfit = totalRevenue - totalExpense;

        // Bước 5: Chuyển đổi bảng phân tích danh mục chi phí và dòng thu theo phương thức sang DTO
        List<ExpenseCategoryBreakdown> expensesByCategory = new ArrayList<>(categoryRows.size());
        for (ManagerFinanceExpenseCategoryProjection row : categoryRows) {
            expensesByCategory.add(new ExpenseCategoryBreakdown(
                    row.getCategoryId(),
                    row.getCategoryName(),
                    valueOrZero(row.getTotalAmount()),
                    valueOrZero(row.getExpenseCount())
            ));
        }

        List<ReceiptPaymentMethodBreakdown> receiptsByPaymentMethod = new ArrayList<>(receiptRows.size());
        for (ManagerFinancePaymentMethodProjection row : receiptRows) {
            long rowGross = valueOrZero(row.getGrossReceipts());
            long rowRefunds = valueOrZero(row.getRefunds());
            receiptsByPaymentMethod.add(new ReceiptPaymentMethodBreakdown(
                    row.getPaymentMethod(),
                    rowGross,
                    valueOrZero(row.getDepositReceipts()),
                    valueOrZero(row.getSettlementReceipts()),
                    rowRefunds,
                    rowGross - rowRefunds,
                    valueOrZero(row.getReceiptCount()),
                    valueOrZero(row.getRefundCount())
            ));
        }

        return new DirectorReportFinanceResponse(
                range.fromDate(),
                range.toDate(),
                homestayId,
                categoryId,
                totalGrossReceipts,
                totalDepositReceipts,
                totalSettlementReceipts,
                totalRefunds,
                totalRevenue,
                totalExpense,
                totalProfit,
                calcProfitMargin(totalProfit, totalRevenue),
                totalReceiptCount,
                totalRefundCount,
                totalExpenseCount,
                byHomestay,
                expensesByCategory,
                receiptsByPaymentMethod
        );
    }

    /** Kiểm tra homestayId tùy chọn: phải > 0 và tồn tại trong hệ thống. */
    private void validateOptionalHomestayId(Long homestayId) {
        if (homestayId == null) {
            return;
        }
        if (homestayId <= 0L) {
            throw BusinessException.badRequest("INVALID_HOMESTAY_ID", "homestayId phải lớn hơn 0");
        }
        if (!homestayRepository.existsById(homestayId)) {
            throw BusinessException.notFound("HOMESTAY_NOT_FOUND", "Không tìm thấy homestay được yêu cầu");
        }
    }

    /** Kiểm tra categoryId tùy chọn: phải > 0 và tồn tại (nếu có homestayId thì phải thuộc đúng homestay đó). */
    private void validateOptionalCategoryId(Long categoryId, Long homestayId) {
        if (categoryId == null) {
            return;
        }
        if (categoryId <= 0L) {
            throw BusinessException.badRequest("INVALID_CATEGORY_ID", "categoryId phải lớn hơn 0");
        }
        if (homestayId != null) {
            expenseCategoryRepository.findByIdAndHomestayId(categoryId, homestayId)
                    .orElseThrow(() -> BusinessException.notFound(
                            "EXPENSE_CATEGORY_NOT_FOUND",
                            "Không tìm thấy danh mục chi phí thuộc homestay đã chọn"));
        } else if (!expenseCategoryRepository.existsById(categoryId)) {
            throw BusinessException.notFound(
                    "EXPENSE_CATEGORY_NOT_FOUND",
                    "Không tìm thấy danh mục chi phí được yêu cầu");
        }
    }

    /** Tính biên lợi nhuận (%) làm tròn 1 chữ số thập phân (trả 0.0 nếu thực thu <= 0 để tránh chia cho 0 hoặc mẫu âm). */
    private double calcProfitMargin(long profit, long revenue) {
        if (revenue <= 0L) {
            return 0.0;
        }
        return Math.round(((double) profit * 1000.0) / (double) revenue) / 10.0;
    }

    /** Chuẩn hóa kỳ báo cáo: mặc định từ ngày mùng 1 tháng hiện tại đến hôm nay theo giờ Việt Nam. */
    private DateRange resolveDateRange(LocalDate requestedFromDate, LocalDate requestedToDate) {
        LocalDate today = LocalDate.now(BUSINESS_TIME_ZONE);
        LocalDate fromDate = requestedFromDate == null ? today.withDayOfMonth(1) : requestedFromDate;
        LocalDate toDate = requestedToDate == null ? today : requestedToDate;
        if (fromDate.isAfter(toDate)) {
            throw BusinessException.badRequest("INVALID_DATE_RANGE", "Ngày bắt đầu không được sau ngày kết thúc");
        }
        return new DateRange(fromDate, toDate);
    }

    private long valueOrZero(Long value) {
        return value == null ? 0L : value;
    }

    private record DateRange(LocalDate fromDate, LocalDate toDate) {}
}
