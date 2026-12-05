package vn.edu.hust.homestay.report.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.booking.entity.Booking.BookingStatus;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.homestay.entity.Homestay.HomestayStatus;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;
import vn.edu.hust.homestay.report.dto.DirectorReportOverviewResponse;
import vn.edu.hust.homestay.report.dto.DirectorReportOverviewResponse.HomestayOverviewItem;
import vn.edu.hust.homestay.report.repository.DirectorOverviewHomestayProjection;
import vn.edu.hust.homestay.report.repository.DirectorReportRepository;

import java.time.LocalDate;
import java.time.ZoneId;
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

    public DirectorReportService(
            DirectorReportRepository directorReportRepository,
            HomestayRepository homestayRepository
    ) {
        this.directorReportRepository = directorReportRepository;
        this.homestayRepository = homestayRepository;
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
