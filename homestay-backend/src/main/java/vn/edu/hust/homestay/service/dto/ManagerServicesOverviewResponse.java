package vn.edu.hust.homestay.service.dto;

/**
 * Thống kê tổng quan danh mục dịch vụ toàn cơ sở cho Manager (không phụ thuộc phân trang/bộ lọc hiện tại).
 */
public record ManagerServicesOverviewResponse(
        long totalServices,
        long activeServices,
        long inactiveServices,
        long categoryCount,
        long servicesWithMedia
) {
}
