package com.shopsphere.merchant;

import com.shopsphere.merchant.MerchantProductController.EditProduct;
import com.shopsphere.merchant.MerchantProductController.NewProduct;
import com.shopsphere.merchant.MerchantRepository.Product;
import com.shopsphere.tenancy.MerchantStore;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Repository;

@Repository
class MerchantProductRepository {

    private static final String PRODUCTS = """
            SELECT id, sku, title, category, price, stock_qty, is_active AS active
            FROM products WHERE store_id = :store
            """;

    private final JdbcClient jdbc;

    MerchantProductRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    List<Product> list(MerchantStore store, String category, String status, boolean lowStock, Long before, int limit) {
        var query = jdbc.sql(PRODUCTS
                + (category == null ? "" : "AND category = :category ")
                + (status == null ? "" : "AND is_active = :active ")
                + (lowStock ? "AND stock_qty <= 5 " : "")
                + (before == null ? "" : "AND id < :before ")
                + "ORDER BY id DESC LIMIT :limit").param("store", store.id()).param("limit", limit);
        if (category != null) {
            query.param("category", category);
        }
        if (status != null) {
            query.param("active", status.equals("active"));
        }
        if (before != null) {
            query.param("before", before);
        }
        return query.query(Product.class).list();
    }

    Optional<Product> find(MerchantStore store, long productId) {
        return jdbc.sql(PRODUCTS + "AND id = :id").param("store", store.id()).param("id", productId)
                .query(Product.class).optional();
    }

    long insert(MerchantStore store, NewProduct body) {
        var key = new GeneratedKeyHolder();
        jdbc.sql("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (:tenant, :store, :sku, :title, :category, :price, :stock, NOW())
                """).param("tenant", store.tenantId()).param("store", store.id())
                .param("sku", body.sku()).param("title", body.title()).param("category", body.category())
                .param("price", body.price()).param("stock", body.stockQty()).update(key);
        return key.getKey().longValue();
    }

    void edit(MerchantStore store, long productId, EditProduct body) {
        jdbc.sql("""
                UPDATE products SET title = :title, category = :category, price = :price, is_active = :active
                WHERE id = :id AND store_id = :store
                """).param("title", body.title()).param("category", body.category()).param("price", body.price())
                .param("active", body.active()).param("id", productId).param("store", store.id()).update();
    }

    int changeStock(MerchantStore store, long productId, int change) {
        return jdbc.sql("""
                UPDATE products SET stock_qty = stock_qty + :change
                WHERE id = :id AND store_id = :store AND stock_qty + :change >= 0
                """).param("change", change).param("id", productId).param("store", store.id()).update();
    }
}
