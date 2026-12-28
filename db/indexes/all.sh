#!/usr/bin/env bash
# Step 6 from start to end, one index at a time. About 30 minutes; stop other heavy work first.
set -euo pipefail
try() { echo "== $1"; bash db/indexes/try.sh "$@"; }
try uq_orders_number orders V9 order_by_number
try idx_orders_store_created_total orders V10 recent_orders_store store_dashboard_kpis top_products_store \
  order_search_by_city store_orders_by_status store_orders_by_status_rare
try idx_payments_status_created payments V11 refunds_report
# Experiments: each is dropped after it is measured.
try x_orders_store_status_created orders "(store_id, status, created_at)" store_orders_by_status store_orders_by_status_rare
try x_orders_created_status_total orders "(created_at, status, total)" daily_revenue_platform
try x_customers_store_lastname customers "(store_id, last_name)" customer_search_lastname
export BEFORE_RUNS=1    # each run reads all 44M events
try idx_events_session events V12 events_for_session
try idx_events_store_time_type events V13 events_by_type_store
try idx_events_product_type events V14 product_view_funnel
try x_events_product_type_session events "(product_id, event_type, session_id)" product_view_funnel
