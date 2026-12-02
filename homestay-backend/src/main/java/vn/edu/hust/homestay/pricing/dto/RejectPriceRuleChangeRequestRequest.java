 package vn.edu.hust.homestay.pricing.dto;

/**
 * Payload đầu vào cho API-DIR-PRICE-04 (POST /api/v1/director/price-rule-change-requests/{requestId}/reject).
 * Lý do từ chối được kiểm tra nghiệp vụ trong Service để trả đúng mã lỗi REJECTION_REASON_REQUIRED theo đặc tả.
 */
public record RejectPriceRuleChangeRequestRequest(
        String reason
) {}
