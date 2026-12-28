-- Refunds of a period. order_id and amount are there so the payments themselves are not opened.
CREATE INDEX idx_payments_status_created ON payments (status, created_at, order_id, amount) INVISIBLE;
