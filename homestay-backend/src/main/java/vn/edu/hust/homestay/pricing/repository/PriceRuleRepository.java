package vn.edu.hust.homestay.pricing.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.hust.homestay.pricing.entity.PriceRule;
import vn.edu.hust.homestay.pricing.entity.PriceRule.RuleType;

import java.time.LocalDate;
import java.util.Optional;
import java.util.Collection;
import java.util.List;

/**
 * Repository truy vấn bảng 'price_rules'.
 * Ngày thực hiện: 17/10/2026
 */
@Repository
public interface PriceRuleRepository extends JpaRepository<PriceRule, Long> {

    /** Khóa ghi 1 bản ghi quy tắc giá mục tiêu trong transaction phê duyệt UPDATE / DEACTIVATE. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT rule FROM PriceRule rule WHERE rule.id = :id")
    Optional<PriceRule> findByIdForUpdate(@Param("id") Long id);

    /** Khóa ghi quy tắc giá cơ bản (BASE) đang ACTIVE của 1 phòng để tắt trước khi tạo BASE thay thế. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        SELECT rule FROM PriceRule rule
        WHERE rule.roomId = :roomId
          AND rule.ruleType = :ruleType
          AND rule.status = :status
        """)
    Optional<PriceRule> findByRoomIdAndRuleTypeAndStatusForUpdate(
            @Param("roomId") Long roomId,
            @Param("ruleType") RuleType ruleType,
            @Param("status") PriceRule.Status status
    );

    /** Lấy danh sách quy tắc giá của 1 homestay theo loại và trạng thái (dùng kiểm tra chồng lấn ADJUSTMENT). */
    List<PriceRule> findByHomestayIdAndRuleTypeAndStatus(
            Long homestayId,
            RuleType ruleType,
            PriceRule.Status status
    );

    /**
     * Tìm giá BASE đang áp dụng của một phòng cụ thể.
     * Mỗi phòng chỉ có tối đa 1 dòng BASE ACTIVE theo unique constraint uq_price_base_room.
     */
    Optional<PriceRule> findByRoomIdAndRuleTypeAndStatus(Long roomId, RuleType ruleType, PriceRule.Status status);

    /** Nạp batch toàn bộ quy tắc giá theo danh sách cơ sở và trạng thái (phục vụ đối chiếu API-DIR-PRICE-01). */
    List<PriceRule> findByHomestayIdInAndStatus(Collection<Long> homestayIds, PriceRule.Status status);

    /** API-PUB-03: lấy giá BASE của các phòng trong trang cùng điều chỉnh toàn cơ sở/phòng cụ thể. */
    @Query("""
        SELECT rule FROM PriceRule rule
        WHERE rule.homestayId IN :homestayIds
          AND rule.status = :status
          AND (
                (rule.ruleType = :baseType AND rule.roomId IN :roomIds)
                OR (rule.ruleType = :adjustmentType AND (rule.roomId IS NULL OR rule.roomId IN :roomIds))
          )
        ORDER BY rule.priority DESC, rule.id ASC
        """)
    List<PriceRule> findActiveQuoteRules(
            @Param("homestayIds") Collection<Long> homestayIds,
            @Param("roomIds") Collection<Long> roomIds,
            @Param("status") PriceRule.Status status,
            @Param("baseType") RuleType baseType,
            @Param("adjustmentType") RuleType adjustmentType
    );

    /** API-PRICE-02: list approved rules inside the Manager's homestay with optional filters. */
    @Query("""
        SELECT rule FROM PriceRule rule
        WHERE rule.homestayId = :homestayId
          AND (:roomId IS NULL OR rule.roomId = :roomId
               OR (rule.ruleType = :adjustmentType AND rule.roomId IS NULL))
          AND (:ruleType IS NULL OR rule.ruleType = :ruleType)
          AND (:status IS NULL OR rule.status = :status)
          AND (:fromDate IS NULL OR rule.endDate IS NULL OR rule.endDate >= :fromDate)
          AND (:toDate IS NULL OR rule.startDate IS NULL OR rule.startDate <= :toDate)
        ORDER BY rule.ruleType ASC, rule.priority DESC, rule.name ASC, rule.id ASC
        """)
    Page<PriceRule> findManagerPriceRules(
            @Param("homestayId") Long homestayId,
            @Param("roomId") Long roomId,
            @Param("adjustmentType") RuleType adjustmentType,
            @Param("ruleType") RuleType ruleType,
            @Param("status") PriceRule.Status status,
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate,
            Pageable pageable
    );

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
            UPDATE PriceRule rule
            SET rule.status = :expiredStatus
            WHERE rule.status <> :expiredStatus
              AND rule.endDate IS NOT NULL
              AND rule.endDate < :today
            """)
    int expireEndedRules(
            @Param("expiredStatus") PriceRule.Status expiredStatus,
            @Param("today") LocalDate today
    );
}
