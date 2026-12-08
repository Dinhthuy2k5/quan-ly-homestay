SET NAMES utf8mb4;

-- Migration: Chuyển cột tiện nghi (amenities) từ bảng rooms lên bảng room_types
-- để mọi phòng thuộc cùng một loại phòng dùng chung bộ tiện nghi thống nhất.

-- 1. Thêm cột room_types.amenities nếu chưa tồn tại
SET @rt_col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'room_types'
    AND COLUMN_NAME = 'amenities'
);
SET @ddl_add_rt := IF(
  @rt_col_exists = 0,
  'ALTER TABLE room_types ADD COLUMN amenities JSON NULL AFTER description',
  'SELECT ''room_types.amenities already exists'' AS info'
);
PREPARE stmt_add_rt FROM @ddl_add_rt;
EXECUTE stmt_add_rt;
DEALLOCATE PREPARE stmt_add_rt;

-- 2. Đồng bộ dữ liệu tiện nghi chuẩn cho các loại phòng hiện có (nếu đang NULL)
UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Điều hòa', 'Nước nóng', 'Máy sấy tóc', 'Ấm siêu tốc')
WHERE id = 1 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Điều hòa', 'Nước nóng', 'Ban công', 'Bồn tắm', 'Smart TV', 'Tủ lạnh', 'Máy sấy tóc')
WHERE id = 2 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Điều hòa', 'Nước nóng', 'Tủ lạnh', 'Bếp nấu riêng', 'Smart TV', 'Tủ quần áo', 'Ấm siêu tốc', 'Bàn làm việc', 'Máy sấy tóc')
WHERE id = 3 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Nước nóng', 'Ấm siêu tốc', 'Máy sấy tóc')
WHERE id = 4 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Điều hòa', 'Nước nóng', 'Ban công', 'Smart TV')
WHERE id = 5 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Máy sưởi', 'Nước nóng', 'Ấm siêu tốc')
WHERE id = 6 AND amenities IS NULL;

UPDATE room_types
SET amenities = JSON_ARRAY('Wifi', 'Máy sưởi', 'Nước nóng', 'Ban công', 'Bồn tắm', 'Smart TV')
WHERE id = 7 AND amenities IS NULL;

-- Với các loại phòng khác (nếu có) vẫn NULL và cột rooms.amenities còn tồn tại, kế thừa từ phòng đầu tiên có amenities
SET @r_col_exists := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'rooms'
    AND COLUMN_NAME = 'amenities'
);
SET @sql_backfill := IF(
  @r_col_exists > 0,
  'UPDATE room_types rt SET rt.amenities = COALESCE(rt.amenities, (SELECT r.amenities FROM rooms r WHERE r.room_type_id = rt.id AND r.amenities IS NOT NULL ORDER BY r.id ASC LIMIT 1), JSON_ARRAY()) WHERE rt.amenities IS NULL',
  'UPDATE room_types SET amenities = JSON_ARRAY() WHERE amenities IS NULL'
);
PREPARE stmt_backfill FROM @sql_backfill;
EXECUTE stmt_backfill;
DEALLOCATE PREPARE stmt_backfill;

-- 3. Xóa cột rooms.amenities nếu còn tồn tại
SET @ddl_drop_r := IF(
  @r_col_exists > 0,
  'ALTER TABLE rooms DROP COLUMN amenities',
  'SELECT ''rooms.amenities already dropped'' AS info'
);
PREPARE stmt_drop_r FROM @ddl_drop_r;
EXECUTE stmt_drop_r;
DEALLOCATE PREPARE stmt_drop_r;
