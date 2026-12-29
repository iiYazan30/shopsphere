package com.shopsphere.cart;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.shopsphere.ApiTest;
import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class CartTest extends ApiTest {

    @Autowired
    private StringRedisTemplate redis;

    @Test
    void addsChangesRemovesAndClearsItemsPerUser() throws Exception {
        AppUser me = user(Role.CUSTOMER, null);
        AppUser other = user(Role.CUSTOMER, null);
        Business shop = business();
        long second = product(shop);
        String key = "cart:" + me.id();

        set(me, second, 1, false).andExpect(status().isOk());
        set(me, shop.productId(), 2, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.store.id").value(shop.storeId()))
                .andExpect(jsonPath("$.items[0].productId").value(shop.productId()))
                .andExpect(jsonPath("$.items[1].productId").value(second))
                .andExpect(jsonPath("$.itemCount").value(3))
                .andExpect(jsonPath("$.subtotal").value(120));
        redis.expire(key, Duration.ofMinutes(1));
        set(me, second, 3, false).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[1].quantity").value(3))
                .andExpect(jsonPath("$.itemCount").value(5));
        assertThat(redis.getExpire(key, TimeUnit.DAYS)).isBetween(29L, 30L);
        cart(other).andExpect(jsonPath("$.store").value(nullValue())).andExpect(jsonPath("$.items").isEmpty());
        set(other, second, 1, false).andExpect(status().isOk());
        remove(me, shop.productId()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(second));
        remove(me, second).andExpect(status().isOk()).andExpect(jsonPath("$.store").value(nullValue()))
                .andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.itemCount").value(0));
        assertThat(redis.hasKey(key)).isFalse();
        cart(other).andExpect(jsonPath("$.itemCount").value(1));
        mvc.perform(delete("/api/cart").with(as(other)).with(csrf())).andExpect(status().isNoContent());
        cart(other).andExpect(jsonPath("$.store").value(nullValue())).andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void enforcesStockAndRequiresExplicitStoreReplacement() throws Exception {
        AppUser me = user(Role.CUSTOMER, null);
        Business first = business();
        Business second = business();

        set(me, 0, 1, false).andExpect(status().isNotFound());
        set(me, first.productId(), 0, false).andExpect(status().isBadRequest());
        set(me, first.productId(), 11, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Only 10 left in stock."));
        set(me, first.productId(), 1, false).andExpect(status().isOk());
        set(me, second.productId(), 1, false).andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("The cart holds items from another store."));
        cart(me).andExpect(jsonPath("$.store.id").value(first.storeId()));
        set(me, second.productId(), 2, true).andExpect(status().isOk())
                .andExpect(jsonPath("$.store.id").value(second.storeId()))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].productId").value(second.productId()));
    }

    @Test
    void readsCurrentPricesStockAndAvailabilityFromMysql() throws Exception {
        AppUser me = user(Role.CUSTOMER, null);
        Business shop = business();
        long second = product(shop);
        set(me, shop.productId(), 2, false).andExpect(status().isOk());
        set(me, second, 1, false).andExpect(status().isOk());
        jdbc.sql("UPDATE products SET price = 55.25 WHERE id = ?").param(shop.productId()).update();
        cart(me).andExpect(jsonPath("$.items[0].unitPrice").value(55.25))
                .andExpect(jsonPath("$.items[0].lineTotal").value(110.50))
                .andExpect(jsonPath("$.subtotal").value(150.50));
        jdbc.sql("UPDATE products SET is_active = 0 WHERE id = ?").param(shop.productId()).update();
        cart(me).andExpect(jsonPath("$.items[0].available").value(false))
                .andExpect(jsonPath("$.items[1].available").value(true))
                .andExpect(jsonPath("$.itemCount").value(3)).andExpect(jsonPath("$.subtotal").value(40));
        set(me, shop.productId(), 1, false).andExpect(status().isNotFound());
        jdbc.sql("UPDATE products SET stock_qty = 0 WHERE id = ?").param(second).update();
        cart(me).andExpect(jsonPath("$.items[1].stockQty").value(0))
                .andExpect(jsonPath("$.items[1].available").value(false)).andExpect(jsonPath("$.subtotal").value(0));
        jdbc.sql("UPDATE products SET stock_qty = 10 WHERE id = ?").param(second).update();
        jdbc.sql("UPDATE stores SET status = 'suspended' WHERE id = ?").param(shop.storeId()).update();
        cart(me).andExpect(jsonPath("$.store.id").value(shop.storeId()))
                .andExpect(jsonPath("$.items[1].available").value(false)).andExpect(jsonPath("$.subtotal").value(0));
        set(me, second, 1, false).andExpect(status().isNotFound());
    }

    @Test
    void parallelPutsKeepItemsFromOnlyOneStore() throws Exception {
        AppUser me = user(Role.CUSTOMER, null);
        Business first = business();
        Business second = business();
        List<Long> firstProducts = new ArrayList<>();
        List<Long> secondProducts = new ArrayList<>();
        for (int i = 0; i < 10; i++) {
            firstProducts.add(product(first));
            secondProducts.add(product(second));
        }
        List<Long> products = new ArrayList<>(firstProducts);
        products.addAll(secondProducts);
        var start = new CyclicBarrier(products.size());
        List<Future<Integer>> results = new ArrayList<>();
        try (var pool = Executors.newFixedThreadPool(products.size())) {
            for (long id : products) {
                results.add(pool.submit(() -> {
                    start.await(10, TimeUnit.SECONDS);
                    return set(me, id, 1, false).andReturn().getResponse().getStatus();
                }));
            }
            List<Integer> statuses = new ArrayList<>();
            for (var result : results) {
                statuses.add(result.get(20, TimeUnit.SECONDS));
            }
            assertThat(statuses).containsOnly(200, 409);
            assertThat(statuses.stream().filter(code -> code == 200).count()).isEqualTo(10);
        }

        var body = JsonPath.parse(cart(me).andReturn().getResponse().getContentAsString());
        int winningStore = body.read("$.store.id", Integer.class);
        assertThat(winningStore).isIn(first.storeId(), second.storeId());
        List<Long> expected = winningStore == first.storeId() ? firstProducts : secondProducts;
        assertThat(body.read("$.items.length()", Integer.class)).isEqualTo(expected.size());
        for (int i = 0; i < expected.size(); i++) {
            assertThat(body.read("$.items[" + i + "].productId", Long.class)).isEqualTo(expected.get(i));
        }
    }

    private ResultActions set(AppUser user, long product, int quantity, boolean replace) throws Exception {
        return mvc.perform(put("/api/cart/items/{productId}", product).with(as(user)).with(csrf())
                .param("replace", Boolean.toString(replace)).contentType(MediaType.APPLICATION_JSON)
                .content("{\"quantity\":" + quantity + "}"));
    }

    private ResultActions cart(AppUser user) throws Exception {
        return mvc.perform(get("/api/cart").with(as(user))).andExpect(status().isOk());
    }

    private ResultActions remove(AppUser user, long product) throws Exception {
        return mvc.perform(delete("/api/cart/items/{productId}", product).with(as(user)).with(csrf()));
    }

    private long product(Business shop) {
        return insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, ?, 'Test Product', 'Home', 40, 10, NOW())
                """, shop.tenantId(), shop.storeId(), unique());
    }
}
