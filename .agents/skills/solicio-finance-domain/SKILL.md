---
name: solicio-finance-domain
description: Applies finance-domain engineering rules to Solicio's accounting, ledger, billing, inventory valuation, GST, loans, receivables, cash-flow, and profit-and-loss features. Use when creating, modifying, reviewing, debugging, or testing any financial calculation, voucher, posting, reversal, balance, or report.
compatibility: Designed for Solicio's Next.js App Router, TypeScript, MongoDB Atlas, and Mongoose codebase. Inspect the installed versions and existing architecture before applying version-specific APIs.
metadata:
  author: Solicio project
  version: "1.0.0"
---

# Solicio Finance Domain Skill

## Mission

Protect financial correctness, ledger integrity, auditability, and tenant isolation while improving Solicio. Financial correctness takes precedence over convenience or a small performance gain. Preserve the existing product behavior unless the task explicitly requests a change.

This skill is a set of engineering guardrails, not an authority to invent accounting policy. The repository's implemented and documented accounting model, business configuration, and approved requirements are the source of truth. When those sources conflict or are incomplete, stop and report the ambiguity rather than silently choosing an accounting treatment.

## 1. Start with repository reconnaissance

Before changing finance-related code:

1. Read the relevant models, schemas, services, API/Route Handlers, server actions, components, tests, and migrations.
2. Trace the complete path from user action to persisted source document, stock movement, ledger posting, balance update, and report output.
3. Identify the canonical source of truth for each amount and balance. Do not create a second competing source of truth.
4. Confirm how the application represents money, currency, dates, business time zones, debit/credit signs, tax, returns, and accounting periods.
5. Inspect the actual installed versions of Next.js, Mongoose, MongoDB driver, and any decimal library in `package.json` and the lockfile.
6. Check whether the current system stores journal lines, voucher-level ledger records, denormalized balances, or a combination. Apply invariants at the correct aggregate boundary.
7. Record existing behavior and known gaps before refactoring.

Solicio has previously included concepts such as `LedgerEntry`, `EntryCounter`, stock and total-stock models, loans, and voucher types such as Purchase, Sale, PurchaseReturn, and SaleReturn. Treat these as discovery hints only: verify the current repository and exact fields before relying on them. Do not assume a previously discussed model or endpoint still exists.

## 2. Non-negotiable accounting invariants

### Double-entry and ledger integrity

- Every posted journal or voucher that is required to use double-entry accounting must balance: total debits equal total credits for the same currency and posting unit.
- Validate the complete journal/posting set, not an individual ledger row, if the data model stores journal lines separately.
- Validate account references, business ownership, period status, currency consistency, and required dimensions before posting.
- Never bypass the canonical posting service or double-entry checks to make a screen or API appear to work.
- Never silently edit or delete a posted financial entry. Correct it through the application's approved reversal, adjustment, or credit/debit-note workflow.
- Preserve links between original vouchers, returns, reversals, and adjustments so an auditor can follow the chain.
- Do not infer account heads, account classifications, or posting mappings. Read the chart of accounts and current mapping rules.

### Atomicity

When one business event changes multiple records that must agree (for example, a voucher, its ledger posting, stock movement, and party balance), use a MongoDB transaction where supported and required by the existing design.

- Pass the same session to every database operation that belongs to the transaction.
- Ensure every operation is awaited and failures abort the complete unit of work.
- Keep external side effects (email, webhooks, analytics, file uploads, third-party calls) outside a retryable transaction callback. Use an outbox or post-commit mechanism where reliable delivery is required.
- Do not run parallel operations on the same transaction session unless the MongoDB/Mongoose versions explicitly support the exact pattern. Prefer clear sequential operations inside a transaction.
- Handle transient transaction errors and duplicate-key races deliberately; do not convert them into success responses.
- Confirm Atlas deployment topology and transaction support before depending on multi-document transactions.

Reference: https://www.mongodb.com/docs/manual/core/transactions/ and https://mongoosejs.com/docs/transactions.html

### Idempotency and concurrency

- Financial write operations must be safe against duplicate submissions, retries, browser resubmits, and concurrent requests.
- Use a stable idempotency key or equivalent domain identifier, scoped to the business and operation, with a database uniqueness constraint where appropriate.
- Do not rely only on a pre-insert `findOne()` check; concurrent requests can pass that check together.
- Handle duplicate-key errors by returning the already-created result only when it is proven to represent the same idempotent request.
- Generate voucher numbers/counters atomically and within the correct business scope. Inspect the current `EntryCounter` or equivalent implementation before changing it.
- Do not assume voucher numbers must be gapless. If gapless numbering is an actual legal or product requirement, document the concurrency and rollback implications and design for it explicitly.

## 3. Monetary precision, tax, and rounding

- Never use JavaScript binary floating-point arithmetic (`number`) as the authoritative representation for money calculations or persisted monetary totals.
- Follow the repository's established exact-money representation. Prefer MongoDB `Decimal128` or integer minor units when compatible with the existing data model and currency rules; do not introduce a second representation casually.
- Convert to display numbers or formatted strings only at the presentation boundary. Avoid lossy conversions before aggregation, comparison, persistence, or reconciliation.
- Make currency explicit. Do not assume every tenant uses INR or that every currency has two minor-unit decimal places.
- Define and consistently apply rounding at the correct level (line, tax component, invoice, or posting) according to the existing approved business/tax policy.
- Do not hardcode GST rates, tax exemptions, place-of-supply decisions, or statutory rules. Read configured rates and approved rules; if missing, surface the gap for confirmation.
- Test fractional quantities, discounts, inclusive/exclusive tax, multiple tax components, returns, and repeated rounding boundaries.
- Keep calculation functions deterministic and free of database side effects where possible.

