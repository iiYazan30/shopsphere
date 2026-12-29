package com.shopsphere.catalog;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
class CatalogController {

    private static final String PRODUCT_COLUMNS = """
            SELECT p.id, p.title, p.category, p.price, s.currency, p.stock_qty,
                   s.id AS store_id, s.name AS store_name, s.slug AS store_slug
            """;
    private static final String PUBLIC_PRODUCTS = """
            FROM products p JOIN stores s ON s.id = p.store_id
            WHERE s.status = 'active' AND p.is_active = 1
            """;

    record Category(String name, long products) {}
    record Store(long id, String name, String slug, String currency) {}
    record StoreDetail(long id, String name, String slug, String currency, long products) {}
    record Product(long id, String title, String category, BigDecimal price, String currency, int stockQty,
                   long storeId, String storeName, String storeSlug) {}
    record ProductDetail(long id, String title, String category, BigDecimal price, String currency, int stockQty,
                         long storeId, String storeName, String storeSlug, String sku) {}
    record Page(List<Product> items, String nextCursor) {}

    private enum Sort {
        newest("p.id DESC", "p.id < :id", false),
        price_asc("p.price ASC, p.id ASC", "(p.price > :price OR (p.price = :price AND p.id > :id))", true),
        price_desc("p.price DESC, p.id DESC", "(p.price < :price OR (p.price = :price AND p.id < :id))", true);

        final String order;
        final String seek;
        final boolean byPrice;

        Sort(String order, String seek, boolean byPrice) {
            this.order = order;
            this.seek = seek;
            this.byPrice = byPrice;
        }
    }

    private record Cursor(long id, BigDecimal price) {
        static Cursor parse(String value, boolean byPrice) {
            String pattern = byPrice ? "[0-9]{1,8}(\\.[0-9]{1,2})?_[1-9][0-9]*" : "[1-9][0-9]*";
            if (value.matches(pattern)) {
                String[] parts = value.split("_");
                try {
                    return byPrice ? new Cursor(Long.parseLong(parts[1]), new BigDecimal(parts[0]))
                            : new Cursor(Long.parseLong(value), null);
                } catch (NumberFormatException e) {
                    throw badCursor();
                }
            }
            throw badCursor();
        }

        private static ResponseStatusException badCursor() {
            return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid product cursor.");
        }
    }

    private final JdbcClient jdbc;

    CatalogController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/categories")
    List<Category> categories() {
        return jdbc.sql("SELECT p.category AS name, COUNT(*) AS products\n" + PUBLIC_PRODUCTS
                        + "GROUP BY p.category ORDER BY p.category")
                .query(Category.class).list();
    }

    @GetMapping("/stores")
    List<Store> stores(@RequestParam(defaultValue = "0") @Min(0) long after,
                       @RequestParam(defaultValue = "24") @Min(1) @Max(100) int limit) {
        return jdbc.sql("""
                        SELECT id, name, slug, currency FROM stores
                        WHERE status = 'active' AND id > :after ORDER BY id LIMIT :limit
                        """)
                .param("after", after).param("limit", limit).query(Store.class).list();
    }

    @GetMapping("/stores/{slug}")
    StoreDetail store(@PathVariable String slug) {
        return jdbc.sql("""
                        SELECT s.id, s.name, s.slug, s.currency,
                               (SELECT COUNT(*) FROM products p WHERE p.store_id = s.id AND p.is_active = 1) AS products
                        FROM stores s WHERE s.slug = :slug AND s.status = 'active'
                        """)
                .param("slug", slug).query(StoreDetail.class).optional().orElseThrow(CatalogController::notFound);
    }

    @GetMapping("/stores/{slug}/products")
    Page storeProducts(@PathVariable String slug, @RequestParam(required = false) String category,
                       @RequestParam(defaultValue = "newest") Sort sort, @RequestParam(required = false) String cursor,
                       @RequestParam(defaultValue = "24") @Min(1) @Max(100) int limit) {
        long storeId = jdbc.sql("SELECT id FROM stores WHERE slug = :slug AND status = 'active'")
                .param("slug", slug).query(Long.class).optional().orElseThrow(CatalogController::notFound);
        return page(storeId, category, sort, cursor, limit);
    }

    @GetMapping("/products")
    Page products(@RequestParam(required = false) String category,
                  @RequestParam(defaultValue = "newest") Sort sort, @RequestParam(required = false) String cursor,
                  @RequestParam(defaultValue = "24") @Min(1) @Max(100) int limit) {
        return page(null, category, sort, cursor, limit);
    }

    @GetMapping("/products/{productId}")
    ProductDetail product(@PathVariable long productId) {
        return jdbc.sql(PRODUCT_COLUMNS.stripTrailing() + ", p.sku\n" + PUBLIC_PRODUCTS + "AND p.id = :id")
                .param("id", productId).query(ProductDetail.class).optional().orElseThrow(CatalogController::notFound);
    }

    private Page page(Long storeId, String category, Sort sort, String cursor, int limit) {
        Cursor after = cursor == null ? null : Cursor.parse(cursor, sort.byPrice);
        var query = jdbc.sql(PRODUCT_COLUMNS + PUBLIC_PRODUCTS
                + (storeId == null ? "" : "AND p.store_id = :store ")
                + (category == null ? "" : "AND p.category = :category ")
                + (after == null ? "" : "AND " + sort.seek + " ")
                + "ORDER BY " + sort.order + " LIMIT :limit").param("limit", limit + 1);
        if (storeId != null) {
            query.param("store", storeId);
        }
        if (category != null) {
            query.param("category", category);
        }
        if (after != null) {
            query.param("id", after.id());
            if (sort.byPrice) {
                query.param("price", after.price());
            }
        }

        List<Product> items = query.query(Product.class).list();
        if (items.size() <= limit) {
            return new Page(items, null);
        }
        Product last = items.get(limit - 1);
        String next = sort.byPrice ? last.price().toPlainString() + "_" + last.id() : Long.toString(last.id());
        return new Page(items.subList(0, limit), next);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
