---
name: solicio-dashboard-performance
description: Audits and improves Solicio dashboard performance across Next.js data fetching, MongoDB/Mongoose queries, API orchestration, caching, streaming, and client rendering. Use when dashboard pages or widgets load slowly, issue duplicate or sequential requests, show stale/incorrect data, or fail under larger datasets.
compatibility: Designed for Solicio's Next.js App Router, TypeScript, MongoDB Atlas, and Mongoose codebase. Verify installed versions before using version-specific Next.js caching or rendering APIs.
metadata:
  author: Solicio project
  version: "1.0.0"
---

# Solicio Dashboard Performance Skill

## Mission

Reduce dashboard time-to-useful-content, total data-fetch time, database load, and unnecessary client work without weakening financial correctness, tenant isolation, or data freshness. Optimize measured bottlenecks; do not perform speculative rewrites.

## 1. Reconnaissance before optimization

Before changing code:

1. Inspect the installed Next.js, React, Mongoose, MongoDB driver, and chart/library versions in `package.json` and the lockfile.
2. Trace the dashboard from route/page to Server and Client Components, API/Route Handlers, data-access functions, Mongoose models, and MongoDB queries.
3. Inventory every dashboard widget and the data it needs (for example: KPIs, sales trends, purchases, inventory, stock alerts, ledger summaries, loans, receivables, cash flow, P&L, and business-health score). Confirm which widgets really exist in the current code.
4. Build a dependency graph: mark each request/query as independent, dependent, optional, or critical-path.
5. Inspect browser Network and Console panels, server logs, API timings, and MongoDB query timings. Identify duplicate requests, sequential waterfalls, failed requests, oversized payloads, and repeated calculations.
6. Capture a baseline before changing anything. Record test conditions, representative date ranges/data volumes, endpoint timings, dashboard usable/render time, and query counts. Never invent or estimate a performance result and present it as measured.
7. Inspect how authentication, business scoping, date filters, and caching work today.

Deliver a short baseline and prioritized bottleneck list before a broad refactor. For a small, obvious bug, make the minimal safe fix and still verify it.

## 2. Data-fetch orchestration

### Parallelize independent work

- Start independent asynchronous operations together with `Promise.all()` when every result is required for the response.
- Use `Promise.allSettled()` only when each widget can genuinely succeed or fail independently and the UI has a defined partial-failure state.
- Keep true dependencies sequential. Do not parallelize operations whose later step depends on an earlier result.
- Avoid unbounded parallel fan-out. Bound concurrency for large collections, many tenants, or expensive aggregation jobs.
- Do not add artificial `setTimeout` delays or client-side waterfalls to hide latency.

Illustrative pattern (adapt names, types, and error semantics to the existing application):

```ts
const [sales, inventory, loans, alerts] = await Promise.all([
  getSalesSummary(context),
  getInventorySummary(context),
  getLoanSummary(context),
  getAlerts(context),
]);
```

Do not use a single giant request merely to reduce the request count. Compare the latency, complexity, database work, payload size, and failure behavior of parallel smaller operations versus a consolidated aggregation/query. Consolidate only when it measurably helps and remains maintainable.

### Prefer the correct server/client boundary

- In App Router Server Components, use the server-side data-access/service layer directly when a same-application HTTP call adds no value. Avoid needless server-to-self network round trips.
- Use Route Handlers for actual HTTP consumers, client-driven refreshes, integrations, or public API boundaries where they are needed.
- Keep database access, secrets, authorization, and business calculations on the server.
- Keep Client Components focused on interaction, filters, local presentation state, and browser-only APIs.
- Do not move sensitive financial data into client state merely to make it easier to share between widgets.
- Do not fetch the same resource once on the server and again on mount in the browser unless the second fetch is an intentional refresh/revalidation.

### Consolidate repeated work

- Share common data-access functions and request-scoped results instead of reimplementing the same query for different cards.
- If several widgets need the same totals, calculate them once and pass a narrow, typed result to the widgets.
- Avoid a dashboard API endpoint that becomes an unbounded, tightly coupled “do everything” handler. Keep widget-level failure boundaries and clear service contracts.
- Avoid N+1 query patterns. Batch related reads or use a measured aggregation/lookup strategy.

Next.js reference: https://nextjs.org/docs/app/getting-started/fetching-data

## 3. MongoDB and Mongoose query performance

### Shape each query to its consumer

