package com.shopsphere.auth;

import java.io.Serializable;

/** The signed-in person, as kept in the session. tenantId is set for merchants only. */
public record AppUser(long id, String email, String fullName, Role role, Integer tenantId) implements Serializable {
}
