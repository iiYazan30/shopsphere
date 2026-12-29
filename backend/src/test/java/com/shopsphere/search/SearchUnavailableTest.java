package com.shopsphere.search;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import com.shopsphere.auth.Role;
import org.junit.jupiter.api.Test;
import org.springframework.test.context.TestPropertySource;

@TestPropertySource(properties = "search.url=http://127.0.0.1:1")
class SearchUnavailableTest extends ApiTest {

    @Test
    void searchReturnsAProblemAndTheCatalogueAndReadinessStillWork() throws Exception {
        mvc.perform(get("/api/search").param("q", "mug")).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.detail").value("Search is not available right now. You can still browse by category."));
        mvc.perform(get("/api/admin/search").with(as(user(Role.ADMIN, null)))).andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false));
        mvc.perform(get("/api/products")).andExpect(status().isOk());
        mvc.perform(get("/actuator/health/readiness")).andExpect(status().isOk());
    }
}
