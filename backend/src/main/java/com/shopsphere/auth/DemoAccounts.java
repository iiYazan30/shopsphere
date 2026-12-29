package com.shopsphere.auth;

import java.util.List;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Accounts for the demo, with the password DEMO_PASSWORD from .env. Runs only with the "demo" profile, and only
 * creates what is missing. The merchants own existing stores of the dataset; the customer takes over the busiest
 * customer of stores 1, 2 and 3, so "my orders" is not empty.
 */
@Component
@Profile("demo")
class DemoAccounts implements ApplicationRunner {

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final JdbcClient jdbc;
    private final String password;

    DemoAccounts(UserRepository users, PasswordEncoder passwords, JdbcClient jdbc,
                 @Value("${DEMO_PASSWORD}") String password) {
        this.users = users;
        this.passwords = passwords;
        this.jdbc = jdbc;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        create("admin@demo.test", "Demo Admin", Role.ADMIN, null);
        create("merchant1@demo.test", "Demo Merchant One", Role.MERCHANT, 1);
        create("merchant2@demo.test", "Demo Merchant Two", Role.MERCHANT, 2);
        if (create("customer@demo.test", "Demo Customer", Role.CUSTOMER, null)) {
            long userId = users.findByEmail("customer@demo.test").orElseThrow().user().id();
            for (int store : List.of(1, 2, 3)) {
                jdbc.sql("""
                                UPDATE customers SET user_id = :user WHERE id = (
                                  SELECT customer_id FROM orders WHERE store_id = :store
                                  GROUP BY customer_id ORDER BY COUNT(*) DESC, customer_id LIMIT 1)
                                """)
                        .param("user", userId)
                        .param("store", store)
                        .update();
            }
        }
    }

    private boolean create(String email, String name, Role role, Integer tenantId) {
        if (users.findByEmail(email).isPresent()) {
            return false;
        }
        users.insert(email, passwords.encode(password), name, role, tenantId);
        LoggerFactory.getLogger(DemoAccounts.class).info("Created demo account {}", email);
        return true;
    }
}
