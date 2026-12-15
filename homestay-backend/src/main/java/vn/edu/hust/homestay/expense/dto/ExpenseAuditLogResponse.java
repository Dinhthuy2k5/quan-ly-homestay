package vn.edu.hust.homestay.expense.dto;

import com.fasterxml.jackson.annotation.JsonRawValue;
import vn.edu.hust.homestay.expense.entity.ExpenseAuditLog;

import java.time.LocalDateTime;

public record ExpenseAuditLogResponse(
        Long id,
        Long expenseId,
        Long actorId,
        String actorName,
        ExpenseAuditLog.Action action,
        String reason,
        @JsonRawValue String beforeData,
        @JsonRawValue String afterData,
        LocalDateTime createdAt
) {
    public static ExpenseAuditLogResponse from(ExpenseAuditLog log) {
        return from(log, null);
    }

    public static ExpenseAuditLogResponse from(ExpenseAuditLog log, String actorName) {
        return new ExpenseAuditLogResponse(
                log.getId(),
                log.getExpenseId(),
                log.getActorId(),
                actorName,
                log.getAction(),
                log.getReason(),
                log.getBeforeData(),
                log.getAfterData(),
                log.getCreatedAt()
        );
    }
}
