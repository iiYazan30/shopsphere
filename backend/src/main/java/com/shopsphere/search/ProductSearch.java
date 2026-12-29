package com.shopsphere.search;

import com.shopsphere.catalog.CatalogProducts;
import com.shopsphere.catalog.CatalogProducts.Product;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

@Service
class ProductSearch {

    enum Sort { relevance, price_asc, price_desc }

    record Category(String name, long products) {}
    record Currency(String code, long products) {}
    record Page(List<Product> items, String nextCursor, long total, List<Category> categories, List<Currency> currencies) {}

    record Request(String q, String category, Long storeId, String currency, BigDecimal minPrice, BigDecimal maxPrice,
                   Boolean inStock, Sort sort, String cursor, int limit) {
        Request {
            q = q.strip();
            if (q.isEmpty() || q.codePointCount(0, q.length()) > 100) {
                throw new IllegalArgumentException("Enter 1 to 100 characters to search.");
            }
            if ((minPrice != null || maxPrice != null) && (currency == null || currency.isBlank())) {
                throw new IllegalArgumentException("Choose a currency to filter by price.");
            }
            if (sort != Sort.relevance && (currency == null || currency.isBlank()) && storeId == null) {
                throw new IllegalArgumentException("Choose a currency or store to sort by price.");
            }
            if (minPrice != null && maxPrice != null && minPrice.compareTo(maxPrice) > 0) {
                throw new IllegalArgumentException("Minimum price must be at most maximum price.");
            }
        }
    }

    private final SearchIndex index;
    private final CatalogProducts catalog;

    ProductSearch(SearchIndex index, CatalogProducts catalog) {
        this.index = index;
        this.catalog = catalog;
    }

    Page search(Request request) {
        JsonNode response = index.search(query(request));
        JsonNode results = response.path("hits");
        List<JsonNode> hits = results.path("hits").valueStream().limit(request.limit()).toList();
        List<Long> ids = hits.stream().map(hit -> Long.parseLong(hit.path("_id").asString())).toList();
        Map<Long, Product> visible = catalog.byIds(ids).stream().collect(Collectors.toMap(Product::id, product -> product));
        List<Product> items = ids.stream().map(visible::get).filter(Objects::nonNull).toList();
        String next = results.path("hits").size() > request.limit()
                ? encode(request.sort(), hits.getLast().path("sort")) : null;
        JsonNode facets = response.path("aggregations");
        List<Category> categories = buckets(facets, "categories").valueStream()
                .map(bucket -> new Category(bucket.path("key").asString(), bucket.path("doc_count").asLong())).toList();
        List<Currency> currencies = buckets(facets, "currencies").valueStream()
                .map(bucket -> new Currency(bucket.path("key").asString(), bucket.path("doc_count").asLong())).toList();
        return new Page(items, next, results.path("total").path("value").asLong(), categories, currencies);
    }

    private static JsonNode buckets(JsonNode facets, String name) {
        return facets.path(name).path("values").path("buckets");
    }

