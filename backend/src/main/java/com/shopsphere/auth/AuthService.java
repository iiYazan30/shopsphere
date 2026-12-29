package com.shopsphere.auth;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Optional;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final LoginLimiter limiter;
    private final String unusedHash;

    AuthService(UserRepository users, PasswordEncoder passwords, LoginLimiter limiter) {
        this.users = users;
        this.passwords = passwords;
        this.limiter = limiter;
        this.unusedHash = passwords.encode("no account has this password");
    }

    AppUser login(String rawEmail, String password, String address) {
        String email = normalize(rawEmail);
        if (limiter.isBlocked(email, address)) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Too many wrong passwords. Try again in 15 minutes.");
        }
        Optional<UserRepository.Login> login = users.findByEmail(email);
        // Checks a hash even for an unknown email, so the response time does not reveal which emails exist.
        boolean correct = passwords.matches(password, login.map(UserRepository.Login::passwordHash).orElse(unusedHash));
        if (!correct || login.isEmpty() || !login.get().active()) {
            limiter.recordFailure(email, address);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "The email or password is wrong.");
        }
        limiter.clear(email, address);
        return login.get().user();
    }

    @Transactional
    public AppUser registerCustomer(String email, String password, String fullName) {
        return register(email, password, fullName, Role.CUSTOMER, null);
    }

    /** The business (tenant) and its first account are created together or not at all. */
    @Transactional
    public AppUser registerMerchant(String email, String password, String fullName, String businessName, String countryCode) {
        int tenantId = users.insertTenant(businessName.strip(), countryCode);
        return register(email, password, fullName, Role.MERCHANT, tenantId);
    }

    private AppUser register(String rawEmail, String password, String rawName, Role role, Integer tenantId) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The password is too long.");
        }
        String email = normalize(rawEmail);
        String fullName = rawName.strip();
        try {
            long id = users.insert(email, passwords.encode(password), fullName, role, tenantId);
            return new AppUser(id, email, fullName, role, tenantId);
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }
    }

    private static String normalize(String email) {
        return email.strip().toLowerCase(Locale.ROOT);
    }
}
