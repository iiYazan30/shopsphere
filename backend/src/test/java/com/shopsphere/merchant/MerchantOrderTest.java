package com.shopsphere.merchant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.allOf;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class MerchantOrderTest extends ApiTest {

    @Test
    void followsEveryAllowedTransitionAndUpdatesPayments() throws Exception {
        Business shop = business();
        String[][] transitions = {
                {"pending", "paid", "authorized", "captured"},
                {"pending", "fulfilled", "authorized", "authorized"},
                {"pending", "cancelled", "authorized", "failed"},
                {"paid", "fulfilled", "captured", "captured"},
                {"paid", "cancelled", "captured", "refunded"},
                {"fulfilled", "shipped", "authorized", "authorized"},
                {"fulfilled", "cancelled", "captured", "refunded"},
                {"shipped", "delivered", "authorized", "captured"},
                {"delivered", "refunded", "captured", "refunded"}
        };
        for (String[] edge : transitions) {
            long order = order(shop, edge[0], LocalDateTime.of(2025, 2, 1, 12, 0));
            payment(shop, order, edge[2]);
            transition(shop, order, edge[1]).andExpect(status().isOk())
                    .andExpect(jsonPath("$.order.status").value(edge[1]))
                    .andExpect(jsonPath("$.payments[0].status").value(edge[3]))
                    .andExpect(jsonPath("$.payments[0].provider").value("card"))
                    .andExpect(jsonPath("$.payments[0].amount").value(100))
                    .andExpect(jsonPath("$.payments[0].createdAt").isString());
            mvc.perform(get(path(shop) + "/{id}", order).with(as(shop.merchant())))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.payments[0].status").value(edge[3]));
        }
        transition(shop, shop.orderId(), "delivered").andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail", allOf(containsString("paid"), containsString("delivered"))));
        transition(shop, shop.orderId(), "unknown").andExpect(status().isBadRequest());
    }

    @Test
    void concurrentCancellationRestoresBothLinesOnlyOnceAndRefundsThePayment() throws Exception {
        Business shop = business();
        payment(shop, shop.orderId(), "captured");
        payment(shop, shop.orderId(), "authorized");
        insert("""
                INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)
                VALUES (?, ?, ?, ?, 3, 40, 120)
                """, shop.tenantId(), shop.storeId(), shop.orderId(), shop.productId());

        Callable<Integer> cancel = () -> transition(shop, shop.orderId(), "cancelled")
                .andReturn().getResponse().getStatus();
        try (var requests = Executors.newVirtualThreadPerTaskExecutor()) {
            var results = requests.invokeAll(List.of(cancel, cancel));
            assertThat(List.of(results.get(0).get(), results.get(1).get())).containsExactlyInAnyOrder(200, 409);
        }
        assertThat(jdbc.sql("SELECT stock_qty FROM products WHERE id = ?")
                .param(shop.productId()).query(Integer.class).single()).isEqualTo(15);
        mvc.perform(get(path(shop) + "/{id}", shop.orderId()).with(as(shop.merchant())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.order.status").value("cancelled"))
                .andExpect(jsonPath("$.payments[0].status").value("refunded"))
                .andExpect(jsonPath("$.payments[1].status").value("failed"));
    }

    @Test
    void pagesEqualTimestampsByIdAndFiltersStatus() throws Exception {
        Business shop = business();
        LocalDateTime time = LocalDateTime.of(2025, 2, 1, 12, 34, 56);
        jdbc.sql("UPDATE orders SET created_at = ? WHERE id = ?").params(time, shop.orderId()).update();
        long older = order(shop, "pending", time.minusDays(1));
        long latest = order(shop, "pending", time);
        order(business(), "pending", time);
        String cursor = time + "_" + latest;

        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("limit", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(latest))
                .andExpect(jsonPath("$.items[0].customerName").value("Rana Khalil"))
                .andExpect(jsonPath("$.items[0].itemCount").value(1))
                .andExpect(jsonPath("$.nextCursor").value(cursor));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("cursor", cursor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(shop.orderId()))
                .andExpect(jsonPath("$.items[1].id").value(older))
                .andExpect(jsonPath("$.nextCursor").value(nullValue()));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("status", "pending"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(latest)).andExpect(jsonPath("$.items[1].id").value(older));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("status", "unknown"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("cursor", "2025-02-30T12:00_1"))
                .andExpect(status().isBadRequest());
    }

    private long order(Business shop, String status, LocalDateTime time) {
        return insert("""
                INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal,
                                    total, item_count, shipping_country, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'web', 'ILS', 100, 100, 1, 'PS', ?, ?)
                """, shop.tenantId(), shop.storeId(), shop.customerId(), unique(), status, time, time);
    }

    private void payment(Business shop, long orderId, String status) {
        insert("""
                INSERT INTO payments (tenant_id, order_id, provider, status, amount, currency, created_at)
                VALUES (?, ?, 'card', ?, 100, 'ILS', NOW())
                """, shop.tenantId(), orderId, status);
    }

    private ResultActions transition(Business shop, long orderId, String status) throws Exception {
        return mvc.perform(patch(path(shop) + "/{id}/status", orderId).with(as(shop.merchant())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"" + status + "\"}"));
    }

    private static String path(Business shop) {
        return "/api/merchant/stores/" + shop.storeId() + "/orders";
    }
}
