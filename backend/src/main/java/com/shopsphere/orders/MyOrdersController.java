package com.shopsphere.orders;

import com.shopsphere.auth.AppUser;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/my/orders")
class MyOrdersController {

    record OrderRow(long id, String orderNumber, String status, String currency, BigDecimal total, int itemCount,
                    String storeName, String storeSlug, LocalDateTime createdAt) {}
    record OrderHeader(long id, String orderNumber, String status, String currency, BigDecimal total, int itemCount,
                       String storeName, String storeSlug, LocalDateTime createdAt, BigDecimal subtotal,
                       BigDecimal shippingFee, BigDecimal discount, String shippingCity, String shippingCountry) {}
    record OrderLine(long productId, String title, int quantity, BigDecimal unitPrice, BigDecimal lineTotal) {}
    record Payment(String provider, String status, BigDecimal amount, LocalDateTime createdAt) {}
    record Order(OrderHeader order, List<OrderLine> items, List<Payment> payments) {}
    record Page(List<OrderRow> items, String nextCursor) {}

    private final JdbcClient jdbc;

    MyOrdersController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    Page orders(@AuthenticationPrincipal AppUser user,
                @RequestParam(defaultValue = "") String cursor,
                @RequestParam(defaultValue = "20") @Min(1) @Max(100) int limit) {
        Long before = cursor.isEmpty() ? null : parseCursor(cursor);
        // InnoDB's customer_id index also carries the order id, so only one page per customer enters the global sort.
        var query = jdbc.sql("""
                        SELECT o.id, o.order_number, o.status, o.currency, o.total, o.item_count, o.created_at,
                               s.name AS store_name, s.slug AS store_slug
                        FROM customers c
                        JOIN LATERAL (
                            SELECT id, order_number, status, currency, total, item_count, created_at, store_id
                            FROM orders FORCE INDEX (fk_orders_customer) WHERE customer_id = c.id
                        """ + (before == null ? "" : "    AND id < :before\n") + """
                            ORDER BY id DESC LIMIT :limit
                        ) o ON TRUE
                        JOIN stores s ON s.id = o.store_id
                        WHERE c.user_id = :user
                        ORDER BY o.id DESC LIMIT :limit
                        """).param("user", user.id()).param("limit", limit + 1);
        if (before != null) {
            query.param("before", before);
        }
        List<OrderRow> items = query.query(OrderRow.class).list();
        if (items.size() <= limit) {
            return new Page(items, null);
        }
        return new Page(items.subList(0, limit), Long.toString(items.get(limit - 1).id()));
    }

    @GetMapping("/{orderId}")
    Order order(@AuthenticationPrincipal AppUser user, @PathVariable long orderId) {
        OrderHeader order = jdbc.sql("""
                        SELECT o.id, o.order_number, o.status, o.currency, o.total, o.item_count, o.created_at,
                               s.name AS store_name, s.slug AS store_slug, o.subtotal, o.shipping_fee, o.discount,
                               o.shipping_city, o.shipping_country
                        FROM orders o JOIN customers c ON c.id = o.customer_id JOIN stores s ON s.id = o.store_id
                        WHERE o.id = :id AND c.user_id = :user
                        """).param("id", orderId).param("user", user.id()).query(OrderHeader.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        List<OrderLine> items = jdbc.sql("""
                        SELECT i.product_id, p.title, i.quantity, i.unit_price, i.line_total
                        FROM order_items i JOIN products p ON p.id = i.product_id
                        JOIN orders o ON o.id = i.order_id JOIN customers c ON c.id = o.customer_id
                        WHERE i.order_id = :id AND c.user_id = :user ORDER BY i.id
                        """).param("id", orderId).param("user", user.id()).query(OrderLine.class).list();
        List<Payment> payments = jdbc.sql("""
                        SELECT p.provider, p.status, p.amount, p.created_at
                        FROM payments p JOIN orders o ON o.id = p.order_id JOIN customers c ON c.id = o.customer_id
                        WHERE p.order_id = :id AND c.user_id = :user ORDER BY p.id
                        """).param("id", orderId).param("user", user.id()).query(Payment.class).list();
        return new Order(order, items, payments);
    }

    private static long parseCursor(String cursor) {
        try {
            if (cursor.matches("[1-9][0-9]*")) {
                return Long.parseLong(cursor);
            }
        } catch (NumberFormatException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid order cursor.");
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid order cursor.");
    }
}
