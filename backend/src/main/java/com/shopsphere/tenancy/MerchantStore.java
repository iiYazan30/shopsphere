package com.shopsphere.tenancy;

/**
 * A store that was already checked to belong to the signed-in merchant. Only StoreAccess creates one from a request.
 * Merchant repositories take this instead of a store id, so they cannot be called with an unchecked id.
 */
public record MerchantStore(int id, int tenantId, String name, String slug, String currency, String status) {
}
