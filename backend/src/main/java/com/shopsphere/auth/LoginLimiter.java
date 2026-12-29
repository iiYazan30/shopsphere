package com.shopsphere.auth;

import java.time.Duration;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

/** Stops password guessing: 10 wrong passwords for one email from one address, then a 15-minute wait. */
@Component
class LoginLimiter {

    private static final int LIMIT = 10;
    private static final Duration WINDOW = Duration.ofMinutes(15);

    private final StringRedisTemplate redis;

    LoginLimiter(StringRedisTemplate redis) {
        this.redis = redis;
    }

    boolean isBlocked(String email, String address) {
        String failures = redis.opsForValue().get(key(email, address));
        return failures != null && Integer.parseInt(failures) >= LIMIT;
    }

    void recordFailure(String email, String address) {
        String key = key(email, address);
        redis.opsForValue().setIfAbsent(key, "0", WINDOW);
        redis.opsForValue().increment(key);
    }

    void clear(String email, String address) {
        redis.delete(key(email, address));
    }

    private static String key(String email, String address) {
        return "login-failures:" + address + ":" + email;
    }
}
