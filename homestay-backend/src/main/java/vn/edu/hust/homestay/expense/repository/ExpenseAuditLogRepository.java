package vn.edu.hust.homestay.expense.repository;

import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.expense.entity.ExpenseAuditLog;

import java.util.Collection;
import java.util.List;

/** Intentionally exposes insert and read only; application code cannot update or delete audit rows. */
public interface ExpenseAuditLogRepository extends Repository<ExpenseAuditLog, Long> {
    ExpenseAuditLog save(ExpenseAuditLog log);

    List<ExpenseAuditLog> findByExpenseIdOrderByCreatedAtAsc(Long expenseId);

    @Query("SELECT l.expenseId, COUNT(l) FROM ExpenseAuditLog l WHERE l.expenseId IN :expenseIds GROUP BY l.expenseId")
    List<Object[]> countByExpenseIdIn(@Param("expenseIds") Collection<Long> expenseIds);
}
