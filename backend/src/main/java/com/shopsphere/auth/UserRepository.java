package com.shopsphere.auth;

import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

@Repository
class UserRepository {

    record Login(AppUser user, String passwordHash, boolean active) {
    }

    private final JdbcClient jdbc;

    UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Optional<Login> findByEmail(String email) {
        return jdbc.sql("""
                        SELECT id, email, full_name, role, tenant_id, password_hash, status
                        FROM users WHERE email = :email
                        """)
                .param("email", email)
                .query((row, n) -> new Login(
                        new AppUser(row.getLong("id"), row.getString("email"), row.getString("full_name"),
                                Role.valueOf(row.getString("role").toUpperCase()), row.getObject("tenant_id", Integer.class)),
                        row.getString("password_hash"),
                        "active".equals(row.getString("status"))))
                .optional();
    }

    long insert(String email, String passwordHash, String fullName, Role role, Integer tenantId) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.sql("""
                        INSERT INTO users (email, password_hash, full_name, role, tenant_id)
                        VALUES (:email, :hash, :name, :role, :tenant)
                        """)
                .param("email", email)
                .param("hash", passwordHash)
                .param("name", fullName)
                .param("role", role.name().toLowerCase())
                .param("tenant", tenantId)
                .update(key);
        return key.getKey().longValue();
    }

    int insertTenant(String name, String countryCode) {
        KeyHolder key = new GeneratedKeyHolder();
        jdbc.sql("INSERT INTO tenants (name, country_code, created_at) VALUES (:name, :country, NOW())")
                .param("name", name)
                .param("country", countryCode)
                .update(key);
        return key.getKey().intValue();
    }
}