- Select only the fields needed by the widget (`select`/projection); do not load full documents by default.
- Use `.lean()` for read-only Mongoose queries when document methods, getters, setters, virtuals, and change tracking are not required. Remember that lean results are plain objects and do not behave like hydrated Mongoose documents.
- Use bounded filters, limits, and pagination. Never load an entire ledger, stock history, or transaction collection just to calculate a dashboard card.
- Avoid unnecessary `.populate()` chains and repeated per-row lookups. Compare batching, `$lookup`, denormalized read models, or a dedicated summary query using real query plans.
- Avoid fetching large histories when the UI needs only totals, a trend bucket, or the latest N records.
- Keep returned payloads small and typed; serialize dates and exact monetary values intentionally.

Mongoose lean reference: https://mongoosejs.com/docs/tutorials/lean.html

### Aggregation pipelines

- Push filtering and shaping to MongoDB where it reduces data transfer and application CPU.
- Put selective `$match` stages early where the pipeline semantics permit; use `$project` to keep only required fields where beneficial.
- Design `$group`, `$sort`, and `$lookup` work around the actual query shape and available indexes.
- Do not assume an aggregation is automatically faster than a normal query. Compare `executionStats`, documents/keys examined, returned rows, execution time, and memory behavior.
- Avoid grouping across all historical data on every dashboard request if a bounded date filter or maintained summary can satisfy the requirement.
- Preserve the exact accounting source of truth and rounding rules when aggregating money; do not convert exact monetary values to binary floating point for convenience.

### Indexing

- Derive indexes from observed filters, sort orders, joins, and tenant/date access patterns. Do not add indexes speculatively.
- Evaluate compound index field order against the real query predicate and sort. Ensure the business/tenant scope is included wherever needed for isolation and query selectivity.
- Use `explain("executionStats")` (or the supported equivalent for the installed driver/version) to inspect winning plans, `IXSCAN`/collection scans, keys examined, and documents examined.
- Account for write amplification, memory, and storage costs before adding an index.
- Check whether an existing index already serves the query before adding another.
- Include index build/deployment impact and rollback considerations in production changes.

MongoDB references: https://www.mongodb.com/docs/manual/core/query-optimization/ and https://www.mongodb.com/docs/manual/core/aggregation-pipeline-optimization/

### Connection and workload management

- Reuse the application's established MongoDB connection/pool. Do not open a new connection for each widget or request.
- Review pool sizing and timeouts only after measuring connection wait and concurrent load; do not blindly increase pool size.
- Keep dashboard work bounded. Avoid launching dozens of expensive queries simultaneously for a single page.
- Use pagination/cursors for large lists and avoid expensive full counts when the UI does not need an exact total.

## 4. Dashboard rendering and loading UX

- Separate critical above-the-fold information from secondary widgets.
- Render critical KPIs as soon as their required data is ready; stream or defer independent secondary charts/tables with `Suspense` and appropriate loading boundaries when supported by the installed Next.js version.
- Use a meaningful skeleton that matches the final component's approximate geometry to reduce layout shift.
- Give each independent widget a well-defined loading, empty, success, and error state.
- A secondary chart failure should not blank the entire dashboard. A failure in required financial totals must be visible and must not be presented as zero.
- Avoid a single global loading state if it blocks already-ready widgets.
- Keep date range and filter state in one authoritative location (URL/search params or the existing state architecture) and prevent redundant fetches when unrelated UI state changes.
- Use Zustand for genuinely shared client interaction state, not as a duplicate server-data cache unless the existing design explicitly requires it.
- Stabilize props and avoid expensive rerenders, but do not add memoization everywhere without evidence.
- Avoid charting every raw transaction in the browser; aggregate and bound chart series to the resolution the UI needs.

Next.js streaming/data-fetching reference: https://nextjs.org/docs/app/getting-started/fetching-data

## 5. Caching and freshness policy

Financial dashboard data needs deliberate freshness rules. Never apply blanket caching to every dashboard query.

For each dataset, document:

- Is it financial/authoritative, operational, or mostly static?
- How stale may it be?
- Which mutations invalidate or refresh it?
- Is it tenant-specific, user-specific, or globally shareable?
- Does it depend on the selected date range, currency, business timezone, or accounting basis?

Rules:

- Cache only when the freshness requirement and invalidation path are known.
- Include business/tenant identity and all relevant filters in cache identity. Never share a cache entry across businesses.
- Never let a cache key omit date range, currency, timezone, accounting basis, or user permission when those affect the result.
- Invalidate or revalidate the relevant data after a successful mutation; do not invalidate before commit.
- Do not show stale financial totals as authoritative without an explicit freshness indicator/policy.
- Treat balances, ledger summaries, P&L, and cash flow more conservatively than static configuration or product metadata.
- Verify the installed Next.js version and caching mode before using `fetch` cache options, `revalidateTag`, `unstable_cache`, Cache Components, or other version-sensitive APIs. Do not assume defaults from a different Next.js version.
- If a reliable cache invalidation model is not available, prefer a fresh query over unsafe caching.

