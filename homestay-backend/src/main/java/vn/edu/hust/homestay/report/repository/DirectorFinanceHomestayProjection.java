package vn.edu.hust.homestay.report.repository;

/**
 * Projection tổng hợp dòng thu và chi phí theo từng cơ sở cho API-REPORT-DIR-02.
 */
public interface DirectorFinanceHomestayProjection {
    Long getHomestayId();
    String getName();
    String getStatus();
    Long getGrossReceipts();
    Long getDepositReceipts();
    Long getSettlementReceipts();
    Long getRefunds();
    Long getReceiptCount();
    Long getRefundCount();
    Long getExpense();
    Long getExpenseCount();
}
