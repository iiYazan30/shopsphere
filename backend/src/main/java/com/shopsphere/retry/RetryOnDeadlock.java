package com.shopsphere.retry;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.resilience.annotation.Retryable;

/**
 * For a transaction that locks several rows. When MySQL cancels it because of a deadlock (1213) or a long wait for a
 * lock (1205), it did nothing, so the whole method runs again: up to 3 more times, after about 20, 40 and 80 ms with
 * a random part, so that two transactions do not meet again.
 *
 * Locking in one fixed order is what prevents deadlocks. This is for the ones nobody foresaw.
 */
@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@Retryable(includes = PessimisticLockingFailureException.class, maxRetries = 3, delay = 20, multiplier = 2, jitter = 15)
public @interface RetryOnDeadlock {
}
