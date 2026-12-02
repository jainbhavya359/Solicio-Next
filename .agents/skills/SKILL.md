---
name: solicio-tally-accounting-standard
description: Use when designing, implementing, auditing, or modifying Solicio's accounting workflows, vouchers, ledgers, invoicing, inventory, GST, banking, financial reports, business controls, or MSME user experience. Apply TallyPrime-inspired accounting workflows and controls as a functional benchmark, while preserving Solicio's architecture, data model, and original product experience. Trigger for accounting-feature planning, financial calculations, ledger or stock posting, accounting bugs, and accounting-system reviews.
---

# Solicio Tally-Standard Accounting Skill

## 1. Mission

Build Solicio as a reliable, understandable accounting and business-management environment for Indian MSMEs. Use the important workflows and accounting discipline demonstrated by TallyPrime as a **functional benchmark**, not as a request to copy its interface, branding, source code, or proprietary implementation.

The product promise is:

> A business owner should be able to run everyday business operations without needing to understand accounting terminology. Solicio should guide the user, automate safe routine work, explain financial consequences, and preserve accountant-grade records underneath.

The system must be easy for a shop owner, trader, distributor, service provider, or small manufacturer, while remaining reviewable by an accountant.

## 2. How to apply this skill

Before implementing an accounting feature or fixing a financial bug:

1. Inspect the current repository, existing Mongoose models, API routes, services, ledger logic, inventory logic, authentication, and UI. Treat the repository as the source of truth; do not assume a model or endpoint exists because it appears in this skill.
2. Map each relevant capability as **implemented**, **partially implemented**, **missing**, or **unsafe/incorrect**. Point to the real files and code paths.
3. Trace the full transaction lifecycle: UI input → validation → business service → database writes → ledger postings → stock movements → reports/dashboard.
4. Identify the accounting rule and invariants before changing code. Do not patch only the displayed total if the underlying ledger or stock records are wrong.
5. Propose a small, ordered implementation plan. Implement one coherent slice at a time; do not attempt to build the entire feature catalogue in one pass.
6. Preserve existing user workflows and data. Use migrations and backfills when schemas or accounting semantics must change.
7. Add or update tests for calculations, postings, permissions, reversals, and reports. Run type checks, lint, tests, and production build where available.
8. Verify the actual UI and API behavior, including empty data, invalid data, date boundaries, partial payments, and multiple businesses.

When the user asks for an audit, deliver findings and priorities before making broad architectural changes. When the user explicitly asks for implementation, proceed in small safe phases and report what changed and what remains.

## 3. Non-negotiable accounting principles

### 3.1 One source of financial truth

- Posted accounting vouchers and their balanced ledger entries are the financial source of truth.
- Dashboard cards, P&L, balance sheet, trial balance, cash flow, receivables, and payables must derive from the same canonical transaction/posting rules.
- Do not maintain separate, independently editable totals for the same financial fact.
- Do not calculate official financial reports from UI state, cached cards, or raw invoice totals when posted ledger entries are the authoritative source.
- Inventory quantity and valuation must have a clearly defined source of truth and reconciliation path to accounting values.

### 3.2 Double-entry and posting integrity

- Every posted financial voucher must produce balanced debit and credit entries in the company's base currency: total debits = total credits.
- Reject or quarantine an unbalanced posting. Never silently force-balance a voucher with a suspense amount unless an explicitly designed, auditable workflow requires it.
- A posting must be atomic. A sale must not update the invoice while failing to create its ledger or stock movements.
- Use MongoDB transactions for multi-document posting when the deployment topology supports them. If transactions are unavailable, do not pretend separate writes are atomic; design an explicit recoverable posting workflow with idempotency, durable state, and reconciliation.
- Use a single, reusable posting service for each voucher type. Do not duplicate accounting-entry logic across API routes or React components.
- Validate account nature, tax treatment, party, business ownership, currency, dates, and totals before posting.

### 3.3 Money, tax, and rounding

