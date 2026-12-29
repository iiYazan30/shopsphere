-- One row per checkout attempt that became an order. The browser sends the same key when it repeats a request,
-- and the primary key lets only one of them create an order. The row is written first in the checkout transaction,
-- so a repeat that arrives at the same moment waits here until the first one commits or rolls back.
CREATE TABLE checkout_requests (
  user_id     BIGINT UNSIGNED NOT NULL,
  request_key VARCHAR(64)     NOT NULL,
  order_id    BIGINT UNSIGNED NULL,           -- NULL only inside the transaction that is creating the order
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, request_key),
  CONSTRAINT fk_requests_user  FOREIGN KEY (user_id)  REFERENCES users (id),
  CONSTRAINT fk_requests_order FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB;
