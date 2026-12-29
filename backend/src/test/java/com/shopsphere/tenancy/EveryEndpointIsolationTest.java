package com.shopsphere.tenancy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.DynamicTest.dynamicTest;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;

import com.shopsphere.ApiTest;
import com.shopsphere.auth.AppUser;
import com.shopsphere.auth.Role;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

/**
 * Asks Spring for the list of all endpoints and attacks each one, so a new endpoint is tested the moment it exists.
 * A new path variable or request body has to be added to the two maps below, otherwise the test fails and says so.
 */
class EveryEndpointIsolationTest extends ApiTest {

    /** Valid bodies for endpoints that name a store's row, so the answer is about the row and not about the body. */
    private static final Map<String, String> BODIES = Map.of(
            "PUT /api/cart/items/{productId}", "{\"quantity\":1}",
            "POST /api/merchant/stores/{storeId}/products",
            "{\"sku\":\"NEW\",\"title\":\"Mug\",\"category\":\"Home\",\"price\":40,\"stockQty\":10}",
            "PUT /api/merchant/stores/{storeId}/products/{productId}",
            "{\"title\":\"Mug\",\"category\":\"Home\",\"price\":40,\"active\":true}",
            "PATCH /api/merchant/stores/{storeId}/products/{productId}/stock", "{\"change\":1}",
            "PATCH /api/merchant/stores/{storeId}/orders/{orderId}/status", "{\"status\":\"fulfilled\"}",
            "PATCH /api/admin/stores/{storeId}/status", "{\"status\":\"suspended\"}");

    record Endpoint(HttpMethod method, String path) {
        @Override
        public String toString() {
            return method + " " + path;
        }
    }

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping mappings;

    @TestFactory
    Stream<DynamicTest> anotherMerchantsStoreIsNotFound() {
        Business mine = business();
        Business other = business();
        return each("/api/merchant/stores/{storeId}", e ->
                expect(404, e, fill(e, other, other), as(mine.merchant())));
    }

    @TestFactory
    Stream<DynamicTest> anotherStoresRowsAreNotFoundInsideMyStore() {
        Business mine = business();
        Business other = business();
        return each("/api/merchant/stores/{storeId}/", e -> {
            if (e.path().replace("{storeId}", "").contains("{")) {
                expect(404, e, fill(e, mine, other), as(mine.merchant()));
            }
        });
    }

    @TestFactory
    Stream<DynamicTest> myOwnRowsAreFound() {
        Business mine = business();
        return each("/api/merchant/stores/{storeId}", e -> {
            if (e.method() == HttpMethod.GET) {
                expect(200, e, fill(e, mine, mine), as(mine.merchant()));
            }
        });
    }

    @TestFactory
    Stream<DynamicTest> merchantAndAdminEndpointsNeedSigningIn() {
        Business any = business();
        return Stream.of("/api/merchant", "/api/admin", "/api/my", "/api/cart", "/api/checkout").flatMap(area ->
                each(area, e -> expect(401, e, fill(e, any, any), request -> request)));
    }

    @TestFactory
    Stream<DynamicTest> theWrongRoleIsForbidden() {
        Business any = business();
        AppUser customer = user(Role.CUSTOMER, null);
        AppUser admin = user(Role.ADMIN, null);
        return Stream.of(
                each("/api/merchant", e -> expect(403, e, fill(e, any, any), as(customer))),
                each("/api/merchant", e -> expect(403, e, fill(e, any, any), as(admin))),
                each("/api/admin", e -> expect(403, e, fill(e, any, any), as(customer))),
                each("/api/admin", e -> expect(403, e, fill(e, any, any), as(any.merchant()))),
                each("/api/my", e -> expect(403, e, fill(e, any, any), as(any.merchant()))),
                each("/api/cart", e -> expect(403, e, fill(e, any, any), as(any.merchant()))),
                each("/api/checkout", e -> expect(403, e, fill(e, any, any), as(any.merchant())))
        ).flatMap(tests -> tests);
    }

    private interface Check {
        void run(Endpoint endpoint) throws Exception;
    }

    private Stream<DynamicTest> each(String prefix, Check check) {
        List<Endpoint> found = mappings.getHandlerMethods().keySet().stream()
                .flatMap(info -> info.getPatternValues().stream()
                        .filter(path -> path.startsWith(prefix))
                        .flatMap(path -> info.getMethodsCondition().getMethods().stream()
                                .map(method -> new Endpoint(method.asHttpMethod(), path))))
                .sorted((a, b) -> a.toString().compareTo(b.toString()))
                .toList();
        return found.stream().map(e -> dynamicTest(e.toString(), () -> check.run(e)));
    }

    /** The store comes from one business and every row inside it from another. */
    private static String fill(Endpoint endpoint, Business store, Business rows) {
        String path = endpoint.path()
                .replace("{storeId}", String.valueOf(store.storeId()))
                .replace("{productId}", String.valueOf(rows.productId()))
                .replace("{orderId}", String.valueOf(rows.orderId()));
        assertThat(path).as("add the new path variable to fill()").doesNotContain("{");
        return path;
    }

    private void expect(int status, Endpoint endpoint, String path, RequestPostProcessor who) throws Exception {
        MockHttpServletRequestBuilder call = request(endpoint.method(), path).with(csrf()).with(who);
        if (endpoint.method() != HttpMethod.GET) {
            call.contentType(MediaType.APPLICATION_JSON).content(BODIES.getOrDefault(endpoint.toString(), "{}"));
        }
        assertThat(mvc.perform(call).andReturn().getResponse().getStatus())
                .as("%s called as %s (for a 400, add a valid body to BODIES)", endpoint, path)
                .isEqualTo(status);
    }
}
