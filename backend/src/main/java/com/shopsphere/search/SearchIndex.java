package com.shopsphere.search;

import com.shopsphere.catalog.CatalogProducts.Product;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

@Component
@EnableConfigurationProperties(SearchSettings.class)
class SearchIndex {

    record Change(long id, Product product) {}

    private static final MediaType NDJSON = MediaType.parseMediaType("application/x-ndjson");
    private static final String MAPPING = """
            {
              "settings": {
                "number_of_shards": 1,
                "number_of_replicas": 0,
                "analysis": {
                  "filter": {
                    "possessive": {"type": "stemmer", "language": "possessive_english"},
                    "light": {"type": "stemmer", "language": "light_english"},
                    "word_start": {"type": "edge_ngram", "min_gram": 2, "max_gram": 15}
                  },
                  "analyzer": {
                    "title_words": {"tokenizer": "standard", "filter": ["lowercase", "asciifolding", "possessive", "light"]},
                    "start_index": {"tokenizer": "standard", "filter": ["lowercase", "asciifolding", "word_start"]},
                    "plain_words": {"tokenizer": "standard", "filter": ["lowercase", "asciifolding"]}
                  }
                }
              },
              "mappings": {
                "dynamic": "strict",
                "properties": {
                  "id": {"type": "long"},
                  "title": {"type": "text", "analyzer": "title_words", "fields": {
                    "start": {"type": "text", "analyzer": "start_index", "search_analyzer": "plain_words"}
                  }},
                  "category": {"type": "keyword", "fields": {"text": {"type": "text", "analyzer": "plain_words"}}},
                  "storeId": {"type": "long"},
                  "storeName": {"type": "text", "analyzer": "plain_words"},
                  "currency": {"type": "keyword"},
                  "price": {"type": "scaled_float", "scaling_factor": 100},
                  "inStock": {"type": "boolean"}
                }
              }
            }
            """;

    private final String name;
    private final JsonMapper json;
    private final RestClient reads;
    private final RestClient writes;

    SearchIndex(SearchSettings settings, JsonMapper json) {
        name = settings.index();
        this.json = json;
        reads = client(settings, settings.readTimeout());
        writes = client(settings, settings.bulkTimeout());
    }

    private static RestClient client(SearchSettings settings, Duration timeout) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(settings.connectTimeout());
        factory.setReadTimeout(timeout);
        return RestClient.builder().baseUrl(settings.url()).requestFactory(factory)
                .defaultHeaders(headers -> headers.setBasicAuth(settings.username(), settings.password()))
                .build();
    }

    String name() {
        return name;
    }

    List<String> aliasTargets() {
        try {
            return jsonResponse(reads.get().uri("/_alias/{alias}", name)).propertyNames().stream().toList();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() == 404) {
                return List.of();
            }
            throw e;
        }
    }

    void create(String target) {
        jsonResponse(writes.put().uri("/{index}", target).contentType(MediaType.APPLICATION_JSON).body(MAPPING));
    }

    void bulk(String target, List<Change> changes) {
        if (changes.isEmpty()) {
            return;
        }
        var body = new StringBuilder();
        for (Change change : changes) {
            Product product = change.product();
            String action = product == null ? "delete" : "index";
            body.append(json.writeValueAsString(Map.of(action, Map.of("_id", Long.toString(change.id()))))).append('\n');
            if (product != null) {
                body.append(json.writeValueAsString(Map.of(
                        "id", product.id(), "title", product.title(), "category", product.category(),
                        "storeId", product.storeId(), "storeName", product.storeName(),
                        "currency", product.currency(), "price", product.price(), "inStock", product.stockQty() > 0)))
                        .append('\n');
            }
        }
        JsonNode items = jsonResponse(writes.post().uri("/{index}/_bulk?require_alias={requireAlias}", target, target.equals(name)).contentType(NDJSON)
                .body(body.toString().getBytes(StandardCharsets.UTF_8))).path("items");
        if (items.size() != changes.size()) {
            throw new RestClientException("Elasticsearch returned an incomplete bulk response");
        }
        for (int i = 0; i < items.size(); i++) {
            boolean delete = changes.get(i).product() == null;
            JsonNode result = items.path(i).path(delete ? "delete" : "index");
            int status = result.path("status").asInt();
            if (result.has("error") || result.path("_shards").path("failed").asInt() > 0
                    || !(status >= 200 && status < 300 || delete && status == 404)) {
                throw new RestClientException("Elasticsearch rejected a bulk action with status " + status);
            }
        }
    }

    void refresh(String target) {
        checkShards(jsonResponse(writes.post().uri("/{index}/_refresh", target)));
    }

    void switchAlias(String target, List<String> previous) {
        var actions = new ArrayList<Map<String, Object>>();
        for (String old : previous) {
            actions.add(Map.of("remove", Map.of("index", old, "alias", name, "must_exist", true)));
        }
        actions.add(Map.of("add", Map.of("index", target, "alias", name, "is_write_index", true)));
        JsonNode response = jsonResponse(writes.post().uri("/_aliases").contentType(MediaType.APPLICATION_JSON)
                .body(json.writeValueAsString(Map.of("actions", actions))));
        if (!response.path("acknowledged").asBoolean() || response.path("errors").asBoolean()) {
            throw new RestClientException("Elasticsearch did not confirm the alias switch");
        }
    }

    List<String> physicalIndexes() {
        return jsonResponse(writes.get().uri("/_resolve/index/{pattern}?expand_wildcards=open,closed", name + "-*"))
                .path("indices").valueStream().map(index -> index.path("name").asString()).toList();
    }

    void delete(String target) {
        try {
            writes.delete().uri("/{index}", target).retrieve().toBodilessEntity();
        } catch (RestClientResponseException e) {
            if (e.getStatusCode().value() != 404) {
                throw e;
            }
        }
    }

    long documents() {
        JsonNode response = jsonResponse(reads.get().uri("/{alias}/_count", name));
        checkShards(response);
        return response.path("count").asLong();
    }

    JsonNode search(Map<String, Object> query) {
        JsonNode response = jsonResponse(reads.post().uri("/{alias}/_search?allow_partial_search_results=false", name)
                .contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(query)));
        if (response.path("timed_out").asBoolean()) {
            throw new RestClientException("Elasticsearch search timed out");
        }
        return response;
    }

    private static void checkShards(JsonNode response) {
        if (response.path("_shards").path("failed").asInt() > 0) {
            throw new RestClientException("Elasticsearch reported shard failures");
        }
    }

    private JsonNode jsonResponse(RestClient.RequestHeadersSpec<?> request) {
        String response = request.retrieve().body(String.class);
        if (response == null) {
            throw new RestClientException("Elasticsearch returned an empty response");
        }
        try {
            JsonNode body = json.readTree(response);
            if (body == null || !body.isObject()) {
                throw new RestClientException("Elasticsearch returned an invalid response");
            }
            return body;
        } catch (JacksonException invalid) {
            throw new RestClientException("Elasticsearch returned invalid JSON", invalid);
        }
    }
}
