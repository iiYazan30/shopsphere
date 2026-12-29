package com.shopsphere.checkout;

import java.math.BigDecimal;

record PlacedOrder(long id, String orderNumber, String status, String currency, BigDecimal total) {
}
