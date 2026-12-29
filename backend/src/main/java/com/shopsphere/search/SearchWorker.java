package com.shopsphere.search;

import com.shopsphere.catalog.CatalogProducts;
import com.shopsphere.catalog.CatalogProducts.Product;
import com.shopsphere.search.SearchIndex.Change;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClientException;

@Component
class SearchWorker {

    private static final Logger log = LoggerFactory.getLogger(SearchWorker.class);

    record Pending(long id, long storeId, Long productId) {}
    record QueueStatus(long waitingChanges, long oldestWaitingSeconds) {}
    record Status(long documents, long waitingChanges, long oldestWaitingSeconds, boolean available) {}

    private enum Round { MORE, DONE, BUSY }

    private final JdbcClient jdbc;
    private final CatalogProducts catalog;
    private final SearchIndex index;
    private final TransactionTemplate tx;
    private final String rebuildLock;
    private final String syncLock;
    private final AtomicBoolean failing = new AtomicBoolean();

    SearchWorker(JdbcClient jdbc, CatalogProducts catalog, SearchIndex index, PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.catalog = catalog;
        this.index = index;
        rebuildLock = "shop.search.rebuild." + index.name();
        syncLock = "shop.search.sync." + index.name();
        tx = new TransactionTemplate(transactions);
        // Lock queue records without gap locks so triggers can append during Elasticsearch calls.
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    void sync() {
        try {
            if (index.aliasTargets().isEmpty()) {
                boolean built = tx.execute(status -> withLock(rebuildLock, 0, false,
                        () -> withLock(syncLock, 0, false, () -> {
                            if (index.aliasTargets().isEmpty()) {
                                build();
                            }
                            return true;
                        })));
                if (!built) {
                    return;
                }
            }
            Round round;
            do {
                round = tx.execute(status -> withLock(syncLock, 0, Round.BUSY, this::applyChanges));
            } while (round == Round.MORE);
            if (round == Round.DONE) {
                recovered();
            }
        } catch (PessimisticLockingFailureException busy) {
            // Another transaction already has the queue records. Try on the next round.
        } catch (RestClientException unavailable) {
            failed(unavailable);
        }
    }

    private Round applyChanges() {
        // Let a requested rebuild take the sync lock as soon as the current batch finishes.
        Integer rebuilding = jdbc.sql("SELECT IS_FREE_LOCK(:name)").param("name", rebuildLock)
                .query(Integer.class).single();
        if (rebuilding == null || rebuilding == 0) {
            return Round.BUSY;
        }
        // SKIP LOCKED leaves out changes whose transaction is still open, so one slow merchant edit cannot hold up the
        // rest. The sync lock already keeps workers apart, so a later change can never be sent before an earlier one.
        List<Pending> pending = jdbc.sql("""
                SELECT id, store_id, product_id FROM search_changes ORDER BY id LIMIT 500 FOR UPDATE SKIP LOCKED
                """).query(Pending.class).list();
        if (pending.isEmpty()) {
            return Round.DONE;
        }

        List<Long> products = pending.stream().map(Pending::productId).filter(id -> id != null).distinct().toList();
        send(index.name(), products);
        for (long store : pending.stream().filter(change -> change.productId() == null)
                .map(Pending::storeId).distinct().toList()) {
            long after = 0;
            while (true) {
                List<Long> ids = jdbc.sql("""
                        SELECT id FROM products WHERE store_id = :store AND id > :after ORDER BY id LIMIT 1000
                        """).param("store", store).param("after", after).query(Long.class).list();
                if (ids.isEmpty()) {
                    break;
                }
                send(index.name(), ids);
                after = ids.getLast();
            }
        }
        index.refresh(index.name());
        jdbc.sql("DELETE FROM search_changes WHERE id IN (:ids)")
                .param("ids", pending.stream().map(Pending::id).toList()).update();
        return Round.MORE;
    }

    private void send(String target, List<Long> ids) {
        Map<Long, Product> visible = catalog.byIds(ids).stream().collect(Collectors.toMap(Product::id, product -> product));
        index.bulk(target, ids.stream().map(id -> new Change(id, visible.get(id))).toList());
    }

    private void build() {
        List<String> previous = index.aliasTargets();
        String target = index.name() + "-" + System.currentTimeMillis();
        try {
            index.create(target);
            long after = 0;
            while (true) {
                List<Product> page = catalog.visibleAfter(after);
                if (page.isEmpty()) {
                    break;
                }
                index.bulk(target, page.stream().map(product -> new Change(product.id(), product)).toList());
                after = page.getLast().id();
            }
            index.refresh(target);
        } catch (RuntimeException e) {
            // The next round starts over, so half-built indexes must not pile up.
            try {
                index.delete(target);
            } catch (RestClientException unavailable) {
                e.addSuppressed(unavailable);
            }
            throw e;
        }
        index.switchAlias(target, previous);
        for (String old : index.physicalIndexes()) {
            if (!old.equals(target)) {
                index.delete(old);
            }
        }
    }

    boolean rebuildInBackground() {
        var accepted = new CompletableFuture<Boolean>();
        Thread.startVirtualThread(() -> {
            try {
                boolean built = tx.execute(status -> withLock(rebuildLock, 0, false, () -> {
                    accepted.complete(true);
                    return withLock(syncLock, -1, false, () -> {
                        build();
                        return true;
                    });
                }));
                accepted.complete(false);
                if (built) {
                    recovered();
                    sync();
                } else if (Boolean.TRUE.equals(accepted.getNow(false))) {
                    failed(new IllegalStateException("Search sync did not release its lock for rebuild"));
                }
            } catch (RuntimeException e) {
                accepted.completeExceptionally(e);
                failed(e);
            }
        });
        return accepted.join();
    }

    private <T> T withLock(String name, int seconds, T busy, Supplier<T> action) {
        Integer acquired = jdbc.sql("SELECT GET_LOCK(:name, :seconds)")
                .param("name", name).param("seconds", seconds).query(Integer.class).single();
        if (acquired == null || acquired != 1) {
            return busy;
        }
        // These session locks keep rebuilds and bulk sends apart across application instances.
        try {
            return action.get();
        } finally {
            jdbc.sql("SELECT RELEASE_LOCK(:name)").param("name", name).query(Integer.class).single();
        }
    }

    Status status() {
        QueueStatus queue = jdbc.sql("""
                SELECT COUNT(*) AS waiting_changes,
                       COALESCE(TIMESTAMPDIFF(SECOND, MIN(created_at), CURRENT_TIMESTAMP(3)), 0) AS oldest_waiting_seconds
                FROM search_changes
                """).query(QueueStatus.class).single();
        try {
            return new Status(index.documents(), queue.waitingChanges(), queue.oldestWaitingSeconds(), true);
        } catch (RestClientException unavailable) {
            return new Status(0, queue.waitingChanges(), queue.oldestWaitingSeconds(), false);
        }
    }

    private void failed(RuntimeException error) {
        if (failing.compareAndSet(false, true)) {
            log.warn("Search synchronization failed. Pending changes will be retried.", error);
        }
    }

    private void recovered() {
        if (failing.compareAndSet(true, false)) {
            log.info("Search synchronization recovered.");
        }
    }
}
