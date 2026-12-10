package vn.edu.hust.homestay.auth.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import vn.edu.hust.homestay.auth.entity.PasswordResetToken;

import java.time.LocalDateTime;
import java.util.Optional;

/**
 * Repository truy xuất dữ liệu bảng `password_reset_tokens`.
 * Ngày thực hiện: 18/10/2026
 */
@Repository
public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {

    Optional<PasswordResetToken> findByTokenHash(String tokenHash);

    /** Vô hiệu hóa toàn bộ mã đặt lại mật khẩu chưa dùng khi Admin cấp lại mật khẩu trực tiếp. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("UPDATE PasswordResetToken t SET t.usedAt = :now WHERE t.userId = :userId AND t.usedAt IS NULL")
    void invalidateAllUnusedByUserId(@Param("userId") Long userId, @Param("now") LocalDateTime now);
}
