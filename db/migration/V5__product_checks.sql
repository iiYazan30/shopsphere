-- The last line of defence against overselling: whatever the application does, stock cannot go below zero.
ALTER TABLE products
  ADD CONSTRAINT ck_products_stock_not_negative CHECK (stock_qty >= 0),
  ADD CONSTRAINT ck_products_price_not_negative CHECK (price >= 0);
