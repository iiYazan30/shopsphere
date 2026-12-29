"""A write load for the lag measurement, in shopdb_test. Run through replication/demo.sh.

  load.py seed   store 1 with 1,000 products that sell, store 2 with 100,000 products that get a new price
  load.py run    four customers order without a pause for 40 s; after 12 s store 2 changes every price in one transaction
"run" prints  epoch_ms,label  for the chart, in the database's clock. Everything for people goes to standard error.
"""
import os
import random
import sys
import threading
import time

import pymysql

SELLING, REPRICED = 1_000, 100_000
WORKERS, SECONDS, PRICE_CHANGE_AFTER = 4, 40, 12


def connect(role):
    connection = pymysql.connect(host="mysql", user="app", password=os.environ["APP_DB_PASSWORD"], database="shopdb_test",
                                 autocommit=False)
    with connection.cursor() as cur:
        cur.execute("SET @app_role = %s", (role,))
    return connection


def say(text):
    print(text, file=sys.stderr, flush=True)


def seed():
    connection = connect("admin")
    with connection.cursor() as cur:
        cur.execute("INSERT INTO tenants (id, name, country_code, created_at) VALUES (1, 'Test', 'PS', NOW())")
        cur.execute("INSERT INTO stores (id, tenant_id, name, slug, currency, created_at) VALUES"
                    " (1, 1, 'Selling', 'selling', 'ILS', NOW()), (2, 1, 'Repriced', 'repriced', 'ILS', NOW())")
        cur.execute("INSERT INTO customers (id, tenant_id, store_id, email, first_name, last_name, country_code, created_at)"
                    " VALUES (1, 1, 1, 'a@example.test', 'A', 'B', 'PS', NOW())")
        rows = [(i, 1 if i <= SELLING else 2, f"P{i}", f"Product {i}") for i in range(1, SELLING + REPRICED + 1)]
        for at in range(0, len(rows), 5_000):
            cur.executemany("INSERT INTO products (id, tenant_id, store_id, sku, title, category, price, stock_qty, created_at)"
                            " VALUES (%s, 1, %s, %s, %s, 'Home', 10, 1000000, NOW())", rows[at:at + 5_000])
            connection.commit()
    say(f"{len(rows)} products")


def order(connection, number):
    """The checkout's SQL (backend, OrderWriter): stock in ascending id, then order, lines and payment."""
    products = sorted(random.sample(range(1, SELLING + 1), 3))
    with connection.cursor() as cur:
        for product in products:
            cur.execute("UPDATE products SET stock_qty = stock_qty - 1 WHERE id = %s AND store_id = 1 AND is_active = 1"
                        " AND stock_qty >= 1", (product,))
            assert cur.rowcount == 1
        cur.execute("INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal,"
                    " total, item_count, shipping_country, created_at, updated_at)"
                    " VALUES (1, 1, 1, %s, 'paid', 'web', 'ILS', 30, 30, 3, 'PS', NOW(), NOW())", (number,))
        order_id = cur.lastrowid
        for product in products:
            cur.execute("INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)"
                        " VALUES (1, 1, %s, %s, 1, 10, 10)", (order_id, product))
        cur.execute("INSERT INTO payments (tenant_id, order_id, provider, status, amount, currency, created_at)"
                    " VALUES (1, %s, 'card', 'captured', 30, 'ILS', NOW())", (order_id,))
    connection.commit()


def run():
    clock, failures, placed = connect("admin"), [], [0] * WORKERS

    def mark(label):
        with clock.cursor() as cur:
            cur.execute("SELECT ROUND(UNIX_TIMESTAMP(NOW(6)) * 1000)")
            print(f"{cur.fetchone()[0]},{label}", flush=True)

    def customer(w, until):
        try:
            connection = connect("customer")
            while time.monotonic() < until:
                order(connection, f"L{w}-{placed[w]}")
                placed[w] += 1
        except Exception as error:   # a load that quietly stopped would make the lag look good
            failures.append(error)

    def change_prices():
        try:
            connection = connect("merchant")
            began = time.monotonic()
            with connection.cursor() as cur:
                # By id range, so no row of store 1 is locked and the orders go on.
                cur.execute("UPDATE products SET price = price + 1 WHERE id > %s", (SELLING,))
                assert cur.rowcount == REPRICED
            connection.commit()
            say(f"price change: {REPRICED} products in one transaction, {time.monotonic() - began:.1f} s on the first server")
        except Exception as error:
            failures.append(error)

    mark("orders start")
    began = time.monotonic()
    customers = [threading.Thread(target=customer, args=(w, began + SECONDS)) for w in range(WORKERS)]
    for thread in customers:
        thread.start()
    time.sleep(PRICE_CHANGE_AFTER)
    mark("price change")
    prices = threading.Thread(target=change_prices)
    prices.start()
    for thread in [*customers, prices]:
        thread.join()
    seconds = time.monotonic() - began
    mark("writes stop")
    if failures:
        raise SystemExit(f"the load failed: {failures[0]!r}")
    say(f"orders: {sum(placed)} in {seconds:.0f} s, {sum(placed) / seconds:.0f} a second, {WORKERS} customers without a pause")


{"seed": seed, "run": run}[sys.argv[1]]()