Next.js caching reference (select the documentation matching the installed version and mode): https://nextjs.org/docs/app/guides/caching

## 6. Date range and data consistency

- Normalize a user-selected range once on the server using the business's configured timezone.
- Prefer an explicit half-open interval (`startInclusive <= date < endExclusive`) to avoid duplicate/missing boundary records between adjacent periods.
- Do not rely on browser-local timezone or locale-formatted date strings for server query boundaries.
- Apply identical date semantics across sales, purchases, expenses, ledger, stock movement, loans, and comparison periods.
- Include required tenant/business filters in every collection query and aggregation lookup.
- Consider whether a dashboard combines results from different points in time. If a report requires a consistent financial snapshot, design the read consistency/materialized-summary strategy explicitly; parallel queries alone do not guarantee a cross-collection snapshot.
- Do not silently use different date definitions for KPI cards and charts.

## 7. Error handling and reliability

- Distinguish missing data from a failed query. A failed finance query must not silently become `0`, an empty success, or a green status.
- Use typed result/error handling at widget boundaries.
- Log the operation, duration, correlation/request ID, and safe diagnostic context; avoid logging secrets or full sensitive documents.
- Return safe user-facing errors and retain detailed server-side diagnostics.
- Apply timeouts and abort behavior where appropriate, but ensure cancellation does not leave partial financial writes.
- Add retry logic only for transient, safe-to-retry reads or idempotent operations. Never blindly retry non-idempotent mutations.
- Avoid retry storms and unbounded retry loops.

## 8. Performance instrumentation

Instrument enough to distinguish browser, server, network, and database bottlenecks:

- Per-widget and per-endpoint duration.
- Database connection wait and query duration where available.
- Query count per dashboard request.
- Duplicate requests and repeated identical query shapes.
- Response payload sizes.
- Dashboard time to first useful content and completion of critical widgets.
- Error rate and partial-widget failure rate.

For MongoDB, use query profiling or explain plans in an appropriate non-production/safe manner. Do not enable expensive profiling indiscriminately on production. Establish before/after comparisons using the same dataset, date range, environment, and measurement method. Report p50/p95 only when enough representative samples exist.

## 9. Tests and verification

For every optimization, verify both speed and correctness:

- Unit-test aggregation/formatting helpers with zero, one, and many records.
- Test date boundaries, empty periods, large periods, and timezone transitions where relevant.
- Compare optimized results against the previous trusted implementation or an independently checked expected result.
- Test multiple businesses and confirm there is no cross-tenant data leakage, including through `$lookup` and cached results.
- Test partial failures: one secondary widget fails while other widgets remain usable.
- Test failed critical finance requests: do not show misleading zero values.
- Check loading, empty, error, and populated states in a browser.
- Check rapid date-range changes and prevent stale responses from overwriting newer selections.
- Run TypeScript, lint, relevant unit/integration tests, and a production build using the repository's actual scripts.
- Inspect browser console and network failures after the change.
- Re-measure with the same conditions as the baseline and report actual results, not assumptions.

## 10. Implementation workflow

For a dashboard performance task, follow this sequence:

1. **Map:** enumerate widgets, requests, queries, dependencies, auth scope, and date semantics.
2. **Measure:** capture baseline and identify the largest contributors to critical-path latency.
3. **Prioritize:** fix correctness errors and high-impact bottlenecks before cosmetic optimization.
4. **Design:** propose the smallest architectural change that removes the identified bottleneck.
5. **Implement:** change one cohesive slice at a time; preserve finance rules and UI behavior.
6. **Verify:** test results, failures, tenant isolation, browser behavior, and database query plans.
7. **Compare:** report before/after timings and any trade-offs.

Do not redesign Solicio's dashboard visual language as part of a performance task unless the user asks for a redesign.

## Definition of done

A dashboard optimization is complete only when:

- The bottleneck was measured and its root cause explained.
- Independent work is parallelized without unbounded fan-out.
- Queries are bounded, selective, tenant-scoped, and supported by evidence-based indexes.
- Critical financial data has a defined freshness and failure policy.
- Loading and partial-error states are correct and useful.
- Browser, API, database, and production-build checks pass.
- Before/after performance is measured under comparable conditions.
- Financial values and tenant isolation remain correct.
