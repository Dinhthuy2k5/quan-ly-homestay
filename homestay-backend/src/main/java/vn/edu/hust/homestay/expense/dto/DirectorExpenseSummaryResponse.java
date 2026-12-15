package vn.edu.hust.homestay.expense.dto;

/**
 * Tổng hợp số lượng và số tiền khoản chi hiệu lực / đã hủy toàn chuỗi theo bộ lọc kiểm toán hiện tại.
 */
public record DirectorExpenseSummaryResponse(
        long totalCount,
        long activeCount,
        long cancelledCount,
        long activeAmount,
        long cancelledAmount
) {
}
