# Solicio — MSME Bookkeeping, Inventory & GST Compliance Workspace

**Live App:** [https://solicio-app.vercel.app/](https://solicio-app.vercel.app/)

[![Next.js](https://img.shields.io/badge/Next.js-16.1.1-000000?style=flat-square&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.2.3-20232a?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![MongoDB](https://img.shields.io/badge/MongoDB_Atlas-Mongoose_9.1-47a248?style=flat-square&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Upstash Redis](https://img.shields.io/badge/Upstash-Redis_Cache-00e9a3?style=flat-square&logo=redis&logoColor=black)](https://upstash.com/)
[![Clerk](https://img.shields.io/badge/Clerk-Auth_6.36-6c47ff?style=flat-square&logo=clerk&logoColor=white)](https://clerk.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38bdf8?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vitest](https://img.shields.io/badge/Vitest-3.2-6e9f18?style=flat-square&logo=vitest&logoColor=white)](https://vitest.dev/)

---

## Overview

**Solicio** is a full-stack business management, accounting, inventory, and Indian GST workflow platform built for small and medium businesses (MSMEs).

Instead of juggling separate spreadsheets for stock counts, Tally-style bills, profit & loss reports, GSTR-1 exports, and GSTR-2B matching, Solicio connects every transaction inside one **multi-tenant, double-entry workspace**. Every purchase, sale, payment, expense, and reversal atomically updates inventory cost layers, books of accounts, GST registers, cash flow, and real-time business health insights.

> **Sandbox Safety Note:** All e-Invoice IRN generation, QR codes, E-Way Bills, and GSP GSTR-2B sync run in **local Sandbox Simulator mode (`EINVOICE_PROVIDER=sandbox`)** by default. Zero requests are sent to the live Government GST Portal, no GST API credentials are required, and simulated documents are clearly tagged **`SANDBOX / SIMULATED — NOT FILED WITH GST PORTAL`**.

---

## Screenshots

![Solicio Homepage Hero](docs/images/home-hero.jpg)

| Books of Accounts & GST Showcase | Business Overview & Health Score |
|---|---|
| ![Books of Accounts Showcase](docs/images/gst-books-showcase.jpg) | ![Business Overview & Health Score](docs/images/tour-overview.jpg) |

| Tally-Style Invoices, IRN QR & E-Way Bill | FIFO Inventory & Composite Recipes |
|---|---|
| ![Tally-Style Invoices, IRN QR & E-Way Bill](docs/images/tour-gst-irn.jpg) | ![FIFO Inventory & Composite Recipes](docs/images/tour-inventory.jpg) |

---

## Key Features

### 1. Business Overview & High-Speed Analytics
- **SSR-prefetched Overview** (`src/app/dashboard/page.tsx`) with immediate HTML rendering and independent **Business Health Score (0–100)** loading.
- **KPI cards & comparison charts** (Sales trend & Profit margin) with current vs previous period overlays and interactive **Curve / Bar** toggles.
- **Consolidated backend service** (`/api/dashboard/overview`) using deduplicated MongoDB `$facet` and bucketed aggregations—reducing cold dashboard load from ~22 DB queries down to ~8 targeted aggregations, and **0 MongoDB queries** on warm Redis cache hits.
- **Stale-while-revalidate refresh UX**, always-visible date filters, and client-side date-range caching.

### 2. Books of Accounts (5 Connected Registers)
- **Purchase Register (GSTR-2B Ready):** Every B2B bill carries Supplier GSTIN, Bill No, Date, Taxable Value, CGST/SGST/IGST/Cess, RCM flag, and ITC eligibility status.
- **Sales Register (GSTR-1 Ready):** Tracks supply type (`B2B`/`B2C`/`SEZ`/`EXP`), Place of Supply, tax breakup, and IRN status.
- **Cash & Bank Book:** Tracks receipts, payments, and immediate settlements automatically.
- **Day Book:** Chronological audit log of every voucher and reversal entry.
- **GST & HSN Summary:** Output GST vs Eligible ITC, Net GST position, and HSN/SAC tables with **This month / Last month / Quarter / FY to date** presets and CSV exports.

### 3. GSTR-1 Export & GSTR-2B Reconciliation
- **One-click GSTR-1 JSON Export** (`GET /api/books/gstr1`) producing GST Offline Tool-style JSON (`gstin`, `fp`, `b2b` with IRNs, `b2cs`, `hsn.data`, and `doc_issue` counts).
- **Persistent GSTR-2B Reconciliation (`Gstr2bSnapshotModel`):**
  - **Drag-and-drop** `.json`, `.csv`, or `.tsv` uploads **plus Paste from Excel** drawer.
  - Parses official GST Portal **`docdata.b2b` AND `docdata.cdnr`** (Credit/Debit Notes, negating CRN tax impact), plus `rev` (RCM) and `itcavl` (ineligible ITC) flags.
  - **Fuzzy invoice-number matching** (e.g., `PUR/2026-27/0001` ↔ `PUR2026271` flagged as *Probable match*) and **±1 month cross-period matching** for late-filed supplier invoices.
  - **Per-row saved decisions** (`Accept ITC`, `Hold ITC`, `Disputed`), **one-click `Record bill`** pre-filling the Purchase modal from missing GSTR-2B entries, server-side pagination (no 500-row cap), **Load sample**, and **Sandbox GSP Sync**.

### 4. Rule 46 GST Invoices, e-Invoice (IRN), E-Way Bill & Tally-Style Printing
- **Industry-standard multi-item Purchase & Sale Builder** with live stock warnings, GSTIN mod-36 validation, 2-digit state-code resolution, HSN/SAC & NIC UQC codes, discounts, Cess, round-off, and amount in Indian words.
- **Tally-style Print Settings** (saved in Settings and editable live inside invoice previews):
  - **Paper sizes:** `A4 Standard`, `A5 Half-page`, `80mm Thermal`
  - **Templates:** `Classic (Tally Box)`, `Modern Clean`, `Simple Ink-Saver`
  - **Copies:** 1, 2, or 3 sets per print (`Original`, `Duplicate`, `Triplicate`) + 11 section toggles
- **e-Invoice (Sandbox IRP Simulator — NIC Schema v1.1):**
  - Pre-validates invoices with exact NIC error codes (`2148`, `2150`, `2172`, `2176`, `3028`, `3029`, etc.), generates deterministic 64-character SHA-256 IRNs, scannable QR codes (`qrcode`), and enforces the **24-hour cancellation window** (`2270`).
  - **Standalone secure pages** (`/invoice/[voucherNo]` and `/bill/[voucherNo]`) scoped strictly to the authenticated business.
  - **Ledger reversal guard** prevents reversing a sale while its IRN is active (`409` / `IRN_ACTIVE`).
- **E-Way Bill (Sandbox Simulator):** Auto-prompted for invoices **`> ₹50,000`**, implements **Rule 138(10)** distance validity (`200 km/day` Regular, `20 km/day` ODC), vehicle/LR validation, and printable EWB metadata.

### 5. FIFO Inventory, Immutable Ledger & Alerts
- **First-In First-Out (FIFO) Costing Engine:** Each purchase creates a cost layer (`StockLayer`); sales atomically consume the oldest layers first to compute exact COGS and gross profit.
- **Composite Products / Recipes:** Track multi-ingredient bundles with live max-available quantity and zero-stock catalog visibility.
- **Immutable Double-Entry Ledger:** Atomic MongoDB transactions, idempotency keys preventing duplicate postings, and reversal-only corrections.
- **Smart Alerts & Diagnostics:** 0–100 Business Health Score (`Sales trend`, `Stock movement`, `Inventory balance`, `Activity recency`), low-stock warnings, slow-moving/dead stock, receivables, loans (EMI calculator), and business license tracking.
- **Persistent Explained Error Panels:** Never auto-dismisses errors—translates cryptic API and NIC validation codes into plain-English explanations with exact suggested fixes.

### 6. Polished Light & Dark UI
- Cohesive botanical cream/sage/deep-forest design system across the **landing page** (interactive 4-tab **Books & GST** showcase + auto-advancing 7-slide **Feature Tour**), **Dashboard**, **modals**, and **print views**.
- First-time **GST Onboarding Wizard** (skippable, editable anytime in Settings).

---

## System Architecture

```mermaid
flowchart TD
  subgraph Client["Client (Next.js App Router, React 19, Framer Motion)"]
    Home["Public Homepage & Interactive Feature Tour"]
    Dash["Authenticated Dashboard (9 Workspaces)"]
    Docs["Document Modal & Standalone Invoice/Bill Views"]
    Store["Zustand State + Client SWR Map Cache"]
  end

  subgraph Edge["Auth & Tenant Isolation"]
    MW["Clerk Middleware + requireAuthenticatedBusiness()"]
    AuthCache["JWT Claims / 5-min userId Cache / In-flight Dedup"]
  end

  subgraph Server["Server Layer (53 API Routes + Shared Services)"]
    SSR["SSR Prefetch (/dashboard)"]
    OverviewSvc["services/overview.ts ($facet + bucketed StockLayer)"]
    HealthSvc["services/health.ts (MongoDB Aggregations)"]
    GstrSvc["services/gstr2b.ts + utils/gstr1.ts + utils/gstr2b.ts"]
    GstLib["lib/gst/* (AES-256-GCM, Schema v1.1, IRP Sim, E-Way Bill)"]
  end

  subgraph Data["Data & Caching Tier"]
    Redis[("Upstash Redis (Versioned O(1) Invalidation)")]
    Mongo[("MongoDB Atlas (Mongoose 9 — 19 Models)")]
  end

  Home --> Dash
  Dash --> MW
  Docs --> MW
  SSR --> AuthCache
  MW --> AuthCache
  AuthCache --> OverviewSvc
  AuthCache --> HealthSvc
  AuthCache --> GstrSvc
  AuthCache --> GstLib
  OverviewSvc --> Redis
  HealthSvc --> Redis
  OverviewSvc --> Mongo
  HealthSvc --> Mongo
  GstrSvc --> Mongo
  GstLib --> Redis
  GstLib --> Mongo
```

For a deep dive into the dashboard performance optimizations (before/after query counts, versioned Redis invalidation, and auth deduplication), see [docs/overview-performance-optimization.md](docs/overview-performance-optimization.md).

---

## Project Structure

```text
solicio-next/
├── docs/
│   ├── images/                                # Demo screenshots used in README
│   └── overview-performance-optimization.md   # Detailed perf architecture & metrics
├── public/                                    # Static images, icons, and manifest
├── src/
│   ├── app/
│   │   ├── api/                               # 53 Next.js Route Handlers
│   │   │   ├── dashboard/overview/            # Consolidated KPI/trend/cash-flow endpoint
│   │   │   ├── books/                         # Books, GSTR-1 export, GSTR-2B CRUD & sync
│   │   │   ├── einvoice/                      # schema, generate, cancel, status, eway-bill
│   │   │   ├── health/                        # Business health score engines
│   │   │   ├── stock/ & sellStock/            # Atomic multi-item Purchase & Sale APIs
│   │   │   └── ledger/, profit-loss/, ...     # Ledger, reversals, parties, loans, alerts
│   │   ├── dashboard/page.tsx                 # SSR-prefetched authenticated workspace
│   │   ├── invoice/[voucherNo]/page.tsx       # Tenant-isolated standalone Sales Invoice
│   │   ├── bill/[voucherNo]/page.tsx          # Tenant-isolated standalone Purchase Bill
│   │   └── (root), features, inventory, loan  # Marketing & feature pages
│   ├── components/
│   │   ├── home/                              # Homepage, GstBooksShowcase, 7-slide Tour
│   │   └── ui/                                # PersistentErrorPanel & shared UI
│   ├── features/
│   │   ├── books/                             # BooksWorkspace & Gstr2bReconciler
│   │   ├── dashboard/                         # Shell, KPIs, CompanyProfile, Onboarding
│   │   ├── documents/                         # PrintableDocument, PrintSettings, QR, Modal
│   │   ├── health/                            # Business Health Score cards
│   │   ├── Insights/                          # Recharts trend/margin/forecast visuals
│   │   ├── ledger/, parties/, loan_licenses/  # Audit ledger, party directory, loans
│   │   └── stock/                             # TransactionBuilder, Purchase, Sale, FIFO
│   ├── health/engines/                        # Aggregation-based scoring engines
│   ├── lib/
│   │   ├── auth/session.ts                    # Clerk auth + deduplication + tenant guard
│   │   ├── cache/redis.ts                     # Upstash Redis helper + versioned keys
│   │   ├── gst/                               # crypto, eInvoiceSchema, provider, eWayBill
│   │   └── services/                          # overview, inventory, health, gstr2b services
│   ├── models/                                # 19 Mongoose models
│   ├── utils/                                 # gst, gstCodes, books, gstr1, gstr2b, fifo, money, dates, printSettings, errorExplainer
│   └── __tests__/                             # Vitest unit & API guard tests
├── .env.example
├── package.json
└── tsconfig.json
```

---

## Getting Started

### Prerequisites
- **Node.js** 20+
- **MongoDB Atlas** (or local MongoDB supporting replica-set transactions)
- **Clerk** account for authentication
- *(Optional)* **Upstash Redis** free database for caching

### Local Setup

1. **Clone & install dependencies**
   ```bash
   git clone https://github.com/jainbhavya359/Solicio-Next.git
   cd Solicio-Next
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` (or `.env.local`) and fill in your values:
   ```env
   # Required — MongoDB Atlas
   MONGODB_URI=mongodb+srv://<user>:<password>@cluster.mongodb.net/solicio

   # Required — Clerk Authentication
   NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
   CLERK_SECRET_KEY=sk_test_...

   # Optional — Upstash Redis Cache (bypasses cleanly to MongoDB if left blank)
   UPSTASH_REDIS_REST_URL=
   UPSTASH_REDIS_REST_TOKEN=

   # Optional — PostHog Analytics
   NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=
   NEXT_PUBLIC_POSTHOG_HOST=

   # GST e-Invoice Mode ("sandbox" = local simulator, no keys needed)
   EINVOICE_PROVIDER=sandbox
   GST_CREDENTIALS_ENCRYPTION_KEY=
   ```

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000). Sign in and visit `/dashboard` to launch the workspace.

---

## Scripts & Verification

```bash
npm run dev      # Start Next.js dev server (Turbopack)
npm run build    # Production build
npm run start    # Serve production build
npm run lint     # ESLint checks
npm test         # Run Vitest suite (17 test files, 76 tests passing)
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Framework & UI** | Next.js 16.1.1 (App Router), React 19.2.3, TypeScript 5, Tailwind CSS v4, CSS Modules, Framer Motion, Lucide React |
| **Charts & Printing** | Recharts 3.6, `qrcode` 1.5, `@media print` A4/A5/80mm engine |
| **State & UX** | Zustand 5.0, Axios, `react-hot-toast` (persistent error toasts) |
| **Backend & Database** | Next.js Route Handlers (53 routes), MongoDB Atlas, Mongoose 9.1 (19 models, ACID transactions) |
| **Caching & Auth** | Upstash Redis (`@upstash/redis` 1.41, graceful fallback), Clerk 6.36 |
| **Security & Testing** | AES-256-GCM credential encryption, strict per-tenant isolation, Vitest 3.2 |

---

## License

This project is private and proprietary. All rights reserved.
