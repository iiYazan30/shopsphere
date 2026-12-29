package com.shopsphere.admin;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
class AdminController {

    record StoreRow(int id, String name, String slug, String status, String currency, String business, String plan) {
    }

    private final JdbcClient jdbc;

    AdminController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Pages by id ("the next 50 after store 120"), which stays fast on any page. */
    @GetMapping("/stores")
    List<StoreRow> stores(@RequestParam(defaultValue = "0") @Min(0) int after,
                          @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit) {
        return jdbc.sql("""
                        SELECT s.id, s.name, s.slug, s.status, s.currency, t.name AS business, t.plan
                        FROM stores s JOIN tenants t ON t.id = s.tenant_id
                        WHERE s.id > :after ORDER BY s.id LIMIT :limit
                        """)
                .param("after", after)
                .param("limit", limit)
                .query(StoreRow.class)
                .list();
    }
}
