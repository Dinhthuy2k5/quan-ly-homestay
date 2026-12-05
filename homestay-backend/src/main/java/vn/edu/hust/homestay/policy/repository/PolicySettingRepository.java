package vn.edu.hust.homestay.policy.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import vn.edu.hust.homestay.policy.entity.PolicySetting;

import java.util.Optional;
import java.util.Collection;
import java.util.List;

public interface PolicySettingRepository extends JpaRepository<PolicySetting, Long> {

    Optional<PolicySetting> findByPolicyGroupAndPolicyKey(String policyGroup, String policyKey);

    List<PolicySetting> findByPolicyGroupAndPolicyKeyIn(String policyGroup, Collection<String> policyKeys);

    /** API-DIR-POL-01: Lấy danh sách chính sách theo một nhóm cụ thể. */
    List<PolicySetting> findByPolicyGroup(String policyGroup);

    /** API-DIR-POL-02: Khóa ghi một bản ghi chính sách theo cặp (policyGroup, policyKey). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PolicySetting p WHERE p.policyGroup = :policyGroup AND p.policyKey = :policyKey")
    Optional<PolicySetting> findByPolicyGroupAndPolicyKeyForUpdate(
            @Param("policyGroup") String policyGroup,
            @Param("policyKey") String policyKey
    );

    /**
     * API-DIR-POL-02: Khóa ghi toàn bộ bản ghi trong một nhóm chính sách (như BOOKING hoặc STAY)
     * để kiểm tra ràng buộc chéo liên key (min_nights <= max_nights, check_out_deadline < check_in_time) an toàn đồng thời.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PolicySetting p WHERE p.policyGroup = :policyGroup ORDER BY p.id ASC")
    List<PolicySetting> findByPolicyGroupForUpdate(@Param("policyGroup") String policyGroup);
}
