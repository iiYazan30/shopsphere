package com.shopsphere.cart;

import com.shopsphere.auth.AppUser;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.SortedMap;
import java.util.TreeMap;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Component;

/** What is in Redis for a cart: the store, and a quantity for each product id. */
@Component
public class CartStorage {

    public record Contents(long storeId, SortedMap<Long, Integer> quantities) {
        public boolean isEmpty() {
            return quantities.isEmpty();
        }
    }

    /** Leaves whatever the customer added or changed while the order was being placed. */
    private static final DefaultRedisScript<Long> REMOVE_ORDERED = new DefaultRedisScript<>("""
            for i = 1, #ARGV, 2 do
                if redis.call('HGET', KEYS[1], ARGV[i]) == ARGV[i + 1] then
                    redis.call('HDEL', KEYS[1], ARGV[i])
                end
            end
            if redis.call('HLEN', KEYS[1]) == 1 then redis.call('DEL', KEYS[1]) end
            return 1
            """, Long.class);

    private final StringRedisTemplate redis;

    CartStorage(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public Contents read(AppUser user) {
        Map<String, String> fields = redis.<String, String>opsForHash().entries(key(user));
        var quantities = new TreeMap<Long, Integer>();
        fields.forEach((field, quantity) -> {
            if (!field.equals("store")) {
                quantities.put(Long.parseLong(field), Integer.parseInt(quantity));
            }
        });
        return new Contents(Long.parseLong(fields.getOrDefault("store", "0")), quantities);
    }

    public void removeOrdered(AppUser user, Map<Long, Integer> quantities) {
        List<String> values = new ArrayList<>();
        quantities.forEach((product, quantity) -> {
            values.add(product.toString());
            values.add(quantity.toString());
        });
        redis.execute(REMOVE_ORDERED, List.of(key(user)), values.toArray());
    }

    static String key(AppUser user) {
        return "cart:" + user.id();
    }
}
