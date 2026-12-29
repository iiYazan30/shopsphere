package com.shopsphere;

import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import java.util.List;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

/**
 * The whole application against real MySQL and Redis. Each test makes its own businesses, so nothing has to be
 * cleaned up between tests and their order does not matter.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class ApiTest {

    /** A business with one store that has one customer, one product and one order of two pieces. */
    public record Business(AppUser merchant, int tenantId, int storeId, String slug, long customerId, long productId,
                           long orderId) {
    }

    @Autowired
    protected MockMvc mvc;
    @Autowired
    protected JdbcClient jdbc;

    protected static RequestPostProcessor as(AppUser user) {
        return SecurityMockMvcRequestPostProcessors.authentication(UsernamePasswordAuthenticationToken.authenticated(
                user, null, List.of(new SimpleGrantedAuthority("ROLE_" + user.role()))));
    }

    protected AppUser user(Role role, Integer tenantId) {
        String email = unique() + "@example.test";
        long id = insert("INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES (?, 'x', 'Test User', ?, ?)",
                email, role.name().toLowerCase(), tenantId);
        return new AppUser(id, email, "Test User", role, tenantId);
    }

    protected Business business() {
        String key = unique();
        int tenant = (int) insert("INSERT INTO tenants (name, country_code, created_at) VALUES (?, 'PS', NOW())", key);
        int store = (int) insert("INSERT INTO stores (tenant_id, name, slug, currency, created_at) VALUES (?, ?, ?, 'ILS', NOW())",
                tenant, "Store " + key, key);
        long customer = insert("""
                INSERT INTO customers (tenant_id, store_id, email, first_name, last_name, country_code, created_at)
                VALUES (?, ?, ?, 'Rana', 'Khalil', 'PS', NOW())""", tenant, store, key + "@example.test");
        long product = insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, 'SKU-1', 'Ceramic Mug', 'Home', 40, 10, NOW())""", tenant, store);
        long order = insert("""
                INSERT INTO orders (tenant_id, store_id, customer_id, order_number, status, channel, currency, subtotal,
                  shipping_fee, total, item_count, shipping_city, shipping_country, created_at, updated_at)
                VALUES (?, ?, ?, ?, 'paid', 'web', 'ILS', 80, 20, 100, 1, 'Nablus', 'PS', NOW(), NOW())""",
                tenant, store, customer, key);
        insert("""
                INSERT INTO order_items (tenant_id, store_id, order_id, product_id, quantity, unit_price, line_total)
                VALUES (?, ?, ?, ?, 2, 40, 80)""", tenant, store, order, product);
        return new Business(user(Role.MERCHANT, tenant), tenant, store, key, customer, product, order);
    }

    protected long insert(String sql, Object... values) {
        var key = new GeneratedKeyHolder();
        jdbc.sql(sql).params(values).update(key);
        return key.getKey().longValue();
    }

    protected static String unique() {
        return "t" + UUID.randomUUID().toString().replace("-", "").substring(0, 15);
    }
}
