package vn.edu.hust.homestay.pricing.dto;

import vn.edu.hust.homestay.pricing.entity.PriceRule;
import vn.edu.hust.homestay.pricing.entity.PriceRuleChangeRequest;

import java.time.Instant;

/**
 * Phản hồi của API-DIR-PRICE-03 (POST /api/v1/director/price-rule-change-requests/{requestId}/approve).
 * Chứa trạng thái yêu cầu sau khi duyệt, thông tin Giám đốc phê duyệt và mã quy tắc giá được áp dụng.
 */
public record DirectorPriceRuleChangeRequestApproveResponse(
        Long requestId,
        PriceRuleChangeRequest.Status status,
        PriceRuleChangeRequest.RequestType requestType,
        Long reviewedBy,
        String reviewedByName,
        Instant reviewedAt,
        Long appliedRuleId,
        PriceRule.Status appliedRuleStatus,
        Long replacedRuleId
) {}
