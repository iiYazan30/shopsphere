-- A person who buys from three stores has one `users` row and three `customers` rows.
-- NULL for the dataset's customers: they never registered on the marketplace.
ALTER TABLE customers
  ADD COLUMN user_id BIGINT UNSIGNED NULL AFTER store_id,
  ADD UNIQUE KEY uq_customers_store_user (store_id, user_id),
  ADD CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users (id);
