package com.shopsphere.merchant;

import com.shopsphere.tenancy.MerchantStore;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

/** Every query about a store's rows takes the checked MerchantStore and filters by it. */
@Repository
class MerchantRepository {

    private static final String SALES = "('paid','fulfilled','shipped','delivered')";

    record Product(long id, String sku, String title, String category, BigDecimal price, int stockQty, boolean active) {
    }

    record OrderHeader(long id, String orderNumber, String status, String channel, String currency, BigDecimal subtotal,
                       BigDecimal shippingFee, BigDecimal discount, BigDecimal total, String customerName,
                       String shippingCity, String shippingCountry, LocalDateTime createdAt) {
    }

    record OrderLine(long productId, String title, int quantity, BigDecimal unitPrice, BigDecimal lineTotal) {
    }

    record OrderRow(long id, String orderNumber, String status, String currency, BigDecimal total, int itemCount,
                    String customerName, LocalDateTime createdAt) {}
    record Payment(String provider, String status, BigDecimal amount, LocalDateTime createdAt) {}
    record Restock(long productId, long quantity) {}
    record DailyStatus(LocalDate date, String status, long orders, long sales, BigDecimal revenue) {}
    record TopProduct(long productId, String title, String category, long quantity, BigDecimal revenue) {}

    private final JdbcClient jdbc;

    MerchantRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<MerchantStore> stores(int tenantId) {
        return jdbc.sql("SELECT id, tenant_id, name, slug, currency, status FROM stores WHERE tenant_id = :tenant ORDER BY id")
                .param("tenant", tenantId)
                .query(MerchantStore.class)
                .list();
    }

