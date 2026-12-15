package vn.edu.hust.homestay.expense.service;

import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.hust.homestay.auth.entity.User;
import vn.edu.hust.homestay.auth.repository.UserRepository;
import vn.edu.hust.homestay.common.exception.BusinessException;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseCategoryOptionResponse;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseListItemResponse;
import vn.edu.hust.homestay.expense.dto.DirectorExpenseSummaryResponse;
import vn.edu.hust.homestay.expense.dto.ExpenseAuditLogResponse;
import vn.edu.hust.homestay.expense.entity.Expense;
import vn.edu.hust.homestay.expense.entity.ExpenseAuditLog;
import vn.edu.hust.homestay.expense.entity.ExpenseCategory;
import vn.edu.hust.homestay.expense.repository.DirectorExpenseSummaryProjection;
import vn.edu.hust.homestay.expense.repository.ExpenseAuditLogRepository;
import vn.edu.hust.homestay.expense.repository.ExpenseCategoryRepository;
import vn.edu.hust.homestay.expense.repository.ExpenseRepository;
import vn.edu.hust.homestay.homestay.entity.Homestay;
import vn.edu.hust.homestay.homestay.repository.HomestayRepository;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Nghiệp vụ kiểm toán chi phí toàn chuỗi (chỉ đọc) cho Giám đốc.
 * Hỗ trợ tra cứu đa tiêu chí, tổng hợp hiệu lực / đã hủy và xem lịch sử audit log đầy đủ.
 */
@Service
@Transactional(readOnly = true)
public class DirectorExpenseAuditService {

    public enum ExpenseStatusFilter {
        ALL,
        ACTIVE,
        CANCELLED
    }

    private final ExpenseRepository expenseRepository;
    private final ExpenseCategoryRepository categoryRepository;
    private final ExpenseAuditLogRepository auditLogRepository;
    private final HomestayRepository homestayRepository;
    private final UserRepository userRepository;

    public DirectorExpenseAuditService(
            ExpenseRepository expenseRepository,
            ExpenseCategoryRepository categoryRepository,
            ExpenseAuditLogRepository auditLogRepository,
            HomestayRepository homestayRepository,
            UserRepository userRepository
    ) {
        this.expenseRepository = expenseRepository;
        this.categoryRepository = categoryRepository;
        this.auditLogRepository = auditLogRepository;
        this.homestayRepository = homestayRepository;
        this.userRepository = userRepository;
    }

    /**
     * API-DIR-EXP-01: Danh sách khoản chi toàn chuỗi (chỉ đọc) hỗ trợ lọc cơ sở, danh mục, trạng thái
     * và khoảng ngày chi.
     */
    public Page<DirectorExpenseListItemResponse> listExpenses(
            Long homestayId,
            Long categoryId,
            ExpenseStatusFilter statusFilter,
            LocalDate fromDate,
            LocalDate toDate,
            Pageable pageable
    ) {
        validateFilters(homestayId, categoryId, fromDate, toDate);
        ExpenseStatusFilter effectiveStatus = statusFilter == null ? ExpenseStatusFilter.ALL : statusFilter;

        Specification<Expense> spec = (root, query, builder) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (homestayId != null) {
                predicates.add(builder.equal(root.get("homestayId"), homestayId));
            }
            if (categoryId != null) {
                predicates.add(builder.equal(root.get("categoryId"), categoryId));
            }
            if (effectiveStatus == ExpenseStatusFilter.ACTIVE) {
                predicates.add(builder.isNull(root.get("cancelledAt")));
            } else if (effectiveStatus == ExpenseStatusFilter.CANCELLED) {
                predicates.add(builder.isNotNull(root.get("cancelledAt")));
            }
            if (fromDate != null) {
                predicates.add(builder.greaterThanOrEqualTo(root.get("expenseDate"), fromDate));
            }
            if (toDate != null) {
                predicates.add(builder.lessThanOrEqualTo(root.get("expenseDate"), toDate));
            }
            return builder.and(predicates.toArray(Predicate[]::new));
        };

        Page<Expense> page = expenseRepository.findAll(spec, pageable);
        List<Expense> rows = page.getContent();
        if (rows.isEmpty()) {
            return page.map(e -> null);
        }

