# Database Performance Audit

**Status:** No production performance measurements were available; no indexes or query changes were made.

## What was measured

Static extraction from local migration SQL found approximately:

| Migration set | Unique table identifiers | Unique index identifiers | Unique function identifiers |
|---|---:|---:|---:|
| Matjark | 115 | 142 | 275 |
| Control | 124 | 152 | 276 |

These are regex-derived unique names over migration history, not current-object counts. Repeated `CREATE OR REPLACE`, historical definitions, and the Matjark/Control divergence mean they must not be interpreted as the live schema or as proof of index effectiveness.

## Not measured

- `pg_stat_statements`, table sizes, index hit rates, dead tuples, or query latency.
- Production or staging `EXPLAIN (ANALYZE, BUFFERS)` plans.
- Supabase Realtime usage, slow API paths, or row counts.
- N+1 behavior under representative data volumes.

The existing [`hotspot-explain.sql`](../supabase/diagnostics/hotspot-explain.sql) is a diagnostic script, not a result set. It was not run against production.

## Safe next steps

On staging, collect bounded query plans and query statistics for catalog search, admin order queues, driver assignments, and checkout. Tie each proposed index to an observed filter/join/order pattern and compare write overhead. No production index should be added without a measured query and approval.
