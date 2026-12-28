-- Who changed what, with the old and the new value. Filled by triggers, so no code path can skip it,
-- and the application account can read it but not write it.
--
-- The application sets these session variables at the start of every transaction (connections are reused):
--   SET @app_user_id = 17, @app_role = 'merchant';
-- A change made without them is still recorded, with a NULL user and the database account.
CREATE TABLE audit_log (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  changed_at    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actor_user_id BIGINT UNSIGNED NULL,                -- no foreign key: the log outlives what it describes
  actor_role    VARCHAR(20)     NULL,
  db_account    VARCHAR(288)    NOT NULL,
  tenant_id     INT UNSIGNED    NULL,
  store_id      INT UNSIGNED    NULL,
  table_name    VARCHAR(64)     NOT NULL,
  row_id        BIGINT UNSIGNED NOT NULL,
  old_values    JSON            NOT NULL,
  new_values    JSON            NOT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_row (table_name, row_id, id),
  KEY idx_audit_tenant (tenant_id, id)
) ENGINE=InnoDB;

DELIMITER $$

-- Stock taken by a customer's checkout is already recorded in order_items, so it is not repeated here.
CREATE TRIGGER trg_products_audit AFTER UPDATE ON products FOR EACH ROW
BEGIN
  IF NOT (OLD.price <=> NEW.price AND OLD.title <=> NEW.title AND OLD.category <=> NEW.category
          AND OLD.is_active <=> NEW.is_active)
     OR (OLD.stock_qty <> NEW.stock_qty AND NOT (@app_role <=> 'customer')) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.store_id, 'products', NEW.id,
      JSON_OBJECT('price', OLD.price, 'title', OLD.title, 'category', OLD.category, 'is_active', OLD.is_active, 'stock_qty', OLD.stock_qty),
      JSON_OBJECT('price', NEW.price, 'title', NEW.title, 'category', NEW.category, 'is_active', NEW.is_active, 'stock_qty', NEW.stock_qty));
  END IF;
END$$

CREATE TRIGGER trg_stores_audit AFTER UPDATE ON stores FOR EACH ROW
BEGIN
  IF NOT (OLD.status <=> NEW.status AND OLD.name <=> NEW.name) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.id, 'stores', NEW.id,
      JSON_OBJECT('status', OLD.status, 'name', OLD.name),
      JSON_OBJECT('status', NEW.status, 'name', NEW.name));
  END IF;
END$$

-- The password hash is never copied here, only the fact that it changed.
CREATE TRIGGER trg_users_audit AFTER UPDATE ON users FOR EACH ROW
BEGIN
  IF NOT (OLD.role <=> NEW.role AND OLD.status <=> NEW.status AND OLD.tenant_id <=> NEW.tenant_id
          AND OLD.email <=> NEW.email AND OLD.password_hash <=> NEW.password_hash) THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, 'users', NEW.id,
      JSON_OBJECT('role', OLD.role, 'status', OLD.status, 'tenant_id', OLD.tenant_id, 'email', OLD.email),
      JSON_OBJECT('role', NEW.role, 'status', NEW.status, 'tenant_id', NEW.tenant_id, 'email', NEW.email,
                  'password_changed', NOT (OLD.password_hash <=> NEW.password_hash)));
  END IF;
END$$

CREATE TRIGGER trg_orders_audit AFTER UPDATE ON orders FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status OR OLD.total <> NEW.total THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, NEW.store_id, 'orders', NEW.id,
      JSON_OBJECT('status', OLD.status, 'total', OLD.total),
      JSON_OBJECT('status', NEW.status, 'total', NEW.total));
  END IF;
END$$

-- payments has no store_id; the order does.
CREATE TRIGGER trg_payments_audit AFTER UPDATE ON payments FOR EACH ROW
BEGIN
  IF OLD.status <> NEW.status OR OLD.amount <> NEW.amount THEN
    INSERT INTO audit_log (actor_user_id, actor_role, db_account, tenant_id, store_id, table_name, row_id, old_values, new_values)
    VALUES (@app_user_id, @app_role, USER(), NEW.tenant_id, (SELECT store_id FROM orders WHERE id = NEW.order_id),
      'payments', NEW.id,
      JSON_OBJECT('status', OLD.status, 'amount', OLD.amount),
      JSON_OBJECT('status', NEW.status, 'amount', NEW.amount));
  END IF;
END$$

DELIMITER ;
