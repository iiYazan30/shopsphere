package com.shopsphere.catalog;

import java.math.BigDecimal;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class CatalogProducts {

    static final String PRODUCT_COLUMNS = """
            SELECT p.id, p.title, p.category, p.price, s.currency, p.stock_qty,
                   s.id AS store_id, s.name AS store_name, s.slug AS store_slug
            """;
    static final String PUBLIC_PRODUCTS = """
            FROM products p JOIN stores s ON s.id = p.store_id
            WHERE s.status = 'active' AND p.is_active = 1
            """;

    public record Product(long id, String title, String category, BigDecimal price, String currency, int stockQty,
                   long storeId, String storeName, String storeSlug) {}

    private final JdbcClient jdbc;

    CatalogProducts(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<Product> byIds(List<Long> ids) {
        if (ids.isEmpty()) {
            return List.of();
        }
        return jdbc.sql(PRODUCT_COLUMNS + PUBLIC_PRODUCTS + "AND p.id IN (:ids)")
                .param("ids", ids).query(Product.class).list();
    }

    public List<Product> visibleAfter(long after) {
        return jdbc.sql(PRODUCT_COLUMNS + PUBLIC_PRODUCTS + "AND p.id > :after ORDER BY p.id LIMIT 1000")
                .param("after", after).query(Product.class).list();
    }
}
