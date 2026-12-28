-- The platform admin can suspend a store (use case UC13).
ALTER TABLE stores
  ADD COLUMN status ENUM('active','suspended') NOT NULL DEFAULT 'active' AFTER currency;
