package vn.edu.hust.homestay.pricing.dto;

import vn.edu.hust.homestay.pricing.entity.PriceRuleChangeRequest;

import java.time.Instant;

/**
 * Phản hồi của API-DIR-PRICE-04 (POST /api/v1/director/price-rule-change-requests/{requestId}/reject).
 * Ghi nhận trạng thái REJECTED, Giám đốc xử lý, thời điểm và lý do từ chối (không thay đổi price_rules).
 */
public record DirectorPriceRuleChangeRequestRejectResponse(
        Long requestId,
        PriceRuleChangeRequest.Status status,
        PriceRuleChangeRequest.RequestType requestType,
        Long reviewedBy,
        String reviewedByName,
        Instant reviewedAt,
        String rejectionReason
) {}