## 4. Voucher, inventory, and party workflows

For each supported voucher type, map the full lifecycle before implementation:

1. Validate input, business ownership, product/party references, quantity, rate, discount, tax, and permitted status transitions.
2. Calculate totals using the exact-money strategy and documented rounding policy.
3. Persist the source voucher and all required financial/stock effects atomically.
4. Prevent duplicate posting and preserve the voucher-to-ledger linkage.
5. Reconcile stock quantity/value and party balances using the existing authoritative movement model.
6. Return a stable response that can safely be retried by the caller.

For Purchase, Sale, PurchaseReturn, and SaleReturn, inspect the existing posting and inventory rules individually. Do not assume that a return is simply a negative sale or purchase. Confirm how returns link to original vouchers, how tax is reversed, how inventory is restored or removed, and how partial returns are represented.

For composite products/recipes, inspect the actual recipe and stock-consumption implementation. Ensure component quantity changes are atomic and that rounding/quantity precision is consistent. Do not independently adjust both finished-product stock and component stock unless the current domain model explicitly requires both.

For loans, inspect principal, interest, fees, EMI schedule, payment allocation, outstanding principal, and overdue logic separately. Do not treat an EMI payment as entirely principal or entirely expense without an explicit accounting rule.

## 5. Reports and derived balances

- Identify whether reports use a cash or accrual basis; do not mix them silently.
- Define the period, account mapping, sign convention, opening balance, and treatment of returns/adjustments for every report.
- Profit and Loss must derive from the approved accounts and posting mappings, not from an unrelated sales-total shortcut.
- Cash-flow reporting must distinguish actual cash/bank movement from credit sales, receivables, payables, and non-cash adjustments according to the application's stated method.
- Do not treat a loan disbursement as revenue or principal repayment as an operating expense without a documented rule.
- Keep report queries consistent with the ledger's canonical source of truth. If a materialized/denormalized summary is used, document its update path, reconciliation method, and freshness watermark.
- Date filters must use explicit business-time-zone boundaries and unambiguous half-open intervals (`start <= timestamp < endExclusive`) where appropriate. Avoid parsing locale-formatted date strings on the server.
- Verify opening + period movement = closing balance for every applicable balance report.

## 6. Authorization, tenant isolation, and auditability

- Derive the authenticated user and authorized business/tenant from trusted server-side authentication and membership data (for example, the existing Clerk integration). Never trust a client-supplied `businessId` as authorization.
- Scope every finance read, update, delete, reversal, and aggregation to the authorized business. Include tenant scope in joins/lookups and uniqueness rules where relevant.
- Check resource ownership for referenced parties, products, vouchers, accounts, and loans; a valid ObjectId is not proof of authorization.
- Validate and normalize input on the server. Do not trust browser-computed totals, balances, tax, or permissions.
- Record who performed important financial actions and when, using the existing audit model/pattern. Avoid logging credentials, tokens, or unnecessary sensitive data.
- Treat client UI restrictions as usability only; enforce every security and posting rule on the server.

## 7. API and service design

- Keep calculation, validation, posting, persistence, and presentation responsibilities separate enough to test independently.
- Reuse the canonical finance service rather than duplicating posting logic in multiple Route Handlers or components.
- Use explicit domain errors and appropriate HTTP status codes. Never return success when part of a financial operation failed.
- Avoid broad catch blocks that hide errors. Log actionable context without exposing sensitive financial or personal data.
- Make mutation endpoints robust to retry and concurrent execution.
- Validate pagination, date ranges, sort fields, and filter values; do not allow unbounded report queries.

## 8. Required tests and reconciliation checks

Add or update tests for the affected workflow. Prefer unit tests for pure calculations and integration tests against a MongoDB environment that supports the transaction behavior being tested.

At minimum, select applicable cases from this checklist:

- Debits equal credits for every posted journal/voucher set.
- A failed multi-document posting leaves no partial voucher, ledger, stock, or balance changes.
- Repeating the same idempotent request does not create another posting.
- Two concurrent submissions cannot double-post or allocate the same unique voucher identifier.
- Reversal/adjustment preserves the original and produces the expected net effect.
- Purchase, Sale, PurchaseReturn, and SaleReturn have correct ledger, tax, party, and stock effects.
- Partial payments and partial returns reconcile correctly.
- Money calculations remain exact across fractional quantities, discounts, and rounding boundaries.
- Opening balance + movement = closing balance.
- P&L and cash flow reconcile to their underlying accounts/movements.
- A user from Business A cannot read or mutate Business B's financial records, including through nested lookups and aggregation pipelines.
- Date-range boundaries behave correctly across midnight, month-end, year-end, and daylight/time-zone transitions where relevant.

Do not mark a financial fix complete merely because TypeScript compiles or an API returns HTTP 200. Provide test evidence and state any untested assumptions.

## 9. Change-management rules

- Do not run destructive database commands, rewrite historical ledger records, or perform production migrations without an explicit, reviewed migration plan and backup/rollback strategy.
- Prefer additive, backward-compatible changes. If a schema change is required, provide migration steps, compatibility handling, and rollback considerations.
- Do not seed fake financial transactions into production or alter real business records during testing.
- Do not refactor unrelated UI or business flows as part of a narrowly scoped finance fix.
- If requirements are unclear, stop at the ambiguity, explain the competing interpretations, and identify the exact decision needed.

## Definition of done

A finance change is complete only when:

- The current domain rules and source of truth are documented.
- Authorization and business scoping are enforced server-side.
- Exact monetary arithmetic and posting invariants are preserved.
- Multi-record changes are atomic where required and retry-safe.
- Relevant tests pass, including negative and concurrency cases where applicable.
- Reports and stock/party effects reconcile to the authoritative records.
- No unrelated behavior or historical data was silently changed.