- Never use JavaScript binary floating-point arithmetic (`number`) as the authoritative representation for money.
- Choose one consistent monetary representation: integer minor units (for INR, paise) or a decimal-safe representation such as MongoDB Decimal128 with a compatible decimal arithmetic library. Document where conversion and rounding happen.
- Keep quantity, unit rate, discount, taxable value, tax components, and final amount at adequate precision. Apply rounding only at defined accounting/tax boundaries.
- Store currency code and base-currency amounts. If multi-currency is supported, preserve the original amount, exchange rate, rate date/source, base-currency amount, and realised/unrealised differences as appropriate.
- GST rates, cess, exemptions, thresholds, return rules, and effective dates must be data/configuration-driven and verified against current official guidance. Never hard-code a legal assumption into scattered business logic.
- Show the user a transparent calculation breakdown rather than an unexplained final amount.

### 3.4 Posted records are not casually editable

- Use a lifecycle such as `draft → pending_approval (where enabled) → posted → reversed/cancelled`.
- Drafts may be edited according to permissions. Once posted, financial impact must not be silently overwritten or physically deleted.
- Correct a posted transaction using a controlled reversal, cancellation, or adjustment workflow that preserves the original record and its audit history.
- Prevent duplicate posting with idempotency keys and unique business-scoped constraints.
- Assign voucher numbers according to a documented, concurrency-safe numbering policy. Never generate numbers with an unsafe read-then-increment race.
- Keep source references between orders, delivery/receipt documents, invoices, payments, returns, reversals, and ledger entries.

### 3.5 Tenant and period isolation

- Every query and write must be scoped to the authenticated business/company. Never trust a client-supplied `businessId` without checking membership and permission.
- Enforce business-level access in the service layer, not only in the UI.
- Validate that a voucher date belongs to an open financial period. Support period locks and controlled backdated-entry permissions.
- Use explicit timezone and date-only semantics for financial dates. Do not let UTC conversion shift a voucher into the previous or next business date.

## 4. Feature catalogue: TallyPrime-inspired capabilities for Solicio

This is a prioritised capability map, not an instruction to implement every feature immediately. Prefer a dependable accounting foundation over a long list of unfinished screens.

### P0 — Essential accounting foundation

#### 4.1 Business setup and accounting masters

Implement a guided company setup flow that collects only what is necessary and explains why it is needed:

- Business name, address, country/state, base currency, financial-year start, books beginning date, and business type.
- GST registration status and details where applicable; composition/regular/export or other applicable profile must be explicit and configurable.
- Opening cash, bank, customer balances, supplier balances, stock quantities/values, loans, capital, and other opening balances through a reviewable opening-balance workflow.
- A standard Chart of Accounts with sensible account groups for assets, liabilities, capital/equity, income, and expenses.
- Ledgers/accounts for cash, bank, customers, suppliers, sales, purchases, taxes, expenses, income, loans, fixed assets, and inventory.
- Party masters with contact information, billing/shipping addresses, GSTIN where relevant, state/place-of-supply data, credit terms, opening balance, and payment preferences.
- Stock item and service masters, units of measure, categories/groups, HSN/SAC where applicable, tax defaults, and optional reorder settings.
- Templates by business type, but always allow review and customisation. Never silently create incorrect tax or accounting defaults.

Use plain language in the setup wizard. Explain terms such as “opening balance” as “the amount already owed to you or by you when you start using Solicio.”

#### 4.2 Voucher and transaction engine

Build a consistent transaction/voucher workflow with validation, numbering, status, attachments, audit metadata, and drill-down. Essential voucher types:

- Sales invoice: cash and credit sales, goods and services, discounts, tax, due date, payment terms, notes, and printable/shareable invoice.
- Purchase bill/invoice: supplier bill number/date, items or expenses, tax/eligible input credit metadata, due date, and attachments.
- Receipt: money received from a customer or another source, allocated to one or more invoices or held as an advance/on-account amount.
- Payment: supplier, expense, loan, salary, or other outgoing payment, allocated to bills where applicable.
- Contra: cash-to-bank, bank-to-cash, and bank-to-bank transfers; transfers must not be counted as income or expense.
- Journal: authorised non-cash adjustment entries with clear explanations and restricted permissions.
- Credit note and debit note: sales returns/allowances and purchase returns/adjustments, with links to the original invoice wherever possible.
- Sales order and purchase order: commitments and pending quantities/values; an order alone must not create revenue or payable unless a separately defined accounting event says so.
- Delivery note and receipt note: goods movement/receipt before invoicing where the business workflow needs it.
- Stock journal/transfer: stock adjustment, transfer, consumption, and production movements with reason and audit trail.

