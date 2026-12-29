"""Eight workers buy the same five products, half of them in reverse order. Run through db/deadlocks/run.sh.

The SQL is the checkout's (backend, checkout/OrderWriter). Three ways are compared:
  cart order          stock is taken in the order the products lie in the cart
  cart order + retry  the same, and a transaction that MySQL cancelled starts again
  sorted + retry      stock is always taken in ascending product id: what ShopSphere does
"""
import os
import random
import statistics
import threading
import time

import pymysql

WORKERS, ORDERS_EACH, PRODUCTS, STOCK = 8, 150, 5, 100_000
DEADLOCK, LOCK_TIMEOUT = 1213, 1205


def connect():
    return pymysql.connect(host="mysql", user="app", password=os.environ["APP_DB_PASSWORD"], database="shopdb_test",
                           autocommit=False)


def checkout(connection, products, number):
    with connection.cursor() as cur:
        cur.execute("SELECT currency FROM stores WHERE id = 1 FOR SHARE")
        for product in products:
            cur.execute("UPDATE products SET stock_qty = stock_qty - 1 WHERE id = %s AND store_id = 1 AND is_active = 1"
                        " AND stock_qty >= 1", (product,))
            assert cur.rowcount == 1
        total = 10 * len(products)
        cur.execute("INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal,"
                    " total, item_count, shipping_country, created_at, updated_at)"
                    " VALUES (1, 1, 1, %s, 'paid', 'web', 'ILS', %s, %s, %s, 'PS', NOW(), NOW())",
                    (number, total, total, len(products)))
        order = cur.lastrowid
        for product in products:
            cur.execute("INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)"
                        " VALUES (1, 1, %s, %s, 1, 10, 10)", (order, product))
        cur.execute("INSERT INTO payments (tenant_id, order_id, provider, status, amount, currency, created_at)"
                    " VALUES (1, %s, 'card', 'captured', %s, 'ILS', NOW())", (order, total))
    connection.commit()


def run(name, mode, in_order, attempts):
    counts = {"deadlocks": 0, "lost": 0}
    times, lock, start = [], threading.Lock(), threading.Barrier(WORKERS + 1)

    def worker(w):
        connection = connect()
        start.wait()
        for i in range(ORDERS_EACH):
            cart = list(range(1, PRODUCTS + 1))
            if w % 2:
                cart.reverse()
            if in_order:
                cart.sort()
            began = time.perf_counter()
            for attempt in range(1, attempts + 1):
                try:
                    checkout(connection, cart, f"{mode}-{w}-{i}")
                    with lock:
                        times.append((time.perf_counter() - began) * 1000)
                    break
                except pymysql.err.OperationalError as error:
                    connection.rollback()
                    if error.args[0] not in (DEADLOCK, LOCK_TIMEOUT):
                        raise
                    with lock:
                        counts["deadlocks"] += 1
                        counts["lost"] += attempt == attempts
                    if attempt < attempts:
                        time.sleep(random.uniform(0, 0.02 * 2 ** attempt))
        connection.close()

    threads = [threading.Thread(target=worker, args=(w,)) for w in range(WORKERS)]
    for thread in threads:
        thread.start()
    start.wait()
    began = time.perf_counter()
    for thread in threads:
        thread.join()
    seconds = time.perf_counter() - began
    p95 = statistics.quantiles(times, n=20)[18]
    print(f"{name:<20}{WORKERS * ORDERS_EACH:>8}{len(times):>8}{counts['deadlocks']:>11}{counts['lost']:>13}"
          f"{len(times) / seconds:>10.0f}{p95:>11.0f}", flush=True)
    return len(times)


setup = connect()
with setup.cursor() as cur:
    cur.execute("INSERT INTO tenants (id, name, country_code, created_at) VALUES (1, 'Test', 'PS', NOW())")
    cur.execute("INSERT INTO stores (id, tenant_id, name, slug, currency, created_at) VALUES (1, 1, 'Test', 'test', 'ILS', NOW())")
    cur.execute("INSERT INTO customers (id, tenant_id, store_id, email, first_name, last_name, country_code, created_at)"
                " VALUES (1, 1, 1, 'a@example.test', 'A', 'B', 'PS', NOW())")
    for product in range(1, PRODUCTS + 1):
        cur.execute("INSERT INTO products (id, tenant_id, store_id, sku, title, category, price, stock_qty, created_at)"
                    " VALUES (%s, 1, 1, %s, %s, 'Home', 10, %s, NOW())", (product, f"P{product}", f"Product {product}", STOCK))
setup.commit()

print(f"{WORKERS} workers, {ORDERS_EACH} orders each, the same {PRODUCTS} products, half of the carts reversed\n")
print(f"{'':<20}{'wanted':>8}{'placed':>8}{'deadlocks':>11}{'lost orders':>13}{'orders/s':>10}{'p95 ms':>11}")
placed = run("cart order", "A", False, 1)
placed += run("cart order + retry", "B", False, 6)
placed += run("sorted + retry", "C", True, 6)

with setup.cursor() as cur:
    cur.execute("SELECT MIN(stock_qty), MAX(stock_qty) FROM products")
    low, high = cur.fetchone()
print(f"\nstock left {low}, expected {STOCK - placed}: " + ("correct" if low == high == STOCK - placed else "WRONG"))
assert low == high == STOCK - placed
