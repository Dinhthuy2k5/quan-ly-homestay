-- Migration: Thêm giới hạn số đơn chờ đặt cọc tối đa mỗi khách (BOOKING.max_pending_deposit_bookings)
-- và chỉ mục hỗ trợ đếm nhanh đơn PENDING_DEPOSIT còn hạn giữ chỗ theo customer_id.

SET @idx_exists := (
  SELECT COUNT(*)
  FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'bookings'
    AND INDEX_NAME = 'idx_bookings_customer_status_hold'
);

SET @ddl_idx := IF(
  @idx_exists = 0,
  'CREATE INDEX idx_bookings_customer_status_hold ON bookings (customer_id, status, hold_expires_at)',
  'SELECT ''idx_bookings_customer_status_hold already exists'' AS info'
);
PREPARE stmt_idx FROM @ddl_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;

INSERT INTO policy_settings (policy_group, policy_key, value_type, policy_value, description)
SELECT
  'BOOKING',
  'max_pending_deposit_bookings',
  'INT',
  '3',
  'Số đơn chờ đặt cọc tối đa mỗi khách được giữ cùng lúc'
WHERE NOT EXISTS (
  SELECT 1 FROM policy_settings
  WHERE policy_group = 'BOOKING' AND policy_key = 'max_pending_deposit_bookings'
);