Support easy-entry and accountant/review modes where useful. Do not make users choose debit and credit accounts for routine sales, purchases, receipts, or payments when the system can derive the correct posting from a verified setup. Keep a visible “How this affects your books” explanation for advanced users.

#### 4.3 Invoicing and collections

- Customisable sales and purchase documents with business identity, invoice number, invoice date, party, line items, unit, quantity, rate, discount, taxes, totals, payment terms, due date, notes, and statutory fields where applicable.
- Support cash, credit, partial payment, advance, and payment-on-account workflows.
- Link receipts to invoices; support one receipt settling multiple invoices and multiple receipts settling one invoice.
- Track invoice lifecycle: draft, issued/posted, partially paid, paid, overdue, cancelled/reversed, and disputed/held if the product supports it.
- Provide PDF/print and safe sharing/export. Store a stable document snapshot so later changes to a party or item master do not rewrite a previously issued invoice.
- Prevent duplicate invoice numbers within the correct business/registration/series scope.

#### 4.4 Bill-wise receivables and payables

- Track every credit invoice as an outstanding bill with due date, original amount, settled amount, remaining balance, and status.
- Support partial settlement, advance adjustment, credit-note adjustment, write-off with reason/permission, and one-to-many/many-to-one allocations.
- Provide ageing buckets configurable by business (for example, not due, 1–30, 31–60, 61–90, and over 90 days).
- Show “Customers who need to pay you” and “Bills you need to pay” before using accounting jargon.
- Support party statements, overdue reminders, follow-up notes, and collection/payment priority.
- Do not infer payment from a bank statement match until the match is accepted or the configured posting workflow completes.

#### 4.5 Core accounting reports

Provide accurate, date-filtered, drillable reports:

- Profit & Loss: income, direct costs, gross profit, operating expenses, and net profit, with clear period comparison.
- Balance Sheet: assets, liabilities, and owner's capital/equity as of a date.
- Trial Balance: debit/credit balances by ledger and a control that total debits equal total credits.
- General Ledger/Party Ledger: opening balance, voucher lines, running balance, and closing balance.
- Day Book/Voucher Register: searchable chronological transaction register with status and drill-through.
- Cash Book and Bank Book.
- Receivables and Payables with invoice-level drill-down and ageing.
- Stock Summary and Stock Movement reports when inventory is enabled.
- Cash Flow: distinguish cash actually received/paid from credit sales, credit purchases, and non-cash adjustments.

Every report must show its date basis, business, currency, and relevant filters. Report totals must reconcile to their underlying transactions. Never label revenue as cash received or accounting profit as money in the bank.

#### 4.6 Audit trail, permissions, and period controls

- Capture who created, edited, approved, posted, reversed, cancelled, imported, or reconciled a record, with timestamps and before/after values for important changes.
- Use role-based permissions (for example owner/admin, accountant, operator/data-entry, read-only) with separate create, view, edit, approve, post, reverse, export, and settings rights.
- Restrict sensitive actions such as journal entries, backdated postings, rate changes, stock adjustments, and closed-period changes.
- Add optional maker-checker approval for businesses that need it.
- Provide period locking and controlled reopening with reason and audit record.
- Never rely on hidden buttons alone for security; enforce permissions in APIs/services.

### P1 — Essential business operations and Indian compliance

#### 4.7 Inventory and stock accounting

When inventory is enabled:

