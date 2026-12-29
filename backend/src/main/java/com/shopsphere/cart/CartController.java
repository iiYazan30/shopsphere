package com.shopsphere.cart;

import com.shopsphere.auth.AppUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/cart")
public class CartController {

    public static final BigDecimal SHIPPING_FEE = new BigDecimal("4.99");
    private static final String TTL_SECONDS = Long.toString(Duration.ofDays(30).toSeconds());
    private static final DefaultRedisScript<Long> SET_QUANTITY = new DefaultRedisScript<>("""
            local store = redis.call('HGET', KEYS[1], 'store')
            if store and store ~= ARGV[1] then
                if ARGV[4] ~= 'true' then return 0 end
                redis.call('DEL', KEYS[1])
            elseif store and redis.call('HGET', KEYS[1], ARGV[2]) == ARGV[3] then
                return 1
            end
            redis.call('HSET', KEYS[1], 'store', ARGV[1], ARGV[2], ARGV[3])
            redis.call('EXPIRE', KEYS[1], ARGV[5])
            return 1
            """, Long.class);
    private static final DefaultRedisScript<Long> REMOVE_ITEM = new DefaultRedisScript<>("""
            local removed = redis.call('HDEL', KEYS[1], ARGV[1])
            if removed == 1 then
                if redis.call('HLEN', KEYS[1]) == 1 then
                    redis.call('DEL', KEYS[1])
                else
                    redis.call('EXPIRE', KEYS[1], ARGV[2])
                end
            end
            return removed
            """, Long.class);

    record Quantity(@Min(1) @Max(99) int quantity) {}
    record Store(long id, String name, String slug, String currency) {}
    record Item(long productId, String title, String category, BigDecimal unitPrice, int quantity,
                BigDecimal lineTotal, int stockQty, boolean available) {}
    record Cart(Store store, List<Item> items, long itemCount, BigDecimal subtotal, BigDecimal shippingFee,
                BigDecimal total) {
        static Cart of(Store store, List<Item> items, long itemCount, BigDecimal subtotal) {
            BigDecimal fee = subtotal.signum() == 0 ? BigDecimal.ZERO : SHIPPING_FEE;
            return new Cart(store, items, itemCount, subtotal, fee, subtotal.add(fee));
        }
    }

    record Stock(long storeId, int stockQty) {}
    record CartRow(long storeId, String name, String slug, String currency, String status,
                   Long productId, String title, String category, BigDecimal price, Integer stockQty,
                   Boolean active) {}

    private final StringRedisTemplate redis;
    private final JdbcClient jdbc;
    private final CartStorage storage;

    CartController(StringRedisTemplate redis, JdbcClient jdbc, CartStorage storage) {
        this.redis = redis;
        this.jdbc = jdbc;
        this.storage = storage;
    }

    @GetMapping
    Cart cart(@AuthenticationPrincipal AppUser user) {
        return read(user);
    }

    @PutMapping("/items/{productId}")
    Cart setQuantity(@AuthenticationPrincipal AppUser user, @PathVariable long productId,
                     @Valid @RequestBody Quantity body, @RequestParam(defaultValue = "false") boolean replace) {
        Stock product = jdbc.sql("""
                        SELECT p.store_id, p.stock_qty FROM products p JOIN stores s ON s.id = p.store_id
                        WHERE p.id = :id AND p.is_active = 1 AND s.status = 'active'
                        """).param("id", productId).query(Stock.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
        if (body.quantity() > product.stockQty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only " + product.stockQty() + " left in stock.");
        }
        String key = CartStorage.key(user);
        long updated = redis.execute(SET_QUANTITY, List.of(key), Long.toString(product.storeId()),
                Long.toString(productId), Integer.toString(body.quantity()), Boolean.toString(replace), TTL_SECONDS);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "The cart holds items from another store.");
        }
        return read(user);
    }

    @DeleteMapping("/items/{productId}")
    Cart remove(@AuthenticationPrincipal AppUser user, @PathVariable long productId) {
        String key = CartStorage.key(user);
        redis.execute(REMOVE_ITEM, List.of(key), Long.toString(productId), TTL_SECONDS);
        return read(user);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void empty(@AuthenticationPrincipal AppUser user) {
        redis.delete(CartStorage.key(user));
    }

    private Cart read(AppUser user) {
        CartStorage.Contents cart = storage.read(user);
        if (cart.isEmpty()) {
            return Cart.of(null, List.of(), 0, BigDecimal.ZERO);
        }
        Map<Long, Integer> quantities = cart.quantities();
        List<CartRow> rows = jdbc.sql("""
                        SELECT s.id AS store_id, s.name, s.slug, s.currency, s.status,
                               p.id AS product_id, p.title, p.category, p.price, p.stock_qty, p.is_active = 1 AS active
                        FROM stores s LEFT JOIN products p ON p.store_id = s.id AND p.id IN (:ids)
                        WHERE s.id = :store
                        """).param("ids", quantities.keySet()).param("store", cart.storeId()).query(CartRow.class).list();
        CartRow first = rows.isEmpty() ? null : rows.getFirst();
        Store store = first == null ? null : new Store(first.storeId(), first.name(), first.slug(), first.currency());
        Map<Long, CartRow> products = new HashMap<>();
        for (CartRow row : rows) {
            if (row.productId() != null) {
                products.put(row.productId(), row);
            }
        }

        List<Item> items = new ArrayList<>();
        BigDecimal subtotal = BigDecimal.ZERO;
        long itemCount = 0;
        for (var entry : quantities.entrySet()) {
            long id = entry.getKey();
            int quantity = entry.getValue();
            itemCount += quantity;
            CartRow product = products.get(id);
            if (product == null) {
                items.add(new Item(id, null, null, null, quantity, null, 0, false));
                continue;
            }
            boolean available = product.status().equals("active") && product.active() && product.stockQty() >= quantity;
            BigDecimal total = product.price().multiply(BigDecimal.valueOf(quantity));
            items.add(new Item(id, product.title(), product.category(), product.price(), quantity, total,
                    product.stockQty(), available));
            if (available) {
                subtotal = subtotal.add(total);
            }
        }
        return Cart.of(store, items, itemCount, subtotal);
    }
}
