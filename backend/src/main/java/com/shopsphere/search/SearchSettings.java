package com.shopsphere.search;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("search")
record SearchSettings(String url, String username, String password, String index, Duration connectTimeout,
                      Duration readTimeout, Duration bulkTimeout) {

    SearchSettings {
        if (!index.matches("(?:products|test-products)[a-z0-9-]{0,30}")) {
            throw new IllegalArgumentException("Invalid search index name.");
        }
    }
}