    private static Map<String, Object> query(Request request) {
        List<Object> base = new ArrayList<>();
        if (request.storeId() != null) {
            base.add(term("storeId", request.storeId()));
        }
        if (request.inStock() != null) {
            base.add(term("inStock", request.inStock()));
        }

        List<Object> category = request.category() == null ? List.of() : List.of(term("category", request.category()));
        List<Object> currency = new ArrayList<>();
        if (request.currency() != null) {
            currency.add(term("currency", request.currency()));
        }
        Map<String, BigDecimal> bounds = new LinkedHashMap<>();
        if (request.minPrice() != null) {
            bounds.put("gte", request.minPrice());
        }
        if (request.maxPrice() != null) {
            bounds.put("lte", request.maxPrice());
        }
        if (!bounds.isEmpty()) {
            currency.add(Map.of("range", Map.of("price", bounds)));
        }
        List<Object> selected = new ArrayList<>(category);
        selected.addAll(currency);

        String primary = request.sort() == Sort.relevance ? "_score" : "price";
        String direction = request.sort() == Sort.price_asc ? "asc" : "desc";
        Map<String, Object> query = new LinkedHashMap<>();
        query.put("query", Map.of("bool", Map.of("must", words(request.q()), "filter", base,
                "should", weight(term("inStock", true), 0.1))));
        query.put("post_filter", filters(selected));
        // Price bounds belong to the selected currency and cannot be applied across currencies.
        query.put("aggs", Map.of("categories", facet("category", currency, 1000),
                "currencies", facet("currency", category, 100)));
        query.put("sort", List.of(Map.of(primary, direction), Map.of("id", "asc")));
        query.put("size", request.limit() + 1);
        query.put("track_total_hits", true);
        query.put("_source", false);
        if (request.cursor() != null) {
            query.put("search_after", decode(request.sort(), request.cursor()));
        }
        return query;
    }

    private static Map<String, Object> words(String query) {
        // Fixed weights keep an all-word title match ahead of fuzzy and prefix matches.
        return Map.of("dis_max", Map.of("queries", List.of(
                weight(Map.of("match", Map.of("title", Map.of("query", query, "operator", "and"))), 3),
                weight(Map.of("multi_match", Map.of("query", query, "operator", "and", "type", "cross_fields",
                        "fields", List.of("title.start", "category.text", "storeName"),
                        "analyzer", "plain_words")), 1),
                weight(Map.of("match", Map.of("title", Map.of("query", query, "operator", "and",
                        "fuzziness", "AUTO", "prefix_length", 1))), 1))));
    }

    private static Map<String, Object> weight(Object query, double boost) {
        return Map.of("constant_score", Map.of("filter", query, "boost", boost));
    }

    private static Map<String, Object> term(String field, Object value) {
        return Map.of("term", Map.of(field, value));
    }

    private static Map<String, Object> filters(List<Object> clauses) {
        return clauses.isEmpty() ? Map.of("match_all", Map.of()) : Map.of("bool", Map.of("filter", clauses));
    }

    private static Map<String, Object> facet(String field, List<Object> filters, int size) {
        return Map.of("filter", filters(filters), "aggs", Map.of("values",
                Map.of("terms", Map.of("field", field, "size", size, "order", Map.of("_key", "asc")))));
    }

    private static String encode(Sort sort, JsonNode values) {
        String data = sort.name() + "|" + values.path(0).asString() + "|" + values.path(1).asString();
        return Base64.getUrlEncoder().withoutPadding().encodeToString(data.getBytes(StandardCharsets.US_ASCII));
    }

    private static List<Number> decode(Sort sort, String cursor) {
        try {
            if (cursor.length() > 96 || !cursor.matches("[A-Za-z0-9_-]+")) {
                throw new IllegalArgumentException();
            }
            String data = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.US_ASCII);
            String[] parts = data.split("\\|", -1);
            if (parts.length != 3 || !sort.name().equals(parts[0])
                    || !parts[1].matches("[0-9]{1,9}(\\.[0-9]{1,20})?([Ee][+-]?[0-9]{1,2})?")
                    || !parts[2].matches("[1-9][0-9]{0,18}")) {
                throw new IllegalArgumentException();
            }
            BigDecimal primary = new BigDecimal(parts[1]);
            long id = Long.parseLong(parts[2]);
            if (sort == Sort.relevance) {
                float score = primary.floatValue();
                if (!Float.isFinite(score) || score <= 0) {
                    throw new IllegalArgumentException();
                }
                return List.of(score, id);
            }
            if (primary.compareTo(new BigDecimal("100000000")) >= 0) {
                throw new IllegalArgumentException();
            }
            return List.of(primary.doubleValue(), id);
        } catch (IllegalArgumentException invalid) {
            throw new IllegalArgumentException("Invalid search cursor.");
        }
    }
}
