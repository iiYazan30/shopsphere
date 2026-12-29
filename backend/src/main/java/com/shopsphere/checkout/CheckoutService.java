package com.shopsphere.checkout;

import com.shopsphere.auth.AppUser;
import com.shopsphere.cart.CartStorage;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Everything around the transaction: repeated requests, and the cart, which lives in Redis and cannot join it. */
@Service
class CheckoutService {

    record Result(PlacedOrder order, boolean repeated) {
    }

    private final OrderWriter orders;
    private final CartStorage carts;

    CheckoutService(OrderWriter orders, CartStorage carts) {
        this.orders = orders;
        this.carts = carts;
    }

    Result checkout(AppUser user, String key, CheckoutController.Details details) {
        Optional<PlacedOrder> earlier = orders.findByRequest(user, key);
        if (earlier.isPresent()) {
            return repeated(user, earlier.get());
        }
        CartStorage.Contents cart = carts.read(user);
        if (cart.isEmpty()) {
            // Empty also when the first of two equal requests finished a moment ago.
            return orders.findByRequest(user, key).map(order -> repeated(user, order))
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "The cart is empty."));
        }
        long customerId = orders.customerOf(user, cart.storeId(), details.countryCode(), details.city());
        PlacedOrder order;
        try {
            order = orders.place(user, key, customerId, cart, details);
        } catch (DuplicateKeyException e) {
            return repeated(user, orders.findByRequest(user, key).orElseThrow(() -> e));
        }
        // After the commit. If the server stops right here, the customer repeats the request and lands in repeated().
        carts.removeOrdered(user, cart.quantities());
        return new Result(order, false);
    }

    private Result repeated(AppUser user, PlacedOrder order) {
        carts.removeOrdered(user, orders.quantities(order.id()));
        return new Result(order, true);
    }
}
