-- Run once on an existing agro_marketplace_v2 database.
-- Existing active agents are treated as approved. Previously inactive
-- commission agents remain pending because the old schema did not record
-- whether an inactive account had already been approved.
USE agro_marketplace_v2;

ALTER TABLE users
    ADD COLUMN is_approved TINYINT(1) NOT NULL DEFAULT 1 AFTER active_status;

UPDATE users
SET is_approved = 0
WHERE role = 'COMMISSION_AGENT' AND active_status = 0;

CREATE INDEX idx_users_approval_status
    ON users (role, is_approved, active_status);