    MerchantStore insertStore(int tenantId, String name, String slug, String currency) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.sql("""
                        INSERT INTO stores (tenant_id, name, slug, currency, created_at)
                        VALUES (:tenant, :name, :slug, :currency, NOW())
                        """)
                .param("tenant", tenantId)
                .param("name", name)
                .param("slug", slug)
                .param("currency", currency)
                .update(key);
        return new MerchantStore(key.getKey().intValue(), tenantId, name, slug, currency, "active");
    }

    List<OrderRow> orders(MerchantStore store, String status, LocalDateTime before, long id, int limit) {
        var query = jdbc.sql("""
                SELECT o.id, o.order_number, o.status, o.currency, o.total, o.item_count, o.created_at,
                       CONCAT(c.first_name, ' ', c.last_name) AS customer_name
                FROM (
                    SELECT id, order_number, status, currency, total, item_count, created_at, customer_id
                    FROM orders FORCE INDEX (idx_orders_store_created) WHERE store_id = :store
                """ + (status == null ? "" : "AND status = :status\n")
                + (before == null ? "" : "AND (created_at < :before OR (created_at = :before AND id < :id))\n")
                + """
                    ORDER BY created_at DESC, id DESC LIMIT :limit
                ) o JOIN customers c ON c.id = o.customer_id AND c.store_id = :store
                ORDER BY o.created_at DESC, o.id DESC
                """).param("store", store.id()).param("limit", limit);
        if (status != null) {
            query.param("status", status);
        }
        if (before != null) {
            query.param("before", before).param("id", id);
        }
        return query.query(OrderRow.class).list();
    }

    Optional<OrderHeader> order(MerchantStore store, long orderId) {
        return jdbc.sql("""
                        SELECT o.id, o.order_number, o.status, o.channel, o.currency, o.subtotal, o.shipping_fee, o.discount,
                               o.total, CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
                               o.shipping_city, o.shipping_country, o.created_at
                        FROM orders o JOIN customers c ON c.id = o.customer_id AND c.store_id = o.store_id
                        WHERE o.id = :id AND o.store_id = :store
                        """)
                .param("id", orderId)
                .param("store", store.id())
                .query(OrderHeader.class)
                .optional();
    }

    List<OrderLine> orderLines(MerchantStore store, long orderId) {
        return jdbc.sql("""
                        SELECT i.product_id, p.title, i.quantity, i.unit_price, i.line_total
                        FROM order_items i JOIN products p ON p.id = i.product_id AND p.store_id = i.store_id
                        WHERE i.order_id = :id AND i.store_id = :store
                        ORDER BY i.id
                        """)
                .param("id", orderId)
                .param("store", store.id())
                .query(OrderLine.class)
                .list();
    }

    List<Payment> payments(MerchantStore store, long orderId) {
        return jdbc.sql("""
                SELECT p.provider, p.status, p.amount, p.created_at
                FROM payments p JOIN orders o ON o.id = p.order_id
                WHERE p.order_id = :id AND o.store_id = :store ORDER BY p.id
                """).param("id", orderId).param("store", store.id()).query(Payment.class).list();
    }

    Optional<String> lockOrder(MerchantStore store, long orderId) {
        return jdbc.sql("SELECT status FROM orders WHERE id = :id AND store_id = :store FOR UPDATE")
                .param("id", orderId).param("store", store.id()).query(String.class).optional();
    }

    void setOrderStatus(MerchantStore store, long orderId, String status) {
        jdbc.sql("UPDATE orders SET status = :status, updated_at = NOW() WHERE id = :id AND store_id = :store")
                .param("status", status).param("id", orderId).param("store", store.id()).update();
    }

    void returnStock(MerchantStore store, long orderId) {
        List<Restock> items = jdbc.sql("""
                SELECT product_id, SUM(quantity) AS quantity FROM order_items
                WHERE order_id = :id AND store_id = :store GROUP BY product_id ORDER BY product_id
                """).param("id", orderId).param("store", store.id()).query(Restock.class).list();
        for (Restock item : items) {
            jdbc.sql("""
                    UPDATE products SET stock_qty = stock_qty + :quantity
                    WHERE id = :id AND store_id = :store
                    """).param("quantity", item.quantity()).param("id", item.productId())
                    .param("store", store.id()).update();
        }
    }

    void setPaymentStatus(MerchantStore store, long orderId, String from, String to) {
        jdbc.sql("""
                UPDATE payments SET status = :to
                WHERE order_id = :id AND status = :from
                  AND EXISTS (SELECT 1 FROM orders WHERE id = :id AND store_id = :store)
                """).param("to", to).param("from", from).param("id", orderId).param("store", store.id()).update();
    }

    List<DailyStatus> dailyStatuses(MerchantStore store, LocalDateTime start, LocalDateTime end) {
        return jdbc.sql("""
                SELECT DATE(created_at) AS date, status, COUNT(*) AS orders,
                       SUM(CASE WHEN status IN %s THEN 1 ELSE 0 END) AS sales,
                       SUM(CASE WHEN status IN %s THEN total ELSE 0 END) AS revenue
                FROM orders FORCE INDEX (idx_orders_store_created)
                WHERE store_id = :store AND created_at >= :start AND created_at < :end
                GROUP BY DATE(created_at), status
                """.formatted(SALES, SALES)).param("store", store.id()).param("start", start).param("end", end)
                .query(DailyStatus.class).list();
    }

    List<TopProduct> topProducts(MerchantStore store, LocalDateTime start, LocalDateTime end) {
        return jdbc.sql("""
                SELECT sales.product_id, p.title, p.category, sales.quantity, sales.revenue
                FROM (
                    SELECT i.product_id, SUM(i.quantity) AS quantity, SUM(i.line_total) AS revenue
                    FROM orders o FORCE INDEX (idx_orders_store_created)
                    STRAIGHT_JOIN order_items i ON i.order_id = o.id AND i.store_id = o.store_id
                    WHERE o.store_id = :store AND o.created_at >= :start AND o.created_at < :end AND o.status IN %s
                    GROUP BY i.product_id ORDER BY revenue DESC, i.product_id LIMIT 5
                ) sales JOIN products p ON p.id = sales.product_id AND p.store_id = :store
                ORDER BY sales.revenue DESC, sales.product_id
                """.formatted(SALES)).param("store", store.id()).param("start", start).param("end", end)
                .query(TopProduct.class).list();
    }

    long lowStock(MerchantStore store) {
        return jdbc.sql("SELECT COUNT(*) FROM products WHERE store_id = :store AND is_active = 1 AND stock_qty <= 5")
                .param("store", store.id()).query(Long.class).single();
    }
}
