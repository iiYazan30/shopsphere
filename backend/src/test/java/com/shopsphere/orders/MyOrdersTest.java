package com.shopsphere.orders;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import org.junit.jupiter.api.Test;

class MyOrdersTest extends ApiTest {

    @Test
    void pagesOnlyMyOrdersAcrossStoresAndLoadsOwnedDetails() throws Exception {
        AppUser me = user(Role.CUSTOMER, null);
        AppUser someoneElse = user(Role.CUSTOMER, null);
        Business first = business();
        Business other = business();
        Business second = business();
        link(first, me);
        link(second, me);
        link(other, someoneElse);
        insert("""
                INSERT INTO payments (tenant_id, order_id, provider, status, amount, currency, created_at)
                VALUES (?, ?, 'card', 'captured', 100, 'ILS', NOW())
                """, first.tenantId(), first.orderId());

        mvc.perform(get("/api/my/orders").with(as(me)).param("limit", "1").param("cursor", ""))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(second.orderId()))
                .andExpect(jsonPath("$.items[0].storeSlug").value(second.slug()))
                .andExpect(jsonPath("$.nextCursor").value(Long.toString(second.orderId())));
        mvc.perform(get("/api/my/orders").with(as(me)).param("limit", "1")
                        .param("cursor", Long.toString(second.orderId())))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(first.orderId()))
                .andExpect(jsonPath("$.items[0].storeSlug").value(first.slug()))
                .andExpect(jsonPath("$.nextCursor").value(nullValue()));
        mvc.perform(get("/api/my/orders/{orderId}", other.orderId()).with(as(me))).andExpect(status().isNotFound());
        mvc.perform(get("/api/my/orders/{orderId}", first.orderId()).with(as(me))).andExpect(status().isOk())
                .andExpect(jsonPath("$.order.subtotal").value(80))
                .andExpect(jsonPath("$.order.shippingFee").value(20))
                .andExpect(jsonPath("$.order.shippingCity").value("Nablus"))
                .andExpect(jsonPath("$.items[0].productId").value(first.productId()))
                .andExpect(jsonPath("$.items[0].quantity").value(2))
                .andExpect(jsonPath("$.payments[0].provider").value("card"))
                .andExpect(jsonPath("$.payments[0].amount").value(100));
        mvc.perform(get("/api/my/orders").with(as(me)).param("cursor", "bad")).andExpect(status().isBadRequest());
    }

    private void link(Business shop, AppUser owner) {
        jdbc.sql("UPDATE customers SET user_id = ? WHERE id = ?").params(owner.id(), shop.customerId()).update();
    }
}
