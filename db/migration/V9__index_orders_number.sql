-- Find one order by the number the customer reads out. UNIQUE, because two orders must never share one.
-- Every new index starts INVISIBLE: it is measured first, and V15 lets the optimizer use it.
CREATE UNIQUE INDEX uq_orders_number ON orders (order_number) INVISIBLE;
