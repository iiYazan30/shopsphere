package com.shopsphere.merchant;

import com.shopsphere.tenancy.MerchantStore;
import java.math.BigDecimal;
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

    record Product(long id, String sku, String title, String category, BigDecimal price, int stockQty, boolean active) {
    }

    record OrderHeader(long id, String orderNumber, String status, String channel, String currency, BigDecimal subtotal,
                       BigDecimal shippingFee, BigDecimal discount, BigDecimal total, String customerName,
                       String shippingCity, String shippingCountry, LocalDateTime createdAt) {
    }

    record OrderLine(long productId, String title, int quantity, BigDecimal unitPrice, BigDecimal lineTotal) {
    }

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

    Optional<Product> product(MerchantStore store, long productId) {
        return jdbc.sql("""
                        SELECT id, sku, title, category, price, stock_qty, is_active AS active
                        FROM products WHERE id = :id AND store_id = :store
                        """)
                .param("id", productId)
                .param("store", store.id())
                .query(Product.class)
                .optional();
    }

    Optional<OrderHeader> order(MerchantStore store, long orderId) {
        return jdbc.sql("""
                        SELECT o.id, o.order_number, o.status, o.channel, o.currency, o.subtotal, o.shipping_fee, o.discount,
                               o.total, CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
                               o.shipping_city, o.shipping_country, o.created_at
                        FROM orders o JOIN customers c ON c.id = o.customer_id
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
                        FROM order_items i JOIN products p ON p.id = i.product_id
                        WHERE i.order_id = :id AND i.store_id = :store
                        ORDER BY i.id
                        """)
                .param("id", orderId)
                .param("store", store.id())
                .query(OrderLine.class)
                .list();
    }
}
