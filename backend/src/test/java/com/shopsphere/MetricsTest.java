package com.shopsphere;

import com.shopsphere.auth.Role;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.test.context.TestPropertySource;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.httpBasic;
import static org.springframework.security.web.context.HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@TestPropertySource(properties = {"management.prometheus.metrics.export.enabled=true", "metrics.password=testMonitor"})
class MetricsTest extends ApiTest {

    @Test
    void metricsRequireTheirOwnCredentials() throws Exception {
        String path = "/actuator/prometheus";
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(httpBasic("monitor", "wrong"))).andExpect(status().isUnauthorized());

        var session = new MockHttpSession();
        session.setAttribute(SPRING_SECURITY_CONTEXT_KEY, new SecurityContextImpl(
                UsernamePasswordAuthenticationToken.authenticated(user(Role.ADMIN, null), null,
                        List.of(new SimpleGrantedAuthority("ROLE_ADMIN")))));
        mvc.perform(get(path).session(session)).andExpect(status().isUnauthorized());

        mvc.perform(get("/api/ping")).andExpect(status().isOk());
        mvc.perform(get(path).with(httpBasic("monitor", "testMonitor")))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("http_server_requests_seconds_bucket")));
    }
}
