package com.shopsphere;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.auth.Role;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class ShopSphereApplicationTests extends ApiTest {

    @Test
    void pingReturnsServiceStatus() throws Exception {
        mvc.perform(get("/api/ping"))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"service":"shopsphere","status":"ok"}
                        """));
    }

    @Test
    void unknownPathReturnsProblemDetail() throws Exception {
        mvc.perform(get("/api/unknown").with(as(user(Role.CUSTOMER, null))))
                .andExpect(status().isNotFound())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value("Not Found"))
                .andExpect(jsonPath("$.status").value(404));
    }
}
