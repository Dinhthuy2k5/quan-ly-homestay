package vn.edu.hust.homestay.expense.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.expense.entity.Expense;

import java.time.LocalDate;

public interface ExpenseRepository extends JpaRepository<Expense, Long>, JpaSpecificationExecutor<Expense> {
    boolean existsByCategoryIdAndHomestayId(Long categoryId, Long homestayId);

    /**
     * API-DIR-EXP-02: Tổng hợp số lượng và tổng tiền khoản chi hiệu lực / đã hủy toàn chuỗi
     * theo phạm vi lọc (cơ sở, danh mục, khoảng ngày chi).
     */
    @Query(value = """
            SELECT COUNT(*) AS totalCount,
                   COALESCE(SUM(CASE WHEN e.cancelled_at IS NULL THEN 1 ELSE 0 END), 0) AS activeCount,
                   COALESCE(SUM(CASE WHEN e.cancelled_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS cancelledCount,
                   COALESCE(SUM(CASE WHEN e.cancelled_at IS NULL THEN e.amount ELSE 0 END), 0) AS activeAmount,
                   COALESCE(SUM(CASE WHEN e.cancelled_at IS NOT NULL THEN e.amount ELSE 0 END), 0) AS cancelledAmount
            FROM expenses e
            WHERE (:homestayId IS NULL OR e.homestay_id = :homestayId)
              AND (:categoryId IS NULL OR e.category_id = :categoryId)
              AND (:fromDate IS NULL OR e.expense_date >= :fromDate)
              AND (:toDate IS NULL OR e.expense_date <= :toDate)
            """, nativeQuery = true)
    DirectorExpenseSummaryProjection summarizeForDirector(
            @Param("homestayId") Long homestayId,
            @Param("categoryId") Long categoryId,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );
}
