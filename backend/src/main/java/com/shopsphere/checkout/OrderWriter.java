package com.shopsphere.checkout;

import com.shopsphere.auth.AppUser;
import com.shopsphere.cart.CartController;
import com.shopsphere.cart.CartStorage;
import com.shopsphere.retry.RetryOnDeadlock;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeMap;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Repository
class OrderWriter {

    private record Store(int tenantId, String currency, String status) {
    }

    private record Product(long id, String title, BigDecimal price) {
    }

    private record Quantity(long productId, int quantity) {
    }

    private final JdbcClient jdbc;

    OrderWriter(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * The checkout: stock, order, lines and payment are all written, or none of them.
     *
     * The stock check and the subtraction are one UPDATE, so there is no moment between them in which another
     * customer can take the same piece. Its row lock is kept until the commit.
     */
    @RetryOnDeadlock
    @Transactional
    public PlacedOrder place(AppUser user, String key, long customerId, CartStorage.Contents cart,
                             CheckoutController.Details details) {
        jdbc.sql("INSERT INTO checkout_requests (user_id, request_key) VALUES (:user, :key)")
                .param("user", user.id()).param("key", key).update();

        // Shared lock: the store cannot be suspended between this check and the commit.
        Store store = jdbc.sql("SELECT tenant_id, currency, status FROM stores WHERE id = :id FOR SHARE")
                .param("id", cart.storeId()).query(Store.class).single();
        if (!store.status().equals("active")) {
            throw conflict("This store is closed at the moment.");
        }

        // Always in ascending product id, so two carts with the same products queue up instead of deadlocking.
        Map<Long, Integer> quantities = new TreeMap<>(cart.quantities());
        quantities.forEach((product, quantity) -> takeStock(cart.storeId(), product, quantity));

        // The rows are locked now, so these prices are the current ones and cannot change before the commit.
        Map<Long, Product> products = products(quantities.keySet().stream().toList());
        BigDecimal subtotal = quantities.entrySet().stream()
                .map(line -> products.get(line.getKey()).price().multiply(BigDecimal.valueOf(line.getValue())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal total = subtotal.add(CartController.SHIPPING_FEE);
        if (total.compareTo(details.expectedTotal()) != 0) {
            throw conflict("The total changed to " + total + " " + store.currency() + ". Check your cart again.");
        }

        boolean paid = details.paymentMethod() == CheckoutController.PaymentMethod.card;
        String status = paid ? "paid" : "pending";
        String number = "S%03d-%s".formatted(cart.storeId(), random(10));
        long orderId = insert(jdbc.sql("""
                        INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency,
                          subtotal, shipping_fee, discount, total, item_count, shipping_city, shipping_country,
                          created_at, updated_at)
                        VALUES (:tenant, :store, :customer, :number, :status, 'web', :currency,
                          :subtotal, :fee, 0, :total, :items, :city, :country, NOW(), NOW())
                        """)
                .param("tenant", store.tenantId()).param("store", cart.storeId()).param("customer", customerId)
                .param("number", number).param("status", status).param("currency", store.currency())
                .param("subtotal", subtotal).param("fee", CartController.SHIPPING_FEE).param("total", total)
                .param("items", quantities.size()).param("city", details.city().strip())
                .param("country", details.countryCode()));
        quantities.forEach((product, quantity) -> {
            BigDecimal price = products.get(product).price();
            jdbc.sql("""
                            INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)
                            VALUES (:tenant, :store, :order, :product, :quantity, :price, :total)
                            """)
                    .param("tenant", store.tenantId()).param("store", cart.storeId()).param("order", orderId)
                    .param("product", product).param("quantity", quantity).param("price", price)
                    .param("total", price.multiply(BigDecimal.valueOf(quantity))).update();
        });
        jdbc.sql("""
                        INSERT INTO payments (tenant_id, order_id, provider, status, amount, currency, provider_ref, created_at)
                        VALUES (:tenant, :order, :provider, :status, :amount, :currency, :reference, NOW())
                        """)
                .param("tenant", store.tenantId()).param("order", orderId)
                .param("provider", details.paymentMethod().name()).param("status", paid ? "captured" : "authorized")
                .param("amount", total).param("currency", store.currency())
                .param("reference", paid ? "simulated-" + random(16) : null).update();
        jdbc.sql("UPDATE checkout_requests SET order_id = :order WHERE user_id = :user AND request_key = :key")
                .param("order", orderId).param("user", user.id()).param("key", key).update();
        return new PlacedOrder(orderId, number, status, store.currency(), total);
    }

    private void takeStock(long storeId, long productId, int quantity) {
        int changed = jdbc.sql("""
                        UPDATE products SET stock_qty = stock_qty - :quantity
                        WHERE id = :id AND store_id = :store AND is_active = 1 AND stock_qty >= :quantity
                        """)
                .param("quantity", quantity).param("id", productId).param("store", storeId).update();
        if (changed == 0) {
            String title = jdbc.sql("SELECT title FROM products WHERE id = :id").param("id", productId)
                    .query(String.class).optional().orElse("A product");
            throw conflict(title + " is not available in this quantity any more.");
        }
    }

    private Map<Long, Product> products(List<Long> ids) {
        return jdbc.sql("SELECT id, title, price FROM products WHERE id IN (:ids)").param("ids", ids)
                .query(Product.class).list().stream().collect(Collectors.toMap(Product::id, product -> product));
    }

    Optional<PlacedOrder> findByRequest(AppUser user, String key) {
        return jdbc.sql("""
                        SELECT o.id, o.order_number, o.status, o.currency, o.total
                        FROM checkout_requests r JOIN orders o ON o.id = r.order_id
                        WHERE r.user_id = :user AND r.request_key = :key
                        """)
                .param("user", user.id()).param("key", key).query(PlacedOrder.class).optional();
    }

    Map<Long, Integer> quantities(long orderId) {
        return jdbc.sql("SELECT product_id, quantity FROM order_items WHERE order_id = :order").param("order", orderId)
                .query(Quantity.class).list().stream()
                .collect(Collectors.toMap(Quantity::productId, Quantity::quantity, Integer::sum));
    }

    /** The user's customer record in this store, made at their first order there. Its own short transaction. */
    @RetryOnDeadlock
    @Transactional
    public long customerOf(AppUser user, long storeId, String country, String city) {
        Optional<Long> known = customer(user, storeId);
        if (known.isPresent()) {
            return known.get();
        }
        try {
            return insertCustomer(user, storeId, user.email(), country, city);
        } catch (DuplicateKeyException e) {
            // Either a parallel request just made it, or the dataset has a customer with this email. That one may be
            // somebody else, because emails are not verified, so it is not taken over.
            return jdbc.sql("SELECT id FROM customers WHERE store_id = :store AND user_id = :user FOR SHARE")
                    .param("store", storeId).param("user", user.id()).query(Long.class).optional()
                    .orElseGet(() -> insertCustomer(user, storeId, "user-" + user.id() + "@account.invalid", country, city));
        }
    }

    private Optional<Long> customer(AppUser user, long storeId) {
        return jdbc.sql("SELECT id FROM customers WHERE store_id = :store AND user_id = :user")
                .param("store", storeId).param("user", user.id()).query(Long.class).optional();
    }

    private long insertCustomer(AppUser user, long storeId, String email, String country, String city) {
        String[] name = user.fullName().split("\\s+", 2);
        return insert(jdbc.sql("""
                        INSERT INTO customers (tenant_id, store_id, user_id, email, first_name, last_name, city, country_code, created_at)
                        SELECT tenant_id, id, :user, :email, LEFT(:first, 60), LEFT(:last, 60), :city, :country, NOW()
                        FROM stores WHERE id = :store
                        """)
                .param("user", user.id()).param("email", email).param("first", name[0])
                .param("last", name.length > 1 ? name[1] : "").param("city", city.strip()).param("country", country)
                .param("store", storeId));
    }

    private static long insert(JdbcClient.StatementSpec statement) {
        KeyHolder key = new GeneratedKeyHolder();
        statement.update(key);
        return key.getKey().longValue();
    }

    private static String random(int length) {
        return UUID.randomUUID().toString().replace("-", "").substring(0, length).toUpperCase();
    }

    private static ResponseStatusException conflict(String detail) {
        return new ResponseStatusException(HttpStatus.CONFLICT, detail);
    }
}
