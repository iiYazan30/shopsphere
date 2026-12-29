package com.shopsphere.merchant;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class DashboardTest extends ApiTest {

    @Test
    void reportsOnlyThisStoresSalesWithinTheTwoPeriods() throws Exception {
        Business shop = business();
        Business other = business();
        LocalDate today = LocalDate.now();
        LocalDate from = today.minusDays(2);
        jdbc.sql("UPDATE orders SET created_at = ? WHERE id = ?").params(today.atStartOfDay(), shop.orderId()).update();
        jdbc.sql("UPDATE orders SET created_at = ? WHERE id = ?").params(today.atStartOfDay(), other.orderId()).update();
        jdbc.sql("UPDATE products SET stock_qty = 5 WHERE id = ?").param(shop.productId()).update();
        long second = insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
                VALUES (?, ?, 'SKU-2', 'Notebook', 'Books', 20, 1, 0, NOW())
                """, shop.tenantId(), shop.storeId());

        sale(shop, from, "fulfilled", 60, second, 3, 20);
        sale(shop, today, "shipped", 110, second, 4, 25);
        sale(shop, from, "delivered", 80, shop.productId(), 1, 60);
        sale(shop, today, "cancelled", 900, second, 9, 100);
        sale(shop, today, "pending", 800, second, 8, 100);
        sale(shop, from.minusDays(3), "paid", 75, second, 1, 75);
        sale(shop, from.minusDays(1), "cancelled", 900, second, 9, 100);
        sale(shop, from.minusDays(4), "paid", 900, second, 9, 100);
        sale(shop, today.plusDays(1), "paid", 900, second, 9, 100);

        mvc.perform(get("/api/merchant/stores/{storeId}/dashboard", shop.storeId())
                        .with(as(shop.merchant())).param("days", "3"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.currency").value("ILS"))
                .andExpect(jsonPath("$.from").value(from.toString())).andExpect(jsonPath("$.to").value(today.toString()))
                .andExpect(jsonPath("$.revenue").value(350)).andExpect(jsonPath("$.orders").value(4))
                .andExpect(jsonPath("$.averageOrder").value(87.5)).andExpect(jsonPath("$.previousRevenue").value(75))
                .andExpect(jsonPath("$.days.length()").value(3))
                .andExpect(jsonPath("$.days[0].date").value(from.toString()))
                .andExpect(jsonPath("$.days[0].orders").value(2)).andExpect(jsonPath("$.days[0].revenue").value(140))
                .andExpect(jsonPath("$.days[1].date").value(from.plusDays(1).toString()))
                .andExpect(jsonPath("$.days[1].orders").value(0)).andExpect(jsonPath("$.days[1].revenue").value(0))
                .andExpect(jsonPath("$.days[2].date").value(today.toString()))
                .andExpect(jsonPath("$.days[2].orders").value(2)).andExpect(jsonPath("$.days[2].revenue").value(210))
                .andExpect(jsonPath("$.statuses[*].status", containsInAnyOrder(
                        "paid", "fulfilled", "shipped", "delivered", "cancelled", "pending")))
                .andExpect(jsonPath("$.statuses[*].orders", containsInAnyOrder(1, 1, 1, 1, 1, 1)))
                .andExpect(jsonPath("$.topProducts.length()").value(2))
                .andExpect(jsonPath("$.topProducts[0].productId").value(second))
                .andExpect(jsonPath("$.topProducts[0].title").value("Notebook"))
                .andExpect(jsonPath("$.topProducts[0].category").value("Books"))
                .andExpect(jsonPath("$.topProducts[0].quantity").value(7))
                .andExpect(jsonPath("$.topProducts[0].revenue").value(160))
                .andExpect(jsonPath("$.topProducts[1].productId").value(shop.productId()))
                .andExpect(jsonPath("$.topProducts[1].quantity").value(3))
                .andExpect(jsonPath("$.topProducts[1].revenue").value(140))
                .andExpect(jsonPath("$.lowStock").value(1));
        mvc.perform(get("/api/merchant/stores/{storeId}/dashboard", shop.storeId())
                        .with(as(shop.merchant())).param("days", "91"))
                .andExpect(status().isBadRequest());
    }

    private void sale(Business shop, LocalDate date, String status, int total, long product, int quantity, int price) {
        long order = insert("""
                INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal,
                                    total, item_count, shipping_country, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, 'web', 'ILS', ?, ?, 1, 'PS', ?, ?)
                """, shop.tenantId(), shop.storeId(), shop.customerId(), unique(), status, quantity * price, total,
                date.atStartOfDay(), date.atStartOfDay());
        insert("""
                INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """, shop.tenantId(), shop.storeId(), order, product, quantity, price, quantity * price);
    }
}
