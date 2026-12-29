package com.shopsphere.retry;

import org.springframework.context.annotation.Configuration;
import org.springframework.resilience.annotation.EnableResilientMethods;

/** The retry wraps the transaction, not the other way round: every attempt is a new transaction. */
@Configuration
@EnableResilientMethods
class RetryConfig {
}
