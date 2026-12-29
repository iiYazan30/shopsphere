package com.shopsphere.audit;

import com.shopsphere.auth.AppUser;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.ConnectionHolder;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Tells MySQL who is acting at the start of every transaction, for the audit_log triggers (migration V6), and
 * forgets it at the end, because the next request reuses the same connection.
 * So every change to data must run inside @Transactional; without it the log has no user.
 */
@Component
class AuditedTransactionManager extends JdbcTransactionManager {

    AuditedTransactionManager(DataSource dataSource) {
        super(dataSource);
    }

    @Override
    protected void doBegin(Object transaction, TransactionDefinition definition) {
        super.doBegin(transaction, definition);
        Authentication current = SecurityContextHolder.getContext().getAuthentication();
        AppUser user = current != null && current.getPrincipal() instanceof AppUser appUser ? appUser : null;
        try {
            setActor(user);
        } catch (SQLException e) {
            super.doCleanupAfterCompletion(transaction);
            throw new CannotCreateTransactionException("Could not tell the database who is acting", e);
        }
    }

    @Override
    protected void doCleanupAfterCompletion(Object transaction) {
        try {
            setActor(null);
        } catch (SQLException e) {
            logger.warn("Could not clear the acting user; the pool discards broken connections", e);
        }
        super.doCleanupAfterCompletion(transaction);
    }

    private void setActor(AppUser user) throws SQLException {
        ConnectionHolder holder = (ConnectionHolder) TransactionSynchronizationManager.getResource(obtainDataSource());
        Connection connection = holder.getConnection();
        try (PreparedStatement set = connection.prepareStatement("SET @app_user_id = ?, @app_role = ?")) {
            set.setObject(1, user == null ? null : user.id());
            set.setObject(2, user == null ? null : user.role().name().toLowerCase());
            set.execute();
        }
    }
}