        // Nạp batch homestay, category, user (người tạo & người hủy) và số lượng audit log (chống N+1)
        Set<Long> homestayIds = rows.stream().map(Expense::getHomestayId).collect(Collectors.toSet());
        Map<Long, Homestay> homestayMap = homestayRepository.findAllById(homestayIds).stream()
                .collect(Collectors.toMap(Homestay::getId, h -> h));

        Set<Long> categoryIds = rows.stream().map(Expense::getCategoryId).collect(Collectors.toSet());
        Map<Long, String> categoryMap = categoryRepository.findAllById(categoryIds).stream()
                .collect(Collectors.toMap(ExpenseCategory::getId, ExpenseCategory::getName));

        Set<Long> userIds = new HashSet<>();
        for (Expense expense : rows) {
            if (expense.getCreatedBy() != null) userIds.add(expense.getCreatedBy());
            if (expense.getCancelledBy() != null) userIds.add(expense.getCancelledBy());
        }
        Map<Long, String> userNames = userIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(userIds).stream()
                        .collect(Collectors.toMap(User::getId, User::getFullName));

        List<Long> expenseIds = rows.stream().map(Expense::getId).toList();
        Map<Long, Long> auditCountMap = new HashMap<>();
        for (Object[] tuple : auditLogRepository.countByExpenseIdIn(expenseIds)) {
            if (tuple != null && tuple.length >= 2 && tuple[0] != null && tuple[1] != null) {
                auditCountMap.put(((Number) tuple[0]).longValue(), ((Number) tuple[1]).longValue());
            }
        }

