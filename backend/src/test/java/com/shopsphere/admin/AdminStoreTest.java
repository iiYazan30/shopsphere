package com.shopsphere.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class AdminStoreTest extends ApiTest {

    @Test
    void suspendsAndReactivatesAStoreAndAuditsTheAdmin() throws Exception {
        Business shop = business();
        AppUser admin = user(Role.ADMIN, null);
        mvc.perform(get("/api/stores/{slug}", shop.slug())).andExpect(status().isOk());
        change(admin, shop.storeId(), "suspended").andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(shop.storeId())).andExpect(jsonPath("$.status").value("suspended"));
        change(admin, shop.storeId(), "suspended").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("suspended"));
        mvc.perform(get("/api/stores/{slug}", shop.slug())).andExpect(status().isNotFound());
        change(admin, shop.storeId(), "active").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("active"));
        mvc.perform(get("/api/stores/{slug}", shop.slug())).andExpect(status().isOk());

        assertThat(jdbc.sql("""
                SELECT actor_user_id FROM audit_log WHERE table_name = 'stores' AND row_id = ?
                  AND JSON_UNQUOTE(JSON_EXTRACT(new_values, '$.status')) IN ('active', 'suspended')
                ORDER BY id
                """).param(shop.storeId()).query(Long.class).list()).containsExactly(admin.id(), admin.id());
        change(admin, 0, "suspended").andExpect(status().isNotFound());
        change(admin, shop.storeId(), "unknown").andExpect(status().isBadRequest());
    }

    @Test
    void filtersByStatusAndLiteralNameSubstring() throws Exception {
        AppUser admin = user(Role.ADMIN, null);
        Business suspended = business();
        Business active = business();
        String prefix = unique();
        jdbc.sql("UPDATE stores SET name = ? WHERE id = ?")
                .params("Store " + prefix + "%_! end", suspended.storeId()).update();
        jdbc.sql("UPDATE stores SET name = ? WHERE id = ?")
                .params("Store " + prefix + "abc! end", active.storeId()).update();
        change(admin, suspended.storeId(), "suspended").andExpect(status().isOk());

        mvc.perform(get("/api/admin/stores").with(as(admin)).param("q", prefix + "%_!"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(suspended.storeId()));
        mvc.perform(get("/api/admin/stores").with(as(admin)).param("q", prefix).param("status", "active"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(active.storeId()));
        mvc.perform(get("/api/admin/stores").with(as(admin)).param("q", prefix).param("status", "suspended"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(suspended.storeId()));
        mvc.perform(get("/api/admin/stores").with(as(admin)).param("status", "unknown"))
                .andExpect(status().isBadRequest());
    }

    private ResultActions change(AppUser admin, int store, String status) throws Exception {
        return mvc.perform(patch("/api/admin/stores/{storeId}/status", store).with(as(admin)).with(csrf())
                .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"" + status + "\"}"));
    }
}
