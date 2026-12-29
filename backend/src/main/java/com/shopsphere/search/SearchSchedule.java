package com.shopsphere.search;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@ConditionalOnProperty(name = "search.sync-enabled", havingValue = "true")
class SearchSchedule {

    private final SearchWorker worker;

    SearchSchedule(SearchWorker worker) {
        this.worker = worker;
    }

    @Scheduled(fixedDelayString = "${search.sync-delay}")
    void sync() {
        worker.sync();
    }
}
