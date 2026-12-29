package com.shopsphere.merchant;

import com.shopsphere.merchant.MerchantRepository.Product;
import com.shopsphere.tenancy.MerchantStore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/merchant/stores/{storeId}/products")
public class MerchantProductController {

    private static final String CATEGORIES = "Apparel|Baby|Beauty|Books|Electronics|Footwear|Garden|Grocery|Home|Jewelry|Sports|Toys";

    record NewProduct(@NotBlank @Size(max = 40) String sku, @NotBlank @Size(max = 200) String title,
                      @NotNull @Pattern(regexp = CATEGORIES) String category,
                      @NotNull @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal price,
                      @NotNull @Min(0) @Max(1000000) Integer stockQty) {}
    record EditProduct(@NotBlank @Size(max = 200) String title,
                       @NotNull @Pattern(regexp = CATEGORIES) String category,
                       @NotNull @DecimalMin("0.01") @Digits(integer = 8, fraction = 2) BigDecimal price,
                       @NotNull Boolean active) {}
    record StockChange(@NotNull @Min(-1000000) @Max(1000000) Integer change) {
        @AssertTrue(message = "change must be non-zero")
        public boolean isNonZero() {
            return change == null || change != 0;
        }
    }
    record Page(List<Product> items, String nextCursor) {}

    private final MerchantProductRepository products;

    MerchantProductController(MerchantProductRepository products) {
        this.products = products;
    }

    @GetMapping
    Page products(MerchantStore store, @RequestParam(required = false) String category,
                  @RequestParam(required = false) @Pattern(regexp = "active|hidden") String status,
                  @RequestParam(defaultValue = "false") boolean lowStock,
                  @RequestParam(required = false) String cursor,
                  @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit) {
        Long before = cursor == null ? null : parseCursor(cursor);
        List<Product> items = products.list(store, category, status, lowStock, before, limit + 1);
        if (items.size() <= limit) {
            return new Page(items, null);
        }
        return new Page(items.subList(0, limit), Long.toString(items.get(limit - 1).id()));
    }

    @GetMapping("/{productId}")
    Product product(MerchantStore store, @PathVariable long productId) {
        return products.find(store, productId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public Product create(MerchantStore store, @Valid @RequestBody NewProduct body) {
        long id;
        try {
            id = products.insert(store, body);
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "This SKU already exists in the store.");
        }
        return product(store, id);
    }

    @PutMapping("/{productId}")
    @Transactional
    public Product edit(MerchantStore store, @PathVariable long productId, @Valid @RequestBody EditProduct body) {
        products.edit(store, productId, body);
        return product(store, productId);
    }

    @PatchMapping("/{productId}/stock")
    @Transactional
    public Product stock(MerchantStore store, @PathVariable long productId, @Valid @RequestBody StockChange body) {
        int updated = products.changeStock(store, productId, body.change());
        Product product = product(store, productId);
        if (updated == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Only " + product.stockQty() + " in stock.");
        }
        return product;
    }

    private static long parseCursor(String cursor) {
        try {
            if (cursor.matches("[1-9][0-9]*")) {
                return Long.parseLong(cursor);
            }
        } catch (NumberFormatException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid product cursor.");
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid product cursor.");
    }
}
