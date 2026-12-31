package com.shopsphere.catalog;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.shopsphere.ApiTest;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class CatalogTest extends ApiTest {

    @Test
    void onlyActiveStoresAndProductsArePublic() throws Exception {
        Business active = business();
        Business suspended = business();
        String hidden = unique();
        long inactive = product(active, hidden, 30);
        jdbc.sql("UPDATE products SET is_active = 0 WHERE id = ?").param(inactive).update();
        jdbc.sql("UPDATE stores SET status = 'suspended' WHERE id = ?").param(suspended.storeId()).update();
        jdbc.sql("UPDATE products SET category = ? WHERE id = ?").params(hidden, suspended.productId()).update();

        mvc.perform(get("/api/stores").param("after", String.valueOf(active.storeId() - 1)))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].id").value(active.storeId()))
                .andExpect(jsonPath("$[?(@.id == " + suspended.storeId() + ")]").isEmpty());
        mvc.perform(get("/api/stores/{slug}", active.slug())).andExpect(status().isOk())
                .andExpect(jsonPath("$.products").value(1));
        mvc.perform(get("/api/stores/{slug}/products", active.slug())).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(active.productId()));
        mvc.perform(get("/api/stores/{slug}", suspended.slug())).andExpect(status().isNotFound());
        mvc.perform(get("/api/stores/{slug}/products", suspended.slug())).andExpect(status().isNotFound());
        mvc.perform(get("/api/products/{id}", inactive)).andExpect(status().isNotFound());
        mvc.perform(get("/api/products/{id}", suspended.productId())).andExpect(status().isNotFound());
        mvc.perform(get("/api/products/{id}", active.productId())).andExpect(status().isOk())
                .andExpect(jsonPath("$.sku").value("SKU-1"));
        mvc.perform(get("/api/products").param("category", hidden)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
        mvc.perform(get("/api/categories")).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == '" + hidden + "')]").isEmpty());
    }

    @Test
    void pagesInEachSortOrderAndFiltersByCategory() throws Exception {
        Business shop = business();
        String category = unique();
        long tied = product(shop, category, 40);
        long cheap = product(shop, category, 20);
        long expensive = product(shop, unique(), 60);
        long first = shop.productId();

        assertThat(pageIds(shop, "newest")).containsExactly(expensive, cheap, tied, first);
        assertThat(pageIds(shop, "price_asc")).containsExactly(cheap, first, tied, expensive);
        assertThat(pageIds(shop, "price_desc")).containsExactly(expensive, tied, first, cheap);
        mvc.perform(get("/api/stores/{slug}/products", shop.slug()).param("category", category))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].id").value(cheap))
                .andExpect(jsonPath("$.items[1].id").value(tied));
        mvc.perform(get("/api/products").param("category", category)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(2));
        mvc.perform(get("/api/categories")).andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name == '" + category + "')].products").value(contains(2)));
    }

    @Test
    void storeListShowsTheThreeNewestActiveProducts() throws Exception {
        Business shop = business();
        Business neighbour = business();
        long second = product(shop, unique(), 10);
        long third = product(shop, unique(), 10);
        long fourth = product(shop, unique(), 10);
        jdbc.sql("UPDATE products SET is_active = 0 WHERE id = ?").param(product(shop, unique(), 10)).update();

        mvc.perform(get("/api/stores").param("after", String.valueOf(shop.storeId() - 1)).param("limit", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].newest[*].id").value(contains((int) fourth, (int) third, (int) second)))
                .andExpect(jsonPath("$[1].id").value(neighbour.storeId()))
                .andExpect(jsonPath("$[1].newest[*].id").value(contains((int) neighbour.productId())));
    }

    @Test
    void rejectsBadSortCursorAndLimit() throws Exception {
        Business shop = business();
        mvc.perform(get("/api/products").param("sort", "title")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/products").param("cursor", "9223372036854775808")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/stores/{slug}/products", shop.slug()).param("sort", "price_asc").param("cursor", "40"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/stores").param("limit", "0")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/products").param("limit", "101")).andExpect(status().isBadRequest());
    }

    private List<Long> pageIds(Business shop, String sort) throws Exception {
        List<Long> ids = new ArrayList<>();
        String cursor = null;
        for (int i = 0; i < 4; i++) {
            var request = get("/api/stores/{slug}/products", shop.slug()).param("sort", sort).param("limit", "1");
            if (cursor != null) {
                request.param("cursor", cursor);
            }
            var response = mvc.perform(request).andExpect(status().isOk())
                    .andExpect(jsonPath("$.items.length()").value(1)).andReturn().getResponse();
            var body = JsonPath.parse(response.getContentAsString());
            ids.add(body.read("$.items[0].id", Long.class));
            cursor = body.read("$.nextCursor", String.class);
            if (i < 3) {
                assertThat(cursor).isNotBlank();
            }
        }
        assertThat(cursor).isNull();
        return ids;
    }

    private long product(Business shop, String category, int price) {
        return insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, ?, 'Test Product', ?, ?, 10, NOW())
                """, shop.tenantId(), shop.storeId(), unique(), category, price);
    }
}