- Maintain stock items, stock groups/categories, units of measure, optional alternate/compound units, opening stock, and stock movements.
- Support one or more locations/godowns and inter-location transfer with a traceable stock journal.
- Track quantity on hand, reserved/committed quantity, available quantity, and in-transit quantity where the workflow supports it.
- Configure reorder level and minimum reorder quantity; show low-stock and replenishment suggestions.
- Support batch/lot, serial number, manufacturing/expiry date, and expiry alerts for businesses that need them.
- Select and document an appropriate stock valuation method (for example FIFO or weighted average) based on the actual product/accounting requirements. Do not mix methods unpredictably.
- Maintain a stock movement ledger with opening, inward, outward, adjustment, transfer, and closing quantities/values.
- Support stock counts and adjustments with reason, approval where configured, and audit trail.
- Ensure a sale, purchase, return, transfer, or manufacturing event cannot double-decrement or double-increment stock after retries.
- Reconcile stock valuation with the inventory/general-ledger control account when perpetual integration is enabled.

For composite products/manufacturing, add Bills of Materials (BOM), raw-material consumption, finished goods, by-products, scrap, production cost, and manufacturing journals as a later module. Do not implement manufacturing before basic stock, purchase, sales, and valuation rules are correct.

#### 4.8 GST and statutory workflows for India

Treat compliance as a configurable, versioned module. The exact applicability and rules depend on business registration, transaction type, location, turnover, goods/services, and current law.

- Capture GST registration details and registration-specific invoice series where needed.
- Support CGST/SGST/IGST and other applicable tax components using verified place-of-supply and registration rules.
- Store HSN/SAC, GST rate, taxable value, exemption/reverse-charge/export metadata, and effective-date tax configuration as applicable.
- Generate tax-aware invoice data and GST sales/purchase registers.
- Prepare GSTR-1 and GSTR-3B summaries/exports where applicable; identify missing or invalid fields before export or filing.
- Support reconciliation between books and portal/supplier data (including GSTR-2A/2B workflows where applicable), with matched, mismatched, missing, and uncertain states.
- Provide a review queue for exceptions; do not silently alter a posted voucher to force a match.
- Plan for e-invoice (IRN/QR) and e-way bill integrations, including cancellation/status tracking, only after verifying current official API specifications, eligibility, thresholds, and credentials.
- Keep portal submission, accepted/rejected status, and original payload/response references auditable.
- Never claim that a business is compliant or that a return is ready to file solely because an export was generated. Show exceptions and require authorised review.

#### 4.9 Bank and cash management

- Support bank account masters and cash accounts.
- Import bank statements through supported formats such as CSV/Excel/MT940 where appropriate; design a parser/adapter layer rather than embedding one bank's format in business logic.
- Stage imported rows before they affect books. Detect duplicate statement imports and duplicate transaction rows.
- Suggest exact, potential, and partial matches using amount, date, reference, narration, and account. Show why a candidate matched and let the user accept, reject, or manually link it.
- Keep unmatched bank entries and book entries visible; support creating a receipt/payment/charge voucher from an unmatched bank entry only after review.
- Preserve statement source, import batch, reconciliation state, linked voucher, and reconciliation history.
- Support manual reconciliation and an auditable un-reconcile/re-match workflow.
- Provide cash position, bank balances, pending deposits/cheques where implemented, and payment/receipt registers.

#### 4.10 GST-ready and operational purchase/sales flows

- Sales: quotation/estimate (optional), sales order, delivery, invoice, receipt, return/credit note, and customer outstanding.
- Purchase: purchase order, goods receipt, supplier invoice, payment, purchase return/debit note, and supplier outstanding.
- Track pending order quantities and goods received/billed differences.
- Link every document in the chain. Do not count the same stock or financial effect twice when a delivery note is later invoiced.

### P2 — Business control and decision support

#### 4.11 Cost centres, projects, and budgets

- Allow optional cost-centre/project/department allocation on eligible income and expense transactions.
- Support budgets by ledger/group/cost centre and compare actual vs budget with variance explanations.
- Make allocation optional for simple businesses and guided for businesses that need it.

#### 4.12 Cash-flow planning and business health

