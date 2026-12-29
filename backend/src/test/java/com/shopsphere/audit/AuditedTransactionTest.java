package com.shopsphere.audit;

import static org.assertj.core.api.Assertions.assertThat;

import com.shopsphere.ApiTest;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** One pooled connection, so a leftover user would certainly be seen by the next change. */
@TestPropertySource(properties = "spring.datasource.hikari.maximum-pool-size=1")
class AuditedTransactionTest extends ApiTest {

    @Autowired
    private PlatformTransactionManager transactions;

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void theLogNamesTheUserAndTheNextChangeDoesNotInheritThem() {
        Business business = business();
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated(business.merchant(), null, List.of()));
        new TransactionTemplate(transactions).executeWithoutResult(tx -> setPrice(business, 55));
        SecurityContextHolder.clearContext();
        setPrice(business, 60);

        List<Map<String, Object>> log = jdbc.sql("""
                        SELECT actor_user_id AS actor, actor_role AS role FROM audit_log
                        WHERE table_name = 'products' AND row_id = ? ORDER BY id""")
                .param(business.productId()).query().listOfRows();
        assertThat(log).hasSize(2);
        assertThat(((Number) log.get(0).get("actor")).longValue()).isEqualTo(business.merchant().id());
        assertThat(log.get(0).get("role")).isEqualTo("merchant");
        assertThat(log.get(1).get("actor")).isNull();
    }

    private void setPrice(Business business, int price) {
        jdbc.sql("UPDATE products SET price = ? WHERE id = ?").params(price, business.productId()).update();
    }
}
