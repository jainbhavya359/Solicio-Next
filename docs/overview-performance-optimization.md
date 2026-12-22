# Overview Dashboard Performance Optimization

This document explains **why** the Solicio dashboard Overview section felt slow on initial load, **what** was changed to fix it, **how** data freshness and tenant isolation are guaranteed, and **what** remains intentionally unchanged.

---

## 1. Root Causes Identified (Before Optimization)

Before changing any code, the full request path from `/dashboard` to MongoDB Atlas was traced:

| Bottleneck | Where it lived | Impact |
|---|---|---|
| **Client-only waterfall** | `src/app/dashboard/page.tsx` → `DashBoard.tsx` | `page.tsx` returned no data. The browser had to download JS, hydrate React, wait for Clerk's client-side `useUser()` hook to resolve `email`, and *only then* start API calls. |
| **All-or-nothing loading gate** | `DashBoard.tsx` (`loadingDashboard`) | 7 overview requests ran inside one `Promise.allSettled`. The entire Overview (including the date bar and already-ready KPIs) stayed hidden behind `<OverviewSkeleton />` until the single slowest widget finished. Even switching to the **Inventory** tab was blocked by this flag. |
| **8× external Clerk `currentUser()` calls** | `src/lib/auth/session.ts` | Every parallel API request called `auth()` **and** `currentUser()`, triggering up to 8 redundant external HTTP requests to Clerk's API on a single dashboard visit. |
| **~22 overlapping MongoDB queries** | `src/lib/api/dashboard.ts`, `sales-trend`, `profit-loss`, `cash-flow`, `health/engines/*` | `sales-trend` (×2) and `profit-loss` (×2) scanned `StockLayer` 4 times and `LedgerEntry` 6 times for overlapping windows. `health/summary` ran 8 more queries—3 engines downloaded raw `.find()` documents into Node.js, and `TotalStock` was queried twice. |
| **No Redis caching on heavy endpoints** | `src/lib/cache/redis.ts` | Only `inventory` and `company-profile` were cached. The 4 heaviest Overview endpoints (`sales-trend`, `profit-loss`, `cash-flow`, `health/summary`) recomputed from MongoDB on every load/refresh. |

---

## 2. What Was **Not** Changed (and Why)

- **No database schema changes or migrations.** Existing `LedgerEntry` and `StockLayer` compound indexes (`{ email, date, createdAt }`, `{ email, voucherType, isReversal, date }`, `{ email, date, qtyRemaining }`) already serve the optimized queries well.
- **No new npm packages.** Implemented purely with the existing stack: Next.js 16 App Router, React 19, Upstash Redis, and Mongoose 9.
- **No breaking API changes.** Existing endpoints (`/api/insights/sales-trend`, `/api/profit-loss`, `/api/cash-flow`, `/api/health/summary`, `/api/inventory`) remain intact for other tabs and consumers.
- **No financial accuracy trade-offs.** All totals, FIFO COGS, closing-stock adjustments, reversals, returns, and rounding (`roundMoney`) remain server-side and mathematically identical.

---

## 3. Optimization Architecture (After)

### Before vs. After Request Flow

```mermaid
flowchart TD
  subgraph Before["Before (Client Waterfall)"]
    B1["GET /dashboard (empty shell)"] --> B2["Hydrate JS + Clerk useUser()"]
    B2 --> B3["8 parallel HTTP API calls"]
    B3 --> B4["8x Clerk currentUser() calls"]
    B4 --> B5["~22 MongoDB queries (0 cache on heavy endpoints)"]
    B5 --> B6["Wait for slowest call -> hide skeleton"]
  end

  subgraph After["After (SSR Prefetch + Consolidated + Cached)"]
    A1["GET /dashboard (Server Component)"] --> A2["resolveAuthenticatedEmail() (0-1 call)"]
    A2 --> A3["Direct server services (no HTTP loopback)"]
    A3 --> A4["Upstash Redis HIT -> 0 DB queries"]
    A3 --> A5["Redis MISS -> ~8 deduplicated MongoDB aggregations"]
    A4 --> A6["HTML streams with real KPIs, charts & health score"]
    A5 --> A6
  end
```

### Summary of Improvements

