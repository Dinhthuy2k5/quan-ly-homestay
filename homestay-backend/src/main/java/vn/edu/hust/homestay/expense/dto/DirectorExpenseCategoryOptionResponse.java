package vn.edu.hust.homestay.expense.dto;

/**
 * Tùy chọn danh mục chi phí phục vụ bộ lọc của Giám đốc (kèm tên cơ sở khi xem toàn chuỗi).
 */
public record DirectorExpenseCategoryOptionResponse(
        Long id,
        Long homestayId,
        String homestayName,
        String name
) {
}