- Show historical cash inflow/outflow separately from projected receipts/payments.
- Build projections from outstanding receivables, payables, recurring commitments, loan schedules, and user-approved assumptions; label estimates as forecasts.
- Show clear signals such as overdue customer balances, upcoming supplier payments, low stock, unusually high expenses, and declining sales.
- Explain the evidence behind every alert; avoid opaque scores that cannot be reconciled to real business data.
- Keep Solicio's Business Health Score explainable, versioned, and based on documented metrics. Never use it as a lender's credit score or claim external creditworthiness without validated data and permission.

#### 4.13 Financial analysis

- Add gross margin, net margin, current ratio, quick ratio, debt/equity, inventory turnover, receivable days, payable days, and other useful ratios only when source data is adequate.
- Document numerator, denominator, period, exclusions, and formula for every ratio.
- Display “not enough data” instead of manufacturing a value from missing or inconsistent records.

### P3 — Advanced or optional capabilities

Offer these based on business need; do not force all MSMEs to configure them:

- Payroll, attendance, salary structures, payslips, and applicable Indian statutory deductions/contributions (PF, ESI, professional tax, income tax, etc.) after current legal verification.
- Manufacturing, BOM, production planning, job work, by-products, co-products, scrap, and production costing.
- Batch/expiry/serial tracking and multiple warehouses for relevant sectors.
- Multi-currency, forex differences, multiple branches, multiple GST registrations, and inter-branch accounting.
- Payment links/UPI/connected banking, digital payment reconciliation, and communication integrations.
- Document capture/OCR for bills and invoices. OCR/AI must create a **draft suggestion** with source image, extracted fields, and confidence/review state; never auto-post uncertain financial entries.
- Import/export and migration tools (CSV/Excel and supported accounting-data formats) with preview, mapping, duplicate detection, validation, and rollback/reconciliation plan.

## 5. Required posting behaviour by common transaction

Use this as conceptual accounting guidance. Verify the company's accounting configuration, tax treatment, inventory policy, and applicable rules before coding each flow.

### 5.1 Credit sales invoice

Typical flow:

- Debit customer receivable for the amount due.
- Credit sales/income for the taxable sale value, with the correct revenue classification.
- Credit output tax ledgers for applicable tax components.
- If perpetual inventory accounting is enabled, also debit cost of goods sold and credit inventory using the configured stock valuation cost.

A cash sale may debit cash/bank instead of receivables. A service sale may not create a stock movement. Discounts and returns must follow a consistent accounting/tax policy.

### 5.2 Credit purchase invoice

Typical flow:

- Debit inventory for stock purchases or the relevant expense/asset for non-stock purchases.
- Debit eligible input tax credit accounts when permitted and correctly classified; otherwise handle tax according to the configured treatment.
- Credit supplier payable for the gross amount due.
- Do not assume every GST amount is eligible input tax credit.

### 5.3 Customer receipt and supplier payment

- Receipt: debit cash/bank and credit the selected receivable or advance/on-account liability according to allocation.
- Payment: debit the selected payable/expense/asset/loan account as appropriate and credit cash/bank.
- Allocate settlements to bill references; preserve unallocated advances separately.
- A transfer between own bank/cash accounts is a contra movement, not revenue or expense.

### 5.4 Returns and corrections

- Link returns to the original invoice where possible.
- Reverse the corresponding revenue/expense, tax, receivable/payable, and stock effects according to the configured return process.
- Never delete or rewrite the original transaction to hide the correction.
- Require a reason and preserve the user/time/source for reversal or cancellation.

## 6. MSME-first experience rules

The accounting engine may be sophisticated; the daily workflow must be simple.

- Use task language: “Create sale”, “Record money received”, “Add supplier bill”, “Pay a bill”, “Check who owes you”, and “See how much you earned”.
- Show accounting terminology as secondary labels/tooltips: for example, “Money customers owe you (Receivables)”.
- Provide guided defaults based on the business profile, but show and allow correction of important assumptions.
- Ask only the fields necessary for the selected workflow. Reveal advanced fields progressively.
- Offer smart party/item search, recent items, sensible defaults, inline master creation, keyboard-friendly entry, and clear validation.
- Explain unusual actions in plain language: “This changes a posted financial record. Solicio will create a reversal so the original remains available for your records.”
- Before posting, summarise the commercial effect: customer, items/services, amount, tax, due date, stock effect, and payment status.
- Use specific, actionable errors. Avoid exposing raw MongoDB, stack traces, or accounting jargon to ordinary users.
- Give every important report a short explanation, drill-down path, date range, and export/share action.
- Never confuse sales with collections, profit with cash balance, stock quantity with stock value, or loan principal repayment with an operating expense.
- Provide accountant-friendly detail without forcing it on a first-time business owner.

