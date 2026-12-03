package vn.edu.hust.homestay.policy.dto;

import java.time.Instant;

/**
 * DTO phản hồi một mục chính sách toàn công ty cho API-DIR-POL-01 (GET /api/v1/director/policies).
 * Giữ đầy đủ các trường chuẩn thiết kế (policyGroup, policyKey, valueType, policyValue, description)
 * kèm mốc thời gian cập nhật gần nhất (updatedAt chuẩn ISO-8601 UTC).
 */
public record DirectorPolicySettingResponse(
        Long id,
        String policyGroup,
        String policyKey,
        String valueType,
        String policyValue,
        String description,
        Instant updatedAt
) {}
