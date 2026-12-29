package com.shopsphere.merchant;

import com.shopsphere.auth.AppUser;
import com.shopsphere.tenancy.MerchantStore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/merchant/stores")
public class MerchantController {

    record NewStore(@NotBlank @Size(max = 100) String name,
                    @NotNull @Pattern(regexp = "AED|EGP|EUR|GBP|ILS|INR|JOD|SAR|TRY|USD", message = "is not supported") String currency) {
    }

    record Order(MerchantRepository.OrderHeader order, List<MerchantRepository.OrderLine> items) {
    }

    private final MerchantRepository merchants;

    MerchantController(MerchantRepository merchants) {
        this.merchants = merchants;
    }

    @GetMapping
    List<MerchantStore> stores(@AuthenticationPrincipal AppUser user) {
        return merchants.stores(user.tenantId());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public MerchantStore create(@AuthenticationPrincipal AppUser user, @Valid @RequestBody NewStore body) {
        String name = body.name().strip();
        return merchants.insertStore(user.tenantId(), name, slug(name), body.currency());
    }

    @GetMapping("/{storeId}")
    MerchantStore store(MerchantStore store) {
        return store;
    }

    @GetMapping("/{storeId}/products/{productId}")
    MerchantRepository.Product product(MerchantStore store, @PathVariable long productId) {
        return merchants.product(store, productId).orElseThrow(MerchantController::notFound);
    }

    @GetMapping("/{storeId}/orders/{orderId}")
    Order order(MerchantStore store, @PathVariable long orderId) {
        return merchants.order(store, orderId)
                .map(order -> new Order(order, merchants.orderLines(store, orderId)))
                .orElseThrow(MerchantController::notFound);
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }

    /** "Olive & Loom" becomes "olive-loom-3f9a1c"; the ending keeps two stores with one name apart. */
    private static String slug(String name) {
        String words = Normalizer.normalize(name, Normalizer.Form.NFKD).toLowerCase(Locale.ROOT)
                .replaceAll("\\p{M}", "").replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        return (words.isEmpty() ? "store" : words) + "-" + UUID.randomUUID().toString().substring(0, 6);
    }
}
