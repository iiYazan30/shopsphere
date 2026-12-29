package com.shopsphere.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.shopsphere.ApiTest;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

class AuthTest extends ApiTest {

    private static final String PASSWORD = "olive-tree-77";

    private ResultActions send(String path, String body, Cookie... cookies) throws Exception {
        var call = post(path).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body);
        return mvc.perform(cookies.length == 0 ? call : call.cookie(cookies));
    }

    private ResultActions register(String email) throws Exception {
        return send("/api/auth/register", """
                {"email":"%s","password":"%s","fullName":"Rana Khalil"}""".formatted(email, PASSWORD));
    }

    private ResultActions login(String email, String password) throws Exception {
        return send("/api/auth/login", """
                {"email":"%s","password":"%s"}""".formatted(email, password));
    }

    private static Cookie session(ResultActions result) {
        Cookie cookie = result.andReturn().getResponse().getCookie("SESSION");
        assertThat(cookie).isNotNull();
        return cookie;
    }

    @Test
    void registerSignInAndSignOut() throws Exception {
        String email = unique() + "@example.test";
        register(email).andExpect(status().isCreated()).andExpect(jsonPath("$.role").value("customer"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist());

        // The email is not case sensitive, and the session travels in a cookie. (Its HttpOnly flag is checked by backend/isolation-demo.sh.)
        Cookie session = session(login(email.toUpperCase(), PASSWORD).andExpect(status().isOk()));
        mvc.perform(get("/api/auth/me").cookie(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email));

        send("/api/auth/logout", "{}", session).andExpect(status().isNoContent());
        mvc.perform(get("/api/auth/me").cookie(session)).andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON));
    }

    @Test
    void signingInReplacesTheOldSession() throws Exception {
        String email = unique() + "@example.test";
        Cookie old = session(register(email));
        Cookie fresh = session(send("/api/auth/login", """
                {"email":"%s","password":"%s"}""".formatted(email, PASSWORD), old));
        assertThat(fresh.getValue()).isNotEqualTo(old.getValue());
        mvc.perform(get("/api/auth/me").cookie(old)).andExpect(status().isUnauthorized());
    }

    @Test
    void passwordIsStoredAsBcrypt() throws Exception {
        String email = unique() + "@example.test";
        register(email);
        String hash = jdbc.sql("SELECT password_hash FROM users WHERE email = ?").param(email).query(String.class).single();
        assertThat(hash).startsWith("$2a$10$").doesNotContain(PASSWORD);
    }

    @Test
    void wrongPasswordAndUnknownEmailLookTheSame() throws Exception {
        String email = unique() + "@example.test";
        register(email);
        String wrong = login(email, "not-the-password").andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        String unknown = login(unique() + "@example.test", PASSWORD).andExpect(status().isUnauthorized()).andReturn().getResponse().getContentAsString();
        assertThat(wrong).isEqualTo(unknown);
    }

    @Test
    void tenWrongPasswordsBlockEvenTheRightOne() throws Exception {
        String email = unique() + "@example.test";
        register(email);
        for (int i = 0; i < 10; i++) {
            login(email, "guess-" + i).andExpect(status().isUnauthorized());
        }
        login(email, PASSWORD).andExpect(status().isTooManyRequests());
    }

    @Test
    void disabledAccountCannotSignIn() throws Exception {
        String email = unique() + "@example.test";
        register(email);
        jdbc.sql("UPDATE users SET status = 'disabled' WHERE email = ?").param(email).update();
        login(email, PASSWORD).andExpect(status().isUnauthorized());
    }

    @Test
    void sameEmailTwiceIsAConflictAndLeavesNoHalfMadeBusiness() throws Exception {
        String email = unique() + "@example.test";
        String business = unique();
        register(email);
        send("/api/auth/register-merchant", """
                {"email":"%s","password":"%s","fullName":"Sami","businessName":"%s","countryCode":"PS"}"""
                .formatted(email, PASSWORD, business)).andExpect(status().isConflict());
        assertThat(jdbc.sql("SELECT COUNT(*) FROM tenants WHERE name = ?").param(business).query(Integer.class).single()).isZero();
    }

    @Test
    void newMerchantOpensAStore() throws Exception {
        Cookie session = session(send("/api/auth/register-merchant", """
                {"email":"%s@example.test","password":"%s","fullName":"Sami","businessName":"Olive","countryCode":"PS"}"""
                .formatted(unique(), PASSWORD)).andExpect(status().isCreated()));
        send("/api/merchant/stores", """
                {"name":"Olive & Loom","currency":"ILS"}""", session).andExpect(status().isCreated())
                .andExpect(jsonPath("$.slug").value(org.hamcrest.Matchers.startsWith("olive-loom-")));
        mvc.perform(get("/api/merchant/stores").cookie(session)).andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void badFieldsAreNamed() throws Exception {
        send("/api/auth/register", """
                {"email":"nope","password":"short","fullName":""}""").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.password").exists())
                .andExpect(jsonPath("$.errors.fullName").exists());
    }

    @Test
    void postWithoutTheCsrfHeaderIsRefused() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isForbidden());
    }
}