| Metric | Before | After (Cold Cache) | After (Warm Cache) |
|---|---|---|---|
| Client HTTP calls on initial load | 8 (7 overview + profile) | 0 for overview/health (SSR-hydrated) | 0 for overview/health (SSR-hydrated) |
| Client HTTP calls on date change | 7 parallel calls | 1 (`/api/dashboard/overview`) | 1 (`/api/dashboard/overview`) |
| Clerk `currentUser()` calls per load | Up to 8 | 0 (if in JWT claims) or 1 (deduped) | 0 (5-min per-`userId` cache) |
| MongoDB queries for full overview | ~22 queries (incl. raw `.find()`) | ~8 targeted aggregations | **0** |
| Date filter bar during load | Hidden by skeleton | Always visible & interactive | Always visible & interactive |
| Refresh / date change UX | Full-page blank skeleton | Stale-while-revalidate (subtle fade + spinner) | Instant from client `Map` cache |

---

## 4. Detailed Breakdown of Changes

### A. Deduplicated Clerk Auth (`src/lib/auth/session.ts`)
- Added `resolveAuthenticatedEmail()` used by both API routes and the Server Component `page.tsx`.
- Resolution order:
  1. Verified JWT `sessionClaims` (`email`, `primary_email`, `primary_email_address`) → **0 network calls** when configured in Clerk.
  2. Bounded in-memory cache (`MAX_ENTRIES = 500`, `TTL = 5 min`) keyed by Clerk's cryptographically verified `userId`.
  3. In-flight promise deduplication (`inFlightEmailLookups`) so concurrent parallel requests share **1** `currentUser()` call instead of 8.
- Tenant isolation is unchanged: client-supplied `email` is never trusted; mismatches return `403`.
- **Bonus:** Because all 47 API routes use `requireAuthenticatedBusiness()`, every other dashboard section benefits automatically.

### B. Consolidated Overview Service & Route
- Created `src/lib/services/inventory.ts` (shared cached `getInventorySummary`).
- Created `src/lib/services/overview.ts` (`getOverviewCriticalData`, `getCashFlowSummary`).
- Created `GET /api/dashboard/overview` (`src/app/api/dashboard/overview/route.ts`) returning `X-Cache` and `X-Cache-Reason` diagnostic headers.
- Existing `/api/inventory`, `/api/cash-flow`, and `/api/health/summary` now delegate cleanly to the shared cached services to avoid duplicated logic.

How `getOverviewCriticalData` eliminated duplicate MongoDB scans:
1. **Single `LedgerEntry.$facet`** over `[prevStartInclusive, endExclusive)` computes all 6 slices in one pass:
   - `currentDaily`, `prevDaily`
   - `currentTopProducts`, `prevTopProducts`
   - `currentPnl`, `prevPnl`
2. **Single `LedgerEntry` post-period COGS aggregation** (`date >= prevEndExclusive`) grouped by `{ afterCurrentEnd, voucherType, isReversal }` reconstructs closing-stock COGS adjustments for **both** current and previous periods.
3. **Single `StockLayer` bucketed aggregation** grouped by `{ beforePrevEnd, beforeCurrentEnd }` reconstructs:
   - current stock value (all buckets),
   - stock layers before current period end,
   - stock layers before previous period end.
4. Reuses cached `getCashFlowSummary(email)` and `getInventorySummary(email)`.

### C. MongoDB Aggregation Refactor for Business Health Engines
- Created `src/lib/services/health.ts` (`getHealthSummary`) which reads `TotalStock` **once** and passes it to both `computeStockMovement` and `computeInventoryBalance`.
- Refactored each engine to eliminate raw `.find()` document transfers into Node.js:
  - `src/health/engines/stockMovement.ts` — accepts optional `preloadedStock` and filters `quantity > 0` in memory (no duplicate `TotalStock` query).
  - `src/health/engines/salesTrend.ts` — replaced `LedgerEntry.find()` with daily `$group` aggregation; narrowed `momentum` and `priceTrend` literal unions and removed unused code/`any`.
  - `src/health/engines/inventoryBalanace.ts` — replaced 3 separate `LedgerEntry.find()` queries + duplicate `TotalStock.find()` with **1** conditional `$group` aggregation (`sales30`, `sales15`, `purchases15`) + shared `preloadedStock`.
  - `src/health/engines/activityRecency.ts` — replaced `LedgerEntry.find().sort()` with **1** `$facet` aggregation returning summary stats and voucher-type counts.
- Serializes `lastActivityDate` to ISO string so Next.js Server Component props and Redis JSON serialization remain clean.
- **Note for Alerts tab:** `/api/health/stock-movement` reuses `computeStockMovement`, so it benefits automatically.

### D. Versioned Upstash Redis Caching & O(1) Invalidation (`src/lib/cache/redis.ts`)
Overview queries depend on arbitrary `(from, to)` date ranges, so deleting every cached range with Redis `SCAN` would be slow and fragile. Instead, each tenant has a single monotonic revision counter:

