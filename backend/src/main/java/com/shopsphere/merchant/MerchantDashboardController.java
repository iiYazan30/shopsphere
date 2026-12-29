package com.shopsphere.merchant;

import com.shopsphere.merchant.MerchantRepository.DailyStatus;
import com.shopsphere.merchant.MerchantRepository.TopProduct;
import com.shopsphere.tenancy.MerchantStore;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/merchant/stores/{storeId}/dashboard")
public class MerchantDashboardController {

    record Dashboard(String currency, LocalDate from, LocalDate to, BigDecimal revenue, long orders,
                     BigDecimal averageOrder, BigDecimal previousRevenue, List<Day> days, List<StatusCount> statuses,
                     List<TopProduct> topProducts, long lowStock) {}
    record Day(LocalDate date, long orders, BigDecimal revenue) {}
    record StatusCount(String status, long orders) {}
    private final MerchantRepository merchants;

    MerchantDashboardController(MerchantRepository merchants) {
        this.merchants = merchants;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public Dashboard dashboard(MerchantStore store, @RequestParam(defaultValue = "30") @Min(1) @Max(90) int days) {
        LocalDate to = LocalDate.now();
        LocalDate from = to.minusDays(days - 1);
        LocalDate end = to.plusDays(1);
        List<DailyStatus> rows = merchants.dailyStatuses(store, from.minusDays(days).atStartOfDay(), end.atStartOfDay());

        BigDecimal previousRevenue = BigDecimal.ZERO;
        Map<LocalDate, Day> byDate = new HashMap<>();
        Map<String, Long> byStatus = new TreeMap<>();
        for (DailyStatus row : rows) {
            if (row.date().isBefore(from)) {
                previousRevenue = previousRevenue.add(row.revenue());
            } else {
                byStatus.merge(row.status(), row.orders(), Long::sum);
                Day day = byDate.getOrDefault(row.date(), new Day(row.date(), 0, BigDecimal.ZERO));
                byDate.put(row.date(), new Day(row.date(), day.orders() + row.sales(), day.revenue().add(row.revenue())));
            }
        }
        List<Day> daily = new ArrayList<>();
        BigDecimal revenue = BigDecimal.ZERO;
        long orders = 0;
        for (LocalDate date = from; date.isBefore(end); date = date.plusDays(1)) {
            Day day = byDate.getOrDefault(date, new Day(date, 0, BigDecimal.ZERO));
            daily.add(day);
            revenue = revenue.add(day.revenue());
            orders += day.orders();
        }
        BigDecimal average = orders == 0 ? BigDecimal.ZERO : revenue.divide(BigDecimal.valueOf(orders), 2, RoundingMode.HALF_UP);
        List<StatusCount> statuses = byStatus.entrySet().stream()
                .map(entry -> new StatusCount(entry.getKey(), entry.getValue())).toList();
        return new Dashboard(store.currency(), from, to, revenue, orders, average, previousRevenue, daily, statuses,
                merchants.topProducts(store, from.atStartOfDay(), end.atStartOfDay()), merchants.lowStock(store));
    }
}
