package vn.edu.hust.homestay.report.dto;

import java.time.LocalDate;
import java.util.List;

/**
 * Dữ liệu trả về cho API-REPORT-DIR-02 (Báo cáo tài chính toàn công ty theo kỳ).
 * Tất cả giá trị tiền tệ tính theo đơn vị VND (số nguyên), đồng bộ nguyên tắc thực thu/thực chi
 * (cash-basis) với API-REPORT-MGR-02.
 */
public record DirectorReportFinanceResponse(
        // Khoảng ngày báo cáo thực tế đã áp dụng (theo giờ Việt Nam Asia/Ho_Chi_Minh)
        LocalDate fromDate,
        LocalDate toDate,
        // Bộ lọc đang áp dụng (null nếu không lọc)
        Long homestayId,
        Long categoryId,

        // --- NHÓM CHỈ SỐ DÒNG THU (bảng payments có status = CONFIRMED) ---
        long grossReceipts,       // Tổng tiền thu gộp = depositReceipts + settlementReceipts
        long depositReceipts,     // Tổng tiền đặt cọc đã xác nhận (type = DEPOSIT)
        long settlementReceipts,  // Tổng tiền thanh toán trả phòng / bổ sung đã xác nhận (type = PAYMENT)
        long refunds,             // Tổng tiền đã hoàn trả cho khách (type = REFUND)
        long revenue,             // Tiền thực thu ròng = grossReceipts - refunds

        // --- NHÓM CHỈ SỐ CHI PHÍ & LỢI NHUẬN ---
        long expense,                // Tổng chi phí vận hành còn hiệu lực (expenses.cancelled_at IS NULL)
        long profit,                 // Lợi nhuận ròng = revenue - expense (có thể âm nếu chi > thu)
        double profitMarginPercent,  // Biên lợi nhuận (%) = profit / revenue * 100 (0.0 nếu revenue <= 0)

        // --- SỐ LƯỢNG GIAO DỊCH / KHOẢN CHI TRONG KỲ ---
        long receiptCount,        // Tổng số lượt giao dịch thu (DEPOSIT + PAYMENT)
        long refundCount,         // Tổng số lượt giao dịch hoàn tiền (REFUND)
        long expenseCount,        // Tổng số khoản chi phí hiệu lực

        // --- CÁC BẢNG PHÂN TÍCH CHI TIẾT ---
        List<HomestayFinanceItem> byHomestay,                        // Tài chính theo từng cơ sở
        List<ExpenseCategoryBreakdown> expensesByCategory,           // Chi phí theo danh mục
        List<ReceiptPaymentMethodBreakdown> receiptsByPaymentMethod  // Dòng thu theo phương thức thanh toán
) {
    /** Tổng hợp tài chính trong kỳ của một cơ sở homestay. */
    public record HomestayFinanceItem(
            Long homestayId,             // Mã homestay
            String name,                 // Tên cơ sở homestay
            String status,               // Trạng thái cơ sở: ACTIVE hoặc INACTIVE
            long grossReceipts,          // Tổng tiền thu gộp của cơ sở
            long refunds,                // Tổng tiền hoàn trả của cơ sở
            long revenue,                // Tiền thực thu ròng của cơ sở
            long expense,                // Tổng chi phí vận hành của cơ sở
            long profit,                 // Lợi nhuận ròng của cơ sở
            double profitMarginPercent   // Biên lợi nhuận (%) của cơ sở
    ) {}

    /**
     * Tổng hợp chi phí theo danh mục.
     * - Khi xem toàn công ty (homestayId = null và categoryId = null): gom theo tên danh mục chuẩn hóa, categoryId = null.
     * - Khi lọc 1 homestayId hoặc 1 categoryId cụ thể: trả đúng categoryId của danh mục thuộc cơ sở đó.
     */
    public record ExpenseCategoryBreakdown(
            Long categoryId,      // Mã danh mục (null khi gộp theo tên toàn công ty)
            String categoryName,  // Tên danh mục chi phí
            long totalAmount,     // Tổng tiền chi trong kỳ
            long expenseCount     // Số khoản chi thuộc danh mục
    ) {}

    /** Tổng hợp dòng thu & hoàn tiền theo phương thức thanh toán (CASH, BANK_TRANSFER, VNPAY). */
    public record ReceiptPaymentMethodBreakdown(
            String paymentMethod,    // Mã phương thức thu
            long grossReceipts,      // Tổng tiền thu gộp
            long depositReceipts,    // Tiền đặt cọc
            long settlementReceipts, // Tiền thanh toán trả phòng / bổ sung
            long refunds,            // Tiền đã hoàn trả
            long netRevenue,         // Thực thu ròng = grossReceipts - refunds
            long receiptCount,       // Số giao dịch thu
            long refundCount         // Số giao dịch hoàn tiền
    ) {}
}