```text
solicio:biz:<email>:ledger-rev
```

Every time a cached financial summary is read, the key embeds the current revision **and** the current IST calendar day (`formatBusinessDateYMD` in `src/utils/dates.ts`):

- `solicio:biz:<email>:v<rev>:overview:<from>:<to>:<todayIST>` (TTL: 3 min)
- `solicio:biz:<email>:v<rev>:cash-flow:<todayIST>` (TTL: 3 min)
- `solicio:biz:<email>:v<rev>:health-summary:<todayIST>` (TTL: 5 min)

**Post-commit invalidation (`bumpLedgerCacheVersion(email)`):**
Called **only after** `session.commitTransaction()` succeeds (or after a product write commits) in:
- `src/app/api/stock/route.ts` (Purchase)
- `src/app/api/sellStock/route.ts` (Sale)
- `src/app/api/ledger/route.ts` (Manual ledger entry)
- `src/app/api/ledger/reverse/route.ts` (Reversal)
- `src/app/api/financial-entry/route.ts` (Expense / TaxPayment / StockWriteOff)
- `src/app/api/products/route.ts` (Product create / update / delete)
- `src/app/api/composite-product/route.ts` (Composite product create)

Bumping `ledger-rev` instantly invalidates **all** cached date ranges, cash flow, and health score in **O(1)** time. Old entries expire automatically via TTL. If Redis is down or unconfigured, `getLedgerCacheVersion` returns `0` and queries fall back cleanly to MongoDB.

### E. Server Component Prefetch & Non-Blocking UI
- `src/app/dashboard/page.tsx` (`force-dynamic`):
  - Computes default 7-day range in IST (`formatBusinessDateYMD`).
  - Resolves authenticated email on the server and prefetches `getOverviewCriticalData` + `getHealthSummary` in parallel with `Promise.allSettled`.
  - If SSR auth or prefetch fails, falls back gracefully so `<Dashboard />` fetches on the client without breaking the page.
- `src/features/dashboard/DashBoard.tsx`:
  - Initializes state directly from SSR props and skips redundant mount fetches.
  - Keeps the **Date range** bar always visible and interactive.
  - Splits loading into `loadingOverview`, `refreshingOverview`, and `loadingHealth` so Health Score never blocks KPIs or charts.
  - Adds a client `Map` cache (`overviewCacheRef`) keyed by `${fromDate}|${toDate}` (cleared on mutation reload or manual Refresh) and a stale-while-revalidate refresh fade (`opacity: 0.72` + spinning `RefreshCw`).
  - Decouples the **Inventory** tab from Overview's loading state.

---

## 5. Verification Performed

- **Unit tests:** Added `src/__tests__/overviewPerformance.test.ts` (7 tests) covering IST date rollover, KPI `percentChange`, `buildSalesTrendPayload`, `aggregatePnlTotals`, Clerk JWT claims shortcut, concurrent `currentUser()` deduplication + `403` tenant isolation, and versioned Redis cache key isolation.
  - Full Vitest suite: **14 test files, 65 tests passing**.
- **TypeScript:** `npx tsc --noEmit` — **0 errors**.
- **ESLint:** Zero errors/warnings across all modified and newly created files.
- **Production build:** `npm run build` — **passed** (exit code `0`, `/dashboard` and `/api/dashboard/overview` compiled cleanly as dynamic server-rendered routes, `56/56` static pages generated).

---

## 6. Known Follow-Ups (Intentionally Out of Scope Here)

1. **Timezone alignment in health engines:** `computeSalesTrend` and `computeActivityRecency` still bucket dates in UTC (preserved intentionally for exact parity with previous scores), whereas `/api/dashboard/overview` and `/api/insights/sales-trend` bucket in IST (`+05:30`). Aligning those can be done in a separate, explicit accuracy change.
2. **Other dashboard tabs:** `Books` (`/api/books`), `Ledger` (`/api/ledger`), `StockValuation` (`/api/stock-valuation`), `AlertsFeed` (`/api/alerts`), and standalone `ProfitLossReport` (`/api/profit-loss`) are not cached in Redis yet and can be optimized separately if needed.
3. **Clerk JWT template optimization:** Adding the user's primary `email` claim in the Clerk Dashboard session token template lets `resolveAuthenticatedEmail()` skip `currentUser()` even on cold serverless starts.
4. **Future large-scale option:** If a single tenant grows to tens of thousands of ledger rows, consider adding a maintained `DailySummary` roll-up collection updated on commit.