## 7. Data architecture and engineering rules

- Inspect the existing schema first. Extend existing models and services where sound; do not create a second ledger, a second inventory truth, or duplicate voucher model to work around a bug.
- Keep a clear separation between masters, source documents/vouchers, posted ledger entries, stock movements, settlement allocations, tax details, bank-statement rows, and audit events.
- Use business-scoped indexes matching real filter/sort patterns, commonly including business/company ID, date, status, voucher type, party, item, or reference. Confirm with query plans and actual usage; do not add speculative indexes blindly.
- Use pagination for large registers and bounded date ranges for reports. Avoid loading full ledgers or item histories into the browser.
- Use projections and lean reads where suitable; use MongoDB aggregation for grouped reporting when it is correct and measurably beneficial.
- Avoid N+1 queries and sequential request waterfalls. Reuse a consistent service/data layer for dashboard and report data.
- Treat cache as a performance layer, never as the accounting source of truth. Include tenant identity and relevant period/filter/version in cache keys; define invalidation after posting, reversal, stock changes, or reconciliation.
- Do not expose secret credentials, bank data, GST portal tokens, or personal information in logs.
- Apply schema validation, API validation, authorization, rate limits where appropriate, and safe error handling.

## 8. Testing and acceptance checklist

A feature is not complete until its accounting result and user workflow are verified.

### Core accounting tests

- Every posted voucher balances in base currency.
- Duplicate API retries do not duplicate voucher, ledger, tax, or stock effects.
- Partial payments and multiple invoice allocations produce correct remaining balances.
- Advance receipts/payments remain distinguishable from settled bills.
- Contra transfers do not affect income or expenses.
- Credit/debit notes and reversals preserve history and restore the expected balances.
- Backdated and closed-period restrictions are enforced server-side.
- A user cannot read or modify another business's records by changing request parameters.

### Inventory tests

- Purchase increases and sale decreases stock exactly once.
- Returns reverse the correct quantities and values.
- Transfers reduce the source location and increase the destination location without changing total company stock.
- Stock adjustments require a reason and preserve history.
- Batch/expiry/reorder/valuation calculations are tested if enabled.
- Stock valuation reconciles to the inventory control account when integrated.

### Tax and banking tests

- Intra-state/inter-state and relevant tax scenarios use the correct configured tax components.
- Rounding, exemptions, discounts, and returns are covered by tests.
- Bank statement imports are idempotent and preserve raw source rows.
- Exact/potential/partial matches can be reviewed and safely unlinked.
- Reconciliation does not create a duplicate receipt/payment.
- GST exports/reconciliation identify errors and never silently change posted books.

### Reports and usability tests

- Trial Balance debits equal credits.
- P&L and Balance Sheet reconcile to posted ledger entries for the selected period/date.
- Receivables/payables equal their open bill allocations.
- Cash flow does not treat unpaid credit invoices as cash received.
- Empty, large, and mixed-status datasets render sensible states.
- Users can understand the next action from errors, warnings, and report explanations.

## 9. Implementation sequence

When asked to build Tally-like capabilities, recommend and follow this order unless the existing codebase audit shows a different dependency:

