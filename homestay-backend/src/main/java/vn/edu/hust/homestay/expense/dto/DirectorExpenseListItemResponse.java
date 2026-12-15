package vn.edu.hust.homestay.expense.dto;

import vn.edu.hust.homestay.expense.entity.Expense;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * Bản ghi khoản chi toàn chuỗi (chỉ đọc) phục vụ màn hình Kiểm toán chi phí của Giám đốc (API-DIR-EXP-01).
 */
public record DirectorExpenseListItemResponse(
        Long id,
        Long homestayId,
        String homestayName,
        String homestayProvince,
        Long categoryId,
        String categoryName,
        Long amount,
        LocalDate expenseDate,
        String description,
        String supplierName,
        Expense.DocumentType documentType,
        String documentNumber,
        LocalDate documentDate,
        String transactionReference,
        Expense.PaymentMethod paymentMethod,
        String proofUrl,
        String status,
        Long createdBy,
        String createdByName,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        LocalDateTime cancelledAt,
        Long cancelledBy,
        String cancelledByName,
        String cancellationReason,
        long auditLogCount
) {
    public static DirectorExpenseListItemResponse from(
            Expense expense,
            String homestayName,
            String homestayProvince,
            String categoryName,
            String createdByName,
            String cancelledByName,
            long auditLogCount
    ) {
        return new DirectorExpenseListItemResponse(
                expense.getId(),
                expense.getHomestayId(),
                homestayName,
                homestayProvince,
                expense.getCategoryId(),
                categoryName,
                expense.getAmount(),
                expense.getExpenseDate(),
                expense.getDescription(),
                expense.getSupplierName(),
                expense.getDocumentType(),
                expense.getDocumentNumber(),
                expense.getDocumentDate(),
                expense.getTransactionReference(),
                expense.getPaymentMethod(),
                expense.getProofUrl(),
                expense.isCancelled() ? "CANCELLED" : "ACTIVE",
                expense.getCreatedBy(),
                createdByName,
                expense.getCreatedAt(),
                expense.getUpdatedAt(),
                expense.getCancelledAt(),
                expense.getCancelledBy(),
                cancelledByName,
                expense.getCancellationReason(),
                auditLogCount
        );
    }
}