        return page.map(expense -> {
            Homestay homestay = homestayMap.get(expense.getHomestayId());
            String homestayName = homestay != null ? homestay.getName() : ("Cơ sở #" + expense.getHomestayId());
            String homestayProvince = homestay != null ? homestay.getProvince() : null;
            String categoryName = categoryMap.getOrDefault(expense.getCategoryId(), "Khác");
            String createdByName = expense.getCreatedBy() == null
                    ? null
                    : userNames.getOrDefault(expense.getCreatedBy(), "Tài khoản #" + expense.getCreatedBy());
            String cancelledByName = expense.getCancelledBy() == null
                    ? null
                    : userNames.getOrDefault(expense.getCancelledBy(), "Tài khoản #" + expense.getCancelledBy());
            long auditCount = auditCountMap.getOrDefault(expense.getId(), 0L);

            return DirectorExpenseListItemResponse.from(
                    expense,
                    homestayName,
                    homestayProvince,
                    categoryName,
                    createdByName,
                    cancelledByName,
                    auditCount
            );
        });
    }

    /**
     * API-DIR-EXP-02: Tổng hợp số lượng và tổng tiền khoản chi hiệu lực / đã hủy theo phạm vi lọc hiện tại
     * (không lọc theo status để Giám đốc luôn thấy đối chiếu Hiệu lực vs Đã hủy cùng lúc).
     */
    public DirectorExpenseSummaryResponse getExpensesSummary(
            Long homestayId,
            Long categoryId,
            LocalDate fromDate,
            LocalDate toDate
    ) {
        validateFilters(homestayId, categoryId, fromDate, toDate);
        DirectorExpenseSummaryProjection row = expenseRepository.summarizeForDirector(
                homestayId, categoryId, fromDate, toDate
        );
        if (row == null) {
            return new DirectorExpenseSummaryResponse(0L, 0L, 0L, 0L, 0L);
        }
        return new DirectorExpenseSummaryResponse(
                valueOrZero(row.getTotalCount()),
                valueOrZero(row.getActiveCount()),
                valueOrZero(row.getCancelledCount()),
                valueOrZero(row.getActiveAmount()),
                valueOrZero(row.getCancelledAmount())
        );
    }

    /**
     * API-DIR-EXP-03: Lấy danh sách danh mục chi phí theo cơ sở (hoặc toàn chuỗi) phục vụ dropdown lọc kiểm toán.
     */
    public List<DirectorExpenseCategoryOptionResponse> getExpenseCategories(Long homestayId) {
        if (homestayId != null) {
            if (homestayId <= 0) {
                throw BusinessException.badRequest("INVALID_HOMESTAY_ID", "homestayId phải lớn hơn 0");
            }
            Homestay homestay = homestayRepository.findById(homestayId)
                    .orElseThrow(() -> BusinessException.notFound("HOMESTAY_NOT_FOUND", "Không tìm thấy homestay được yêu cầu"));
            return categoryRepository.findByHomestayIdOrderByNameAsc(homestayId).stream()
                    .map(cat -> new DirectorExpenseCategoryOptionResponse(
                            cat.getId(),
                            cat.getHomestayId(),
                            homestay.getName(),
                            cat.getName()
                    ))
                    .toList();
        }

        List<ExpenseCategory> allCategories = categoryRepository.findAll();
        if (allCategories.isEmpty()) {
            return List.of();
        }
        Set<Long> hsIds = allCategories.stream().map(ExpenseCategory::getHomestayId).collect(Collectors.toSet());
        Map<Long, String> hsNames = homestayRepository.findAllById(hsIds).stream()
                .collect(Collectors.toMap(Homestay::getId, Homestay::getName));

        return allCategories.stream()
                .map(cat -> new DirectorExpenseCategoryOptionResponse(
                        cat.getId(),
                        cat.getHomestayId(),
                        hsNames.getOrDefault(cat.getHomestayId(), "Cơ sở #" + cat.getHomestayId()),
                        cat.getName()
                ))
                .sorted(Comparator.comparing(DirectorExpenseCategoryOptionResponse::homestayName, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(DirectorExpenseCategoryOptionResponse::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /**
     * API-DIR-EXP-AUDIT-01: Xem lịch sử tạo / chỉnh sửa / hủy (append-only audit log) của một khoản chi bất kỳ.
     */
    public List<ExpenseAuditLogResponse> getExpenseHistory(Long expenseId) {
        if (expenseId == null || expenseId <= 0) {
            throw BusinessException.badRequest("VALIDATION_ERROR", "expenseId không hợp lệ");
        }
        if (!expenseRepository.existsById(expenseId)) {
            throw BusinessException.notFound("EXPENSE_NOT_FOUND", "Không tìm thấy khoản chi");
        }

        List<ExpenseAuditLog> logs = auditLogRepository.findByExpenseIdOrderByCreatedAtAsc(expenseId);
        Set<Long> actorIds = logs.stream()
                .map(ExpenseAuditLog::getActorId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> actorNames = actorIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(actorIds).stream()
                        .collect(Collectors.toMap(User::getId, User::getFullName));

        return logs.stream()
                .map(log -> ExpenseAuditLogResponse.from(
                        log,
                        log.getActorId() == null
                                ? null
                                : actorNames.getOrDefault(log.getActorId(), "Tài khoản #" + log.getActorId())
                ))
                .toList();
    }

    private void validateFilters(Long homestayId, Long categoryId, LocalDate fromDate, LocalDate toDate) {
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw BusinessException.badRequest("INVALID_DATE_RANGE", "Ngày bắt đầu không được sau ngày kết thúc");
        }
        if (homestayId != null) {
            if (homestayId <= 0) {
                throw BusinessException.badRequest("INVALID_HOMESTAY_ID", "homestayId phải lớn hơn 0");
            }
            if (!homestayRepository.existsById(homestayId)) {
                throw BusinessException.notFound("HOMESTAY_NOT_FOUND", "Không tìm thấy homestay được yêu cầu");
            }
        }
        if (categoryId != null) {
            if (categoryId <= 0) {
                throw BusinessException.badRequest("INVALID_CATEGORY_ID", "categoryId phải lớn hơn 0");
            }
            ExpenseCategory category = categoryRepository.findById(categoryId)
                    .orElseThrow(() -> BusinessException.notFound(
                            "EXPENSE_CATEGORY_NOT_FOUND", "Không tìm thấy danh mục chi phí được yêu cầu"
                    ));
            if (homestayId != null && !Objects.equals(category.getHomestayId(), homestayId)) {
                throw BusinessException.notFound(
                        "EXPENSE_CATEGORY_NOT_FOUND", "Danh mục chi phí không thuộc homestay đã chọn"
                );
            }
        }
    }

    private long valueOrZero(Long value) {
        return value == null ? 0L : value;
    }
}
