package com.shopsphere.checkout;

import com.shopsphere.auth.AppUser;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/checkout")
class CheckoutController {

    /** Payment is simulated: "card" counts as paid at once, "cod" is paid when the order is delivered. */
    enum PaymentMethod { card, cod }

    /** expectedTotal is the total the customer saw, so nobody pays a price that changed a second ago. */
    record Details(@NotNull PaymentMethod paymentMethod, @NotNull BigDecimal expectedTotal,
                   @NotBlank @Size(max = 80) String city, @NotNull @Pattern(regexp = "[A-Z]{2}") String countryCode) {
    }

    private final CheckoutService checkout;

    CheckoutController(CheckoutService checkout) {
        this.checkout = checkout;
    }

    /** 201 for a new order, 200 with the same order when the request is a repeat. */
    @PostMapping
    ResponseEntity<PlacedOrder> checkout(@AuthenticationPrincipal AppUser user,
                                         @RequestHeader("Idempotency-Key") @Pattern(regexp = "[A-Za-z0-9-]{8,64}") String key,
                                         @Valid @RequestBody Details details) {
        CheckoutService.Result result = checkout.checkout(user, key, details);
        return ResponseEntity.status(result.repeated() ? 200 : 201).body(result.order());
    }
}
