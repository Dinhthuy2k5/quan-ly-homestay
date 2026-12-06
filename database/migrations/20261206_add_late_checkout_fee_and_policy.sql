SET NAMES utf8mb4;

-- 1. Thêm cột bookings.late_checkout_fee (idempotent)
SET @col_exists := (
    SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'bookings'
      AND COLUMN_NAME = 'late_checkout_fee'
);
SET @sql_add_col := IF(
    @col_exists = 0,
    'ALTER TABLE bookings ADD COLUMN late_checkout_fee BIGINT NOT NULL DEFAULT 0 AFTER room_total_price',
    'SELECT 1'
);
PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Thêm CHECK constraint >= 0 cho late_checkout_fee (idempotent)
SET @chk_exists := (
    SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'bookings'
      AND CONSTRAINT_NAME = 'ck_bookings_late_fee'
);
SET @sql_add_chk := IF(
    @chk_exists = 0,
    'ALTER TABLE bookings ADD CONSTRAINT ck_bookings_late_fee CHECK (late_checkout_fee >= 0)',
    'SELECT 1'
);
PREPARE stmt FROM @sql_add_chk;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Cập nhật view v_booking_balance để cộng late_checkout_fee vào grand_total_price và outstanding_amount
CREATE OR REPLACE VIEW v_booking_balance AS
SELECT b.id AS booking_id, b.homestay_id, b.code, b.status,
       b.room_total_price,
       b.late_checkout_fee,
       COALESCE(s.service_total, 0) AS service_total_price,
       CASE WHEN b.status IN ('CANCELLED','EXPIRED') THEN NULL
            ELSE b.room_total_price + b.late_checkout_fee + COALESCE(s.service_total, 0) END AS grand_total_price,
       COALESCE(p.paid_in, 0)   AS paid_amount,
       COALESCE(p.refunded, 0)  AS refunded_amount,
       CASE WHEN b.status IN ('CANCELLED','EXPIRED') THEN NULL
            ELSE b.room_total_price + b.late_checkout_fee + COALESCE(s.service_total, 0)
                 - (COALESCE(p.paid_in, 0) - COALESCE(p.refunded, 0)) END AS outstanding_amount,
       CASE WHEN b.status = 'CANCELLED'
            THEN COALESCE(b.refund_amount, 0) - COALESCE(p.refunded, 0) END AS refund_pending_amount
FROM bookings b
LEFT JOIN (SELECT booking_id, SUM(total_price) AS service_total
           FROM booking_services WHERE status = 'USED' GROUP BY booking_id) s ON s.booking_id = b.id
LEFT JOIN (SELECT booking_id,
                  SUM(CASE WHEN type IN ('DEPOSIT','PAYMENT') THEN amount ELSE 0 END) AS paid_in,
                  SUM(CASE WHEN type = 'REFUND' THEN amount ELSE 0 END)               AS refunded
           FROM payments WHERE status = 'CONFIRMED' GROUP BY booking_id) p ON p.booking_id = b.id;

-- 4. Chèn chính sách STAY.late_checkout_rules (idempotent)
INSERT INTO policy_settings (policy_group, policy_key, value_type, policy_value, description)
SELECT 'STAY',
       'late_checkout_rules',
       'JSON',
       '[{"max_overdue_minutes":30,"surcharge_percent":0},{"max_overdue_minutes":180,"surcharge_percent":30},{"max_overdue_minutes":360,"surcharge_percent":50},{"max_overdue_minutes":null,"surcharge_percent":100}]',
       'Biểu gợi ý phụ thu trả phòng muộn (% giá đêm cuối) theo số phút trễ sau hạn trả phòng'
WHERE NOT EXISTS (
    SELECT 1 FROM policy_settings
    WHERE policy_group = 'STAY' AND policy_key = 'late_checkout_rules'
);