1. **Accounting integrity audit:** existing ledger, voucher posting, reversal, idempotency, money precision, tenant scope, and date handling.
2. **Masters and opening balances:** Chart of Accounts, parties, stock/service items, business configuration.
3. **Core vouchers:** sales, purchase, receipt, payment, contra, journal, credit/debit notes.
4. **Bill-wise tracking:** partial settlement, advances, ageing, reminders, party statements.
5. **Core reports:** ledger, day book, trial balance, P&L, balance sheet, cash/bank book.
6. **Inventory integration:** stock movements, valuation, returns, reorder, locations.
7. **Bank reconciliation:** statement import, match suggestions, reviewed voucher creation.
8. **GST workflows:** tax configuration, registers, reconciliation, exports, then verified portal integrations.
9. **Controls and intelligence:** audit trail, permissions, period close, budgets, cost centres, cash projections, explainable alerts.
10. **Advanced modules:** manufacturing, payroll, multiple branches/currencies, connected payments, OCR, and migration utilities.

Do not jump to GST portal automation, payroll, AI invoice posting, or advanced manufacturing while core postings and reconciliations are unreliable.

## 10. Do not do these things

- Do not copy TallyPrime's protected branding, screen layouts, text, or proprietary code. Reproduce accounting capabilities using Solicio's own UX and implementation.
- Do not implement every feature just because it appears in the catalogue. Confirm the target MSME segment and operational need.
- Do not make financial calculations in React components or duplicate calculation rules in multiple APIs.
- Do not silently edit posted transactions, hard-delete accounting history, or bypass ledger postings to make a dashboard number look correct.
- Do not use floating-point money calculations.
- Do not auto-post OCR/AI guesses, bank-import suggestions, or uncertain GST matches.
- Do not assume GST eligibility, rates, thresholds, due dates, payroll rules, or statutory interpretations. Verify current official sources and record the effective date/configuration.
- Do not expose accounting complexity to a first-time user without guidance, but do not hide material financial consequences.
- Do not claim a task is complete without tests and runtime verification.

## 11. Reference material

Use these official TallyHelp pages as a feature/workflow reference. They are not a substitute for current Indian law, professional accounting advice, or Solicio-specific schema inspection.

- [Accounting in TallyPrime](https://help.tallysolutions.com/tally-prime/accounting/accounting-in-tally-prime/) — chart of accounts, ledgers, voucher types, budgets, cost centres, interest, and reports.
- [TallyPrime Features & Capabilities](https://help.tallysolutions.com/tallyprime-get-started/) — broad product capabilities, billing, outstandings, compliance, and data security.
- [Inventory Management in TallyPrime](https://help.tallysolutions.com/tally-prime/inventory/inventory-tally/) — stock items, units, groups, locations, and stock tracking.
- [Inventory for Manufacturing](https://help.tallysolutions.com/manufacturing/) — BOM, manufacturing journals, material consumption, and by-products.
- [Managing Receivables and Payables](https://help.tallysolutions.com/managing-receivables-and-payables-in-tallyprime/) — bill tracking, settlement, ageing, and reminders.
- [Import Bank Statements](https://help.tallysolutions.com/bank-statement/) — statement import and voucher/reconciliation workflows.
- [Auto-reconcile Bank Transactions](https://help.tallysolutions.com/auto-bank-reconciliation/) — exact and potential matching.
- [GSTR-1 Reconciliation](https://help.tallysolutions.com/tally-prime/gst-reports/india-gst-status-reconciliation-gstr-1-tally/) — books-to-portal reconciliation and exceptions.
- [GSTR-1 Report](https://help.tallysolutions.com/gstr-1-report/) — review, upload, and exception handling.
- [Security and User Management](https://help.tallysolutions.com/security-user-management-in-talllyprime/) — roles, permissions, and backdated voucher controls.
- [Payroll in TallyPrime](https://help.tallysolutions.com/payroll-features-of-tally-erp-tally/) — payroll and statutory payroll capabilities.
- [Cash Flow and Projection](https://help.tallysolutions.com/tally-prime/accounting-financial-reports/cash-flow-and-projection-report-tally/) — historical cash flow and projections.
- [Backup and Restore](https://help.tallysolutions.com/backup-and-restore-in-tallyprime/) — backup, restore, and data protection practices.

When a workflow or legal requirement may have changed, check the latest official Tally documentation and the relevant Indian government/portal source before implementing it. Record assumptions and the date they were verified.
