# Step 8: accounts, roles, and merchants kept apart

29 December 2026, on the full data.

**Result: merchant 1 asks for merchant 2's store, order or product and gets 404, the same answer as for something that
does not exist. Every merchant endpoint is attacked by a test, and a new endpoint joins that test by itself.**

| File | What it is | Command |
|---|---|---|
| `isolation-demo.txt` | 14 requests by five kinds of visitor, the cookie flags, and signing out | `bash backend/isolation-demo.sh` |
| `broken-on-purpose.txt` | Four protections removed one at a time; the tests caught all four | by hand, then `bash backend/test.sh -Dtest=EveryEndpointIsolationTest` |

All 39 backend tests pass (`bash backend/test.sh`).

## How it works

- **One place.** `tenancy/StoreAccess.java` runs before every address under `/api/merchant/stores/{storeId}` and looks
  for `WHERE id = ? AND tenant_id = ?`. The tenant comes from the session, never from the request. The controller
  receives a checked `MerchantStore`, and the repositories accept only that, not a bare id.
- **Rows inside the store.** Every query also filters by `store_id`, so another store's order number inside your own
  address is a 404 too.
- **Tenant, not store.** 20 merchants in the data own two stores, so the check is on `tenant_id`.
- **Sessions** are in Redis, in an `HttpOnly`, `SameSite=Lax` cookie. Signing out deletes the session at once.
- **Passwords** are stored as bcrypt. A wrong password and an unknown email give the same answer, and ten wrong
  passwords for one email from one address block it for 15 minutes.
- **Audit.** Each transaction tells MySQL who is acting and clears it at the end, because connections are reused. A
  test with a single connection proves the next change does not inherit the user.

## Known limit

Disabling an account stops new sign-ins, but a session that is already open lasts until it expires (12 hours).
No screen disables accounts yet.
