package vn.edu.hust.homestay.expense.repository;

/**
 * Projection cho câu truy vấn tổng hợp kiểm toán chi phí toàn chuỗi của Giám đốc (API-DIR-EXP-02).
 */
public interface DirectorExpenseSummaryProjection {
    Long getTotalCount();
    Long getActiveCount();
    Long getCancelledCount();
    Long getActiveAmount();
    Long getCancelledAmount();
}
