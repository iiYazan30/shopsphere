package com.shopsphere.search;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.shopsphere.ApiTest;
import com.shopsphere.auth.Role;
import com.shopsphere.catalog.CatalogProducts;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;
import tools.jackson.databind.json.JsonMapper;

@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class SearchTest extends ApiTest {

    private static final String INDEX = "test-products-" + unique();

    @Autowired private SearchSettings settings;
    @Autowired private SearchIndex index;
    @Autowired private SearchWorker worker;
    @Autowired private CatalogProducts catalog;
    @Autowired private PlatformTransactionManager transactions;
    @Autowired private JsonMapper json;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("search.index", () -> INDEX);
    }

    @AfterAll
    void removeIndexes() {
        for (String physical : index.physicalIndexes()) {
            index.delete(physical);
        }
    }

    @Test
    void findsWholeWordsTyposPrefixesAndStoreNamesAndRanksExactInStockTitlesFirst() throws Exception {
        Business shop = business();
        jdbc.sql("UPDATE stores SET name = 'Orchard Clayworks' WHERE id = ?").param(shop.storeId()).update();
        long prefix = product(shop, "Ceramicsmith Mug", "Home", 25, 4);
        long fuzzy = product(shop, "Ceramix Mug", "Home", 25, 4);
        long soldOut = product(shop, "Ceramic Mug", "Home", 25, 0);
        worker.sync();

        mvc.perform(forStore("  ceramic mug  ", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(shop.productId()))
                .andExpect(jsonPath("$.items[1].id").value(soldOut))
                .andExpect(jsonPath("$.items[*].id", org.hamcrest.Matchers.hasItems((int) prefix, (int) fuzzy)));
        mvc.perform(forStore("ceramci", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(shop.productId()));
        mvc.perform(forStore("cera mu", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id", org.hamcrest.Matchers.hasItem((int) shop.productId())));
        mvc.perform(forStore("orchard clayworks", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(4));
        mvc.perform(forStore("ceramic nonexistent", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void filtersAndCountsFacetsIndependentlyAndPaginatesBothSorts() throws Exception {
        Business first = business();
        Business second = business();
        jdbc.sql("UPDATE stores SET currency = 'USD' WHERE id = ?").param(second.storeId()).update();
        String word = unique();
        long home = product(first, word, "Home", 25, 5);
        long garden = product(first, word, "Garden", 25, 0);
        long books = product(first, word, "Books", 50, 6);
        long usd = product(second, word, "Home", 28, 8);
        worker.sync();

        mvc.perform(get("/api/search").param("q", word).param("category", "Home").param("currency", "ILS"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(home))
                .andExpect(jsonPath("$.categories[*].name", contains("Books", "Garden", "Home")))
                .andExpect(jsonPath("$.categories[*].products", contains(1, 1, 1)))
                .andExpect(jsonPath("$.currencies[*].code", contains("ILS", "USD")))
                .andExpect(jsonPath("$.currencies[*].products", contains(1, 1)));
        mvc.perform(get("/api/search").param("q", word).param("currency", "USD"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(usd));
        mvc.perform(forStore(word, first).param("currency", "ILS").param("minPrice", "25").param("maxPrice", "25")
                        .param("inStock", "false"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].id").value(garden));
        mvc.perform(forStore(word, first).param("inStock", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2));
        mvc.perform(forStore(word, first).param("sort", "price_desc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(books));
        assertThat(paged(word, first, "price_asc")).containsExactly(home, garden, books);
        assertThat(paged(word, first, "relevance")).containsExactly(home, books, garden);
    }

    @Test
    void validatesSearchInputsBeforeCallingElasticsearch() throws Exception {
        mvc.perform(get("/api/search")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/search").param("q", "  ")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/search").param("q", "x".repeat(101))).andExpect(status().isBadRequest());
        for (String bound : List.of("minPrice", "maxPrice")) {
            mvc.perform(get("/api/search").param("q", "mug").param(bound, "10"))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get("/api/search").param("q", "mug").param("sort", "price_asc"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/search").param("q", "mug").param("limit", "49"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/search").param("q", "mug").param("cursor", "invalid"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void syncsMerchantEditsStockAndVisibilityAndHydratesFromMysql() throws Exception {
        Business shop = business();
        worker.sync();
        String path = "/api/merchant/stores/" + shop.storeId() + "/products/" + shop.productId();
        String edit = """
                {"title":"Bamboo Ladle","category":"Home","price":18.75,"active":%s}
                """;
        mvc.perform(put(path).with(as(shop.merchant())).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(edit.formatted(true))).andExpect(status().isOk());
        mvc.perform(forStore("ceramic", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].title").value("Bamboo Ladle"))
                .andExpect(jsonPath("$.items[0].price").value(18.75));
        worker.sync();
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(shop.productId()));
        mvc.perform(forStore("ceramic", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));

        mvc.perform(patch(path + "/stock").with(as(shop.merchant())).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"change\":-10}")).andExpect(status().isOk());
        mvc.perform(forStore("bamboo", shop).param("inStock", "true")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].stockQty").value(0));
        worker.sync();
        mvc.perform(forStore("bamboo", shop).param("inStock", "true"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));

        mvc.perform(put(path).with(as(shop.merchant())).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(edit.formatted(false))).andExpect(status().isOk());
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty());
        worker.sync();
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));

        mvc.perform(put(path).with(as(shop.merchant())).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content(edit.formatted(true))).andExpect(status().isOk());
        worker.sync();
        var admin = user(Role.ADMIN, null);
        String storePath = "/api/admin/stores/" + shop.storeId() + "/status";
        mvc.perform(patch(storePath).with(as(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"suspended\"}")).andExpect(status().isOk());
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        worker.sync();
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));

        mvc.perform(patch(storePath).with(as(admin)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"status\":\"active\"}")).andExpect(status().isOk());
        worker.sync();
        mvc.perform(forStore("bamboo", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void failedBulkKeepsTheQueueAndTheNextRoundSendsIt() throws Exception {
        worker.sync();
        Business shop = business();
        var closedSettings = new SearchSettings("http://127.0.0.1:1", settings.username(), settings.password(), INDEX,
                settings.connectTimeout(), settings.readTimeout(), settings.bulkTimeout());
        SearchIndex closed = new SearchIndex(closedSettings, json);
        var bulkFailure = new SearchIndex(settings, json) {
            @Override
            void bulk(String target, List<Change> changes) {
                closed.bulk(target, changes);
            }
        };
        List<Long> before = waiting(shop);
        assertThat(before).isNotEmpty();
        new SearchWorker(jdbc, catalog, bulkFailure, transactions).sync();
        assertThat(waiting(shop)).containsExactlyElementsOf(before);
        mvc.perform(forStore("ceramic", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        worker.sync();
        assertThat(waiting(shop)).isEmpty();
        mvc.perform(forStore("ceramic", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void anOpenTransactionDoesNotHoldUpOtherChanges() throws Exception {
        worker.sync();
        Business slow = business();
        Business quick = business();
        worker.sync();
        new org.springframework.transaction.support.TransactionTemplate(transactions).executeWithoutResult(status -> {
            rename(slow, "Juniper Bowl");
            try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
                pool.submit(() -> rename(quick, "Cedar Bowl")).get(5, TimeUnit.SECONDS);
                pool.submit(worker::sync).get(5, TimeUnit.SECONDS);
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        });
        mvc.perform(forStore("cedar", quick)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        mvc.perform(forStore("juniper", slow)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        worker.sync();
        mvc.perform(forStore("juniper", slow)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void aFailedBuildLeavesNoIndexBehind() {
        worker.sync();
        List<String> before = index.physicalIndexes();
        var noAlias = new SearchIndex(settings, json) {
            @Override
            List<String> aliasTargets() {
                return List.of();
            }

            @Override
            void bulk(String target, List<Change> changes) {
                throw new org.springframework.web.client.RestClientException("full disk");
            }
        };
        business();
        new SearchWorker(jdbc, catalog, noAlias, transactions).sync();
        assertThat(index.physicalIndexes()).containsExactlyInAnyOrderElementsOf(before);
    }

    @Test
    void aSecondWorkerCannotOvertakeABulkAndWritersCanStillAppend() throws Exception {
        worker.sync();
        Business shop = business();
        var sending = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var paused = new SearchIndex(settings, json) {
            @Override
            void bulk(String target, List<Change> changes) {
                sending.countDown();
                await(release);
                super.bulk(target, changes);
            }
        };
        var first = new SearchWorker(jdbc, catalog, paused, transactions);
        try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
            var active = pool.submit(first::sync);
            try {
                await(sending);
                pool.submit(() -> rename(shop, "Walnut Tray")).get(5, TimeUnit.SECONDS);
                pool.submit(worker::sync).get(5, TimeUnit.SECONDS);
                assertThat(waiting(shop)).hasSize(2);
            } finally {
                release.countDown();
            }
            active.get(15, TimeUnit.SECONDS);
        }
        assertThat(waiting(shop)).isEmpty();
        mvc.perform(forStore("walnut", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
        mvc.perform(forStore("ceramic", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
    }

    @Test
    void rebuildKeepsChangesMadeDuringTheBuildAndRejectsAnotherRebuild() throws Exception {
        Business shop = business();
        worker.sync();
        List<String> old = index.aliasTargets();
        var switching = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var paused = new SearchIndex(settings, json) {
            @Override
            void switchAlias(String target, List<String> previous) {
                switching.countDown();
                await(release);
                super.switchAlias(target, previous);
            }
        };
        var rebuilding = new SearchWorker(jdbc, catalog, paused, transactions);
        var admin = user(Role.ADMIN, null);
        assertThat(rebuilding.rebuildInBackground()).isTrue();
        try {
            await(switching);
            rename(shop, "Maple Platter");
            worker.sync();
            assertThat(waiting(shop)).isNotEmpty();
            assertThat(index.aliasTargets()).isEqualTo(old);
            mvc.perform(post("/api/admin/search/rebuild").with(as(admin)).with(csrf()))
                    .andExpect(status().isConflict());
        } finally {
            release.countDown();
        }
        awaitIndexed(shop);
        List<String> current = index.aliasTargets();
        assertThat(current).hasSize(1).doesNotContainAnyElementsOf(old);
        assertThat(index.physicalIndexes()).containsExactlyElementsOf(current);
        mvc.perform(forStore("maple", shop)).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void onlyAdminsCanSeeStatusAndStartRebuilds() throws Exception {
        Business shop = business();
        worker.sync();
        var admin = user(Role.ADMIN, null);
        var customer = user(Role.CUSTOMER, null);
        for (var role : List.of(customer, shop.merchant())) {
            mvc.perform(get("/api/admin/search").with(as(role))).andExpect(status().isForbidden());
            mvc.perform(post("/api/admin/search/rebuild").with(as(role)).with(csrf()))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/admin/search")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/admin/search/rebuild").with(csrf())).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/search").with(as(admin))).andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true))
                .andExpect(jsonPath("$.documents").isNumber())
                .andExpect(jsonPath("$.waitingChanges").value(0))
                .andExpect(jsonPath("$.oldestWaitingSeconds").value(0));
        List<String> old = index.aliasTargets();
        mvc.perform(post("/api/admin/search/rebuild").with(as(admin)).with(csrf())).andExpect(status().isAccepted());
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
        while ((index.aliasTargets().equals(old) || !index.physicalIndexes().equals(index.aliasTargets()))
                && System.nanoTime() < deadline) {
            Thread.sleep(20);
        }
        assertThat(index.aliasTargets()).hasSize(1).doesNotContainAnyElementsOf(old);
        assertThat(index.physicalIndexes()).containsExactlyElementsOf(index.aliasTargets());
    }

    private List<Long> paged(String word, Business shop, String sort) throws Exception {
        List<Long> ids = new ArrayList<>();
        String cursor = null;
        for (int i = 0; i < 3; i++) {
            var request = forStore(word, shop).param("sort", sort).param("limit", "1");
            if (cursor != null) {
                request.param("cursor", cursor);
            }
            var result = mvc.perform(request).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(3))
                    .andExpect(jsonPath("$.items.length()").value(1)).andReturn();
            var body = JsonPath.parse(result.getResponse().getContentAsString());
            ids.add(body.read("$.items[0].id", Long.class));
            cursor = body.read("$.nextCursor", String.class);
            if (i < 2) {
                assertThat(cursor).isNotBlank();
            }
        }
        assertThat(cursor).isNull();
        return ids;
    }

    private long product(Business shop, String title, String category, int price, int stock) {
        return insert("""
                INSERT INTO products (tenant_id, store_id, sku, title, category, price, stock_qty, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                """, shop.tenantId(), shop.storeId(), unique(), title, category, price, stock);
    }

    private void rename(Business shop, String title) {
        jdbc.sql("UPDATE products SET title = ? WHERE id = ?").params(title, shop.productId()).update();
    }

    private static MockHttpServletRequestBuilder forStore(String word, Business shop) {
        return get("/api/search").param("q", word).param("storeId", Integer.toString(shop.storeId()));
    }

    private List<Long> waiting(Business shop) {
        return jdbc.sql("SELECT id FROM search_changes WHERE store_id = ? ORDER BY id")
                .param(shop.storeId()).query(Long.class).list();
    }

    private void awaitIndexed(Business shop) throws InterruptedException {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(30);
        while (!waiting(shop).isEmpty() && System.nanoTime() < deadline) {
            Thread.sleep(20);
        }
        assertThat(waiting(shop)).isEmpty();
    }

    private static void await(CountDownLatch latch) {
        try {
            assertThat(latch.await(15, TimeUnit.SECONDS)).isTrue();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AssertionError(e);
        }
    }
}
