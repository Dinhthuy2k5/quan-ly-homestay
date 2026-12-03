SET NAMES utf8mb4;

INSERT INTO policy_settings (policy_group, policy_key, value_type, policy_value, description)
SELECT 'CANCELLATION', 'refund_processing_days', 'INT', '3',
       'Thời hạn xử lý hoàn tiền cọc cho khách sau khi xác nhận hủy đơn (ngày làm việc)'
WHERE NOT EXISTS (
    SELECT 1 FROM policy_settings
    WHERE policy_group = 'CANCELLATION' AND policy_key = 'refund_processing_days'
);
