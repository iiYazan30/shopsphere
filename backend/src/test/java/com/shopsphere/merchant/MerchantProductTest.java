package com.shopsphere.merchant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class MerchantProductTest extends ApiTest {

    @Test
    void createsEditsAndHidesAProductAndAuditsThePrice() throws Exception {
        Business shop = business();
        String body = """
                {"sku":"NEW","title":"Notebook","category":"Books","price":4.99,"stockQty":3}
                """;
        create(shop, body).andExpect(status().isCreated())
                .andExpect(jsonPath("$.sku").value("NEW")).andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.price").value(4.99)).andExpect(jsonPath("$.stockQty").value(3));
        create(shop, body).andExpect(status().isConflict());
        create(business(), body).andExpect(status().isCreated());
        long id = jdbc.sql("SELECT id FROM products WHERE store_id = ? AND sku = 'NEW'")
                .param(shop.storeId()).query(Long.class).single();
        mvc.perform(put(path(shop) + "/{id}", id).with(as(shop.merchant())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Journal","category":"Home","price":7.50,"active":false}
                                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Journal"))
                .andExpect(jsonPath("$.category").value("Home")).andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.price").value(7.5)).andExpect(jsonPath("$.stockQty").value(3));
        assertThat(jdbc.sql("""
                SELECT actor_user_id FROM audit_log
                WHERE table_name = 'products' AND row_id = ?
                  AND JSON_EXTRACT(old_values, '$.price') = 4.99 AND JSON_EXTRACT(new_values, '$.price') = 7.50
                """).param(id).query(Long.class).single()).isEqualTo(shop.merchant().id());
        mvc.perform(get("/api/products/{id}", id)).andExpect(status().isNotFound());
    }

    @Test
    void changesStockAtomicallyAndRejectsInsufficientStock() throws Exception {
        Business shop = business();
        stock(shop, -7).andExpect(status().isOk()).andExpect(jsonPath("$.stockQty").value(3));
        stock(shop, -4).andExpect(status().isConflict()).andExpect(jsonPath("$.detail", containsString("3")));
        stock(shop, 0).andExpect(status().isBadRequest());

        Callable<Void> increment = () -> {
            stock(shop, 1).andExpect(status().isOk());
            return null;
        };
        try (var requests = Executors.newVirtualThreadPerTaskExecutor()) {
            for (var result : requests.invokeAll(IntStream.range(0, 20).mapToObj(i -> increment).toList())) {
                result.get();
            }
        }
        mvc.perform(get(path(shop) + "/{id}", shop.productId()).with(as(shop.merchant())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.stockQty").value(23));
    }

    @Test
    void pagesNewestFirstAndCombinesFilters() throws Exception {
        Business shop = business();
        long active = product(shop, "Home", 5, true);
        long hidden = product(shop, "Home", 1, false);
        long latest = product(shop, "Books", 0, true);
        business();

        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("limit", "2"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(latest)).andExpect(jsonPath("$.items[1].id").value(hidden))
                .andExpect(jsonPath("$.nextCursor").value(Long.toString(hidden)));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("limit", "2").param("cursor", Long.toString(hidden)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(active)).andExpect(jsonPath("$.items[1].id").value(shop.productId()))
                .andExpect(jsonPath("$.nextCursor").value(nullValue()));
        mvc.perform(get(path(shop)).with(as(shop.merchant()))
                        .param("category", "Home").param("status", "active").param("lowStock", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(active));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("status", "hidden"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(hidden));
        mvc.perform(get(path(shop)).with(as(shop.merchant())).param("cursor", "bad"))
                .andExpect(status().isBadRequest());
    }

    private long product(Business shop, String category, int stock, boolean active) {
        return insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
                VALUES (?, ?, ?, 'Fixture', ?, 20, ?, ?, NOW())
                """, shop.tenantId(), shop.storeId(), unique(), category, stock, active);
    }

    private ResultActions create(Business shop, String body) throws Exception {
        return mvc.perform(post(path(shop)).with(as(shop.merchant())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private ResultActions stock(Business shop, int change) throws Exception {
        return mvc.perform(patch(path(shop) + "/{id}/stock", shop.productId()).with(as(shop.merchant())).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"change\":" + change + "}"));
    }

    private static String path(Business shop) {
        return "/api/merchant/stores/" + shop.storeId() + "/products";
    }
}
