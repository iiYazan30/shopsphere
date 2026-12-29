package com.shopsphere.checkout;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** A business() sells one product at 40 with 10 in stock. Shipping is 4.99. */
class CheckoutTest extends ApiTest {

    @Autowired
    private PlatformTransactionManager transactions;

    private void addToCart(AppUser user, long product, int quantity) throws Exception {
        mvc.perform(put("/api/cart/items/" + product).with(csrf()).with(as(user))
                .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":" + quantity + "}")).andExpect(status().isOk());
    }

    private ResultActions checkout(AppUser user, String key, String total, String method) throws Exception {
        return mvc.perform(post("/api/checkout").with(csrf()).with(as(user)).header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON).content("""
                        {"paymentMethod":"%s","expectedTotal":%s,"city":"Nablus","countryCode":"PS"}""".formatted(method, total)));
    }

    private static String key() {
        return UUID.randomUUID().toString();
    }

    private long count(String sql, Object... values) {
        return jdbc.sql(sql).params(values).query(Long.class).single();
    }

    private long stock(long product) {
        return count("SELECT stock_qty FROM products WHERE id = ?", product);
    }

    private long orders(Business business) {
        return count("SELECT COUNT(*) FROM orders WHERE store_id = ? AND id <> ?", business.storeId(), business.orderId());
    }

    private <T> List<T> together(List<Callable<T>> tasks) throws Exception {
        try (var pool = Executors.newFixedThreadPool(32)) {
            return pool.invokeAll(tasks).stream().map(future -> {
                try {
                    return future.get();
                } catch (Exception e) {
                    throw new IllegalStateException(e);
                }
            }).toList();
        }
    }

    @Test
    void writesStockOrderLinesAndPaymentAndEmptiesTheCart() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        addToCart(customer, shop.productId(), 3);
        checkout(customer, key(), "124.99", "card").andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("paid")).andExpect(jsonPath("$.total").value(124.99));

        assertThat(stock(shop.productId())).isEqualTo(7);
        assertThat(count("""
                SELECT COUNT(*) FROM orders o JOIN customers c ON c.id = o.customer_id
                JOIN order_items i ON i.order_id = o.id AND i.store_id = o.store_id AND i.quantity = 3 AND i.line_total = 120
                JOIN payments p ON p.order_id = o.id AND p.status = 'captured' AND p.amount = o.total
                WHERE c.user_id = ? AND o.subtotal = 120 AND o.shipping_fee = 4.99 AND o.item_count = 1""", customer.id())).isEqualTo(1);
        mvc.perform(get("/api/cart").with(as(customer))).andExpect(jsonPath("$.itemCount").value(0));
        mvc.perform(get("/api/my/orders").with(as(customer))).andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test
    void cashOnDeliveryIsNotPaidYet() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        addToCart(customer, shop.productId(), 1);
        checkout(customer, key(), "44.99", "cod").andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("pending"));
        assertThat(count("""
                SELECT COUNT(*) FROM payments p JOIN orders o ON o.id = p.order_id
                WHERE o.store_id = ? AND p.provider = 'cod' AND p.status = 'authorized'""", shop.storeId())).isEqualTo(1);
    }

    @Test
    void theLastProductMissingUndoesEverything() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        long second = insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, 'SKU-2', 'Olive Oil', 'Grocery', 10, 1, NOW())""", shop.tenantId(), shop.storeId());
        addToCart(customer, shop.productId(), 2);
        addToCart(customer, second, 1);
        jdbc.sql("UPDATE products SET stock_qty = 0 WHERE id = ?").param(second).update();
        String key = key();
        checkout(customer, key, "94.99", "card").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail").value("Olive Oil is not available in this quantity any more."));
        assertThat(stock(shop.productId())).isEqualTo(10);
        assertThat(orders(shop)).isZero();
        mvc.perform(get("/api/cart").with(as(customer))).andExpect(jsonPath("$.itemCount").value(3));

        // The failed attempt did not use up its key.
        jdbc.sql("UPDATE products SET stock_qty = 1 WHERE id = ?").param(second).update();
        checkout(customer, key, "94.99", "card").andExpect(status().isCreated());
    }

    @Test
    void aChangedPriceIsShownBeforeItIsPaid() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        addToCart(customer, shop.productId(), 1);
        jdbc.sql("UPDATE products SET price = 50 WHERE id = ?").param(shop.productId()).update();
        checkout(customer, key(), "44.99", "card").andExpect(status().isConflict());
        assertThat(stock(shop.productId())).isEqualTo(10);
        checkout(customer, key(), "54.99", "card").andExpect(status().isCreated());
    }

    @Test
    void suspendedStoreAndEmptyCartAreRefused() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        checkout(customer, key(), "4.99", "card").andExpect(status().isConflict());
        addToCart(customer, shop.productId(), 1);
        jdbc.sql("UPDATE stores SET status = 'suspended' WHERE id = ?").param(shop.storeId()).update();
        checkout(customer, key(), "44.99", "card").andExpect(status().isConflict());
        assertThat(orders(shop)).isZero();
    }

    @Test
    void theSameRequestTwentyTimesAtOnceIsOneOrder() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        addToCart(customer, shop.productId(), 1);
        String key = key();
        List<String> answers = together(IntStream.range(0, 20).<Callable<String>>mapToObj(i -> () -> {
            var response = checkout(customer, key, "44.99", "card").andReturn().getResponse();
            return response.getStatus() + response.getContentAsString();
        }).toList());
        assertThat(answers).filteredOn(answer -> answer.startsWith("201")).hasSize(1);
        assertThat(answers.stream().map(answer -> answer.substring(3)).distinct()).hasSize(1);
        assertThat(orders(shop)).isEqualTo(1);
        assertThat(stock(shop.productId())).isEqualTo(9);
    }

    @Test
    void anExistingCustomerWithTheSameEmailIsNotTakenOver() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        jdbc.sql("UPDATE customers SET email = ? WHERE id = ?").params(customer.email(), shop.customerId()).update();
        addToCart(customer, shop.productId(), 1);
        checkout(customer, key(), "44.99", "card").andExpect(status().isCreated());
        assertThat(count("SELECT COUNT(*) FROM customers WHERE id = ? AND user_id IS NULL", shop.customerId())).isEqualTo(1);
    }

    /**
     * Makes a deadlock on purpose: this test holds the second product and asks for the first, while the checkout holds
     * the first and waits for the second. MySQL cancels the one that changed fewer rows, which is the checkout.
     */
    @Test
    void aCheckoutCancelledByADeadlockIsTriedAgain() throws Exception {
        Business shop = business();
        AppUser customer = user(Role.CUSTOMER, null);
        long second = insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, 'SKU-2', 'Olive Oil', 'Grocery', 10, 5, NOW())""", shop.tenantId(), shop.storeId());
        addToCart(customer, shop.productId(), 1);
        addToCart(customer, second, 1);
        try (var pool = Executors.newSingleThreadExecutor()) {
            var answer = new TransactionTemplate(transactions).execute(tx -> {
                for (int i = 0; i < 50; i++) {
                    insert("INSERT INTO tenants (name, country_code, created_at) VALUES ('Heavy', 'PS', NOW())");
                }
                setStock(second, 4);
                var checkout = pool.submit(() -> checkout(customer, key(), "54.99", "card").andReturn().getResponse().getStatus());
                sleep(500); // the checkout now holds the first product and waits for the second
                setStock(shop.productId(), 8);
                assertThat(checkout.isDone()).isFalse();
                return checkout;
            });
            assertThat(answer.get()).isEqualTo(201);
        }
        assertThat(stock(shop.productId())).isEqualTo(7);
        assertThat(stock(second)).isEqualTo(3);
        assertThat(orders(shop)).isEqualTo(1);
    }

    private void setStock(long product, int stock) {
        jdbc.sql("UPDATE products SET stock_qty = ? WHERE id = ?").params(stock, product).update();
    }

    private static void sleep(long milliseconds) {
        try {
            Thread.sleep(milliseconds);
        } catch (InterruptedException e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void threeHundredTwentyCustomersForAHundredPieces() throws Exception {
        Business shop = business();
        jdbc.sql("UPDATE products SET stock_qty = 100 WHERE id = ?").param(shop.productId()).update();
        List<AppUser> customers = IntStream.range(0, 320).mapToObj(i -> user(Role.CUSTOMER, null)).toList();
        for (AppUser customer : customers) {
            addToCart(customer, shop.productId(), 1);
        }
        List<Integer> answers = together(customers.stream().<Callable<Integer>>map(customer -> () ->
                checkout(customer, key(), "44.99", "card").andReturn().getResponse().getStatus()).toList());
        assertThat(answers).filteredOn(answer -> answer == 201).hasSize(100);
        assertThat(answers).filteredOn(answer -> answer == 409).hasSize(220);
        assertThat(stock(shop.productId())).isZero();
        assertThat(orders(shop)).isEqualTo(100);
        assertThat(count("SELECT SUM(quantity) FROM order_items WHERE product_id = ? AND order_id <> ?", shop.productId(), shop.orderId())).isEqualTo(100);
    }
}
