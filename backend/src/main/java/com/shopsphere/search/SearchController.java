package com.shopsphere.search;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;

@RestController
class SearchController {

    private final ProductSearch search;
    private final SearchWorker worker;

    SearchController(ProductSearch search, SearchWorker worker) {
        this.search = search;
        this.worker = worker;
    }

    @GetMapping("/api/search")
    ProductSearch.Page search(@RequestParam String q,
                              @RequestParam(required = false) String category,
                              @RequestParam(required = false) @Min(1) Long storeId,
                              @RequestParam(required = false) String currency,
                              @RequestParam(required = false) BigDecimal minPrice,
                              @RequestParam(required = false) BigDecimal maxPrice,
                              @RequestParam(required = false) Boolean inStock,
                              @RequestParam(defaultValue = "relevance") ProductSearch.Sort sort,
                              @RequestParam(required = false) String cursor,
                              @RequestParam(defaultValue = "24") @Min(1) @Max(48) int limit) {
        return search.search(new ProductSearch.Request(q, category, storeId, currency, minPrice, maxPrice, inStock,
                sort, cursor, limit));
    }

    @GetMapping("/api/admin/search")
    SearchWorker.Status status() {
        return worker.status();
    }

    @PostMapping("/api/admin/search/rebuild")
    ResponseEntity<Void> rebuild() {
        return ResponseEntity.status(worker.rebuildInBackground() ? HttpStatus.ACCEPTED : HttpStatus.CONFLICT).build();
    }

    @ExceptionHandler(IllegalArgumentException.class)
    ProblemDetail invalid(IllegalArgumentException error) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, error.getMessage());
    }

    @ExceptionHandler(RestClientException.class)
    ProblemDetail unavailable() {
        return ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE,
                "Search is not available right now. You can still browse by category.");
    }
}
