package vn.edu.hust.homestay.policy.dto;

/**
 * Payload đầu vào cho API-DIR-POL-02 (PUT /api/v1/director/policies/{group}/{key}).
 * - valueType: tùy chọn; nếu có gửi bắt buộc khớp kiểu dữ liệu bất biến đang khai báo trong DB.
 * - policyValue: giá trị mới cần áp dụng (được kiểm tra kiểu, miền giá trị và ràng buộc chéo trong Service).
 * - description: tùy chọn; nếu null giữ nguyên mô tả hiện hành, nếu có gửi tối đa 255 ký tự.
 */
public record UpdateDirectorPolicyRequest(
        String valueType,
        String policyValue,
        String description
) {}
