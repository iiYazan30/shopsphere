package com.shopsphere.merchant;

import com.shopsphere.merchant.MerchantRepository.OrderHeader;
import com.shopsphere.merchant.MerchantRepository.OrderLine;
import com.shopsphere.merchant.MerchantRepository.OrderRow;
import com.shopsphere.merchant.MerchantRepository.Payment;
import com.shopsphere.retry.RetryOnDeadlock;
import com.shopsphere.tenancy.MerchantStore;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/merchant/stores/{storeId}/orders")
public class MerchantOrderController {

    private static final String STATUSES = "pending|paid|fulfilled|shipped|delivered|cancelled|refunded";

    record Order(OrderHeader order, List<OrderLine> items, List<Payment> payments) {}
    record Page(List<OrderRow> items, String nextCursor) {}
    record StatusChange(@NotNull @Pattern(regexp = STATUSES) String status) {}

    private record Cursor(LocalDateTime time, long id) {
        static Cursor parse(String value) {
            String[] parts = value.split("_", -1);
            try {
                if (parts.length == 2 && parts[1].matches("[1-9][0-9]*")) {
                    LocalDateTime time = LocalDateTime.parse(parts[0]);
                    if (time.getYear() >= 1000 && time.getYear() <= 9999) {
                        return new Cursor(time, Long.parseLong(parts[1]));
                    }
                }
            } catch (DateTimeParseException | NumberFormatException e) {
                throw badCursor();
            }
            throw badCursor();
        }

        private static ResponseStatusException badCursor() {
            return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid order cursor.");
        }
    }

    private final MerchantRepository merchants;

    MerchantOrderController(MerchantRepository merchants) {
        this.merchants = merchants;
    }

    @GetMapping
    Page orders(MerchantStore store, @RequestParam(required = false) @Pattern(regexp = STATUSES) String status,
                @RequestParam(required = false) String cursor,
                @RequestParam(defaultValue = "50") @Min(1) @Max(100) int limit) {
        Cursor before = cursor == null ? new Cursor(null, 0) : Cursor.parse(cursor);
        List<OrderRow> items = merchants.orders(store, status, before.time(), before.id(), limit + 1);
        if (items.size() <= limit) {
            return new Page(items, null);
        }
        OrderRow last = items.get(limit - 1);
        String next = last.createdAt().format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) + "_" + last.id();
        return new Page(items.subList(0, limit), next);
    }

    @GetMapping("/{orderId}")
    Order order(MerchantStore store, @PathVariable long orderId) {
        OrderHeader order = merchants.order(store, orderId).orElseThrow(MerchantOrderController::notFound);
        return new Order(order, merchants.orderLines(store, orderId), merchants.payments(store, orderId));
    }

    @PatchMapping("/{orderId}/status")
    @RetryOnDeadlock
    @Transactional
    public Order changeStatus(MerchantStore store, @PathVariable long orderId, @Valid @RequestBody StatusChange body) {
        String from = merchants.lockOrder(store, orderId).orElseThrow(MerchantOrderController::notFound);
        String to = body.status();
        if (!allowed(from, to)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Cannot change order status from " + from + " to " + to + ".");
        }
        merchants.setOrderStatus(store, orderId, to);
        switch (to) {
            case "paid", "delivered" -> merchants.setPaymentStatus(store, orderId, "authorized", "captured");
            case "cancelled" -> {
                merchants.returnStock(store, orderId);
                merchants.setPaymentStatus(store, orderId, "authorized", "failed");
                merchants.setPaymentStatus(store, orderId, "captured", "refunded");
            }
            case "refunded" -> merchants.setPaymentStatus(store, orderId, "captured", "refunded");
        }
        return order(store, orderId);
    }

    private static boolean allowed(String from, String to) {
        return switch (from) {
            case "pending" -> to.equals("paid") || to.equals("fulfilled") || to.equals("cancelled");
            case "paid" -> to.equals("fulfilled") || to.equals("cancelled");
            case "fulfilled" -> to.equals("shipped") || to.equals("cancelled");
            case "shipped" -> to.equals("delivered");
            case "delivered" -> to.equals("refunded");
            default -> false;
        };
    }

    private static ResponseStatusException notFound() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND);
    }
}
