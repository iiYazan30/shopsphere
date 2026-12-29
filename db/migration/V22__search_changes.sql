-- What the search index still has to hear about. The triggers write in the same transaction as the change itself, so
-- a change that commits is never forgotten and one that rolls back is never sent, even while Elasticsearch is down.
-- The backend reads the rows, copies the products as they are now, and deletes the rows.
CREATE TABLE search_changes (
  id         BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  store_id   INT UNSIGNED    NOT NULL,
  product_id BIGINT UNSIGNED NULL,             -- NULL: every product of the store
  created_at DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB;

DELIMITER $$

CREATE TRIGGER trg_products_search_insert AFTER INSERT ON products FOR EACH ROW
  INSERT INTO search_changes (store_id, product_id) VALUES (NEW.store_id, NEW.id)$$

-- A sale changes the stock; search only cares when the product sells out or comes back.
CREATE TRIGGER trg_products_search_update AFTER UPDATE ON products FOR EACH ROW
BEGIN
  IF NOT (OLD.title <=> NEW.title AND OLD.category <=> NEW.category AND OLD.price <=> NEW.price
          AND OLD.is_active <=> NEW.is_active AND OLD.store_id <=> NEW.store_id
          AND (OLD.stock_qty > 0) <=> (NEW.stock_qty > 0)) THEN
    INSERT INTO search_changes (store_id, product_id) VALUES (NEW.store_id, NEW.id);
  END IF;
END$$

CREATE TRIGGER trg_products_search_delete AFTER DELETE ON products FOR EACH ROW
  INSERT INTO search_changes (store_id, product_id) VALUES (OLD.store_id, OLD.id)$$

CREATE TRIGGER trg_stores_search_update AFTER UPDATE ON stores FOR EACH ROW
BEGIN
  IF NOT (OLD.name <=> NEW.name AND OLD.status <=> NEW.status AND OLD.currency <=> NEW.currency) THEN
    INSERT INTO search_changes (store_id) VALUES (NEW.id);
  END IF;
END$$

DELIMITER ;
