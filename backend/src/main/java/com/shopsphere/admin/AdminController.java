package com.shopsphere.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private static final String STATUSES = "active|suspended";
    private static final String STORES = """
            SELECT s.id, s.name, s.slug, s.status, s.currency, t.name AS business, t.plan
            FROM stores s JOIN tenants t ON t.id = s.tenant_id
            """;

    record StoreRow(int id, String name, String slug, String status, String currency, String business, String plan) {
    }

    record StatusChange(@NotNull @Pattern(regexp = STATUSES) String status) {}

    private final JdbcClient jdbc;

    AdminController(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Pages by id ("the next 50 after store 120"), which stays fast on any page. */
    @GetMapping("/stores")
    List<StoreRow> stores(@RequestParam(defaultValue = "0") @Min(0) int after,
                          @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit,
                          @RequestParam(required = false) @Pattern(regexp = STATUSES) String status,
                          @RequestParam(required = false) String q) {
        var query = jdbc.sql(STORES + "WHERE s.id > :after "
                + (status == null ? "" : "AND s.status = :status ")
                + (q == null ? "" : "AND s.name LIKE :name ESCAPE '!' ")
                + "ORDER BY s.id LIMIT :limit").param("after", after).param("limit", limit);
        if (status != null) {
            query.param("status", status);
        }
        if (q != null) {
            query.param("name", "%" + q.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%");
        }
        return query.query(StoreRow.class).list();
    }

    @PatchMapping("/stores/{storeId}/status")
    @Transactional
    public StoreRow changeStatus(@PathVariable int storeId, @Valid @RequestBody StatusChange body) {
        jdbc.sql("UPDATE stores SET status = :status WHERE id = :id")
                .param("status", body.status()).param("id", storeId).update();
        return jdbc.sql(STORES + "WHERE s.id = :id").param("id", storeId).query(StoreRow.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }
}
