import { createHash } from "crypto";
import { strToU8, zipSync } from "fflate";
import {
  buildBooksSummary,
  escapeCsvCell,
  type BookDocumentInput,
} from "./books";
import { buildGstr1Json } from "./gstr1";
import { computeProfitLossSummary, type ProfitLossLedgerTotals, type ProfitLossSummary } from "./profitLoss";
import { addMoney, roundMoney } from "./money";
import { formatLocalDateYMD } from "./dates";

export interface AuditCompanyInfo {
  name?: string;
  legalName?: string;
  gstRegistered?: boolean;
  gstin?: string;
  state?: string;
  stateCode?: string;
  city?: string;
  pincode?: string;
  address?: string;
  phone?: string;
  contactEmail?: string;
}

export interface AuditLedgerRow {
  _id?: unknown;
  date: Date | string;
  voucherType: string;
  voucherNo: string;
  partyName?: string;
  partyType?: string;
  itemName?: string;
  unit?: string;
  debitQty?: number;
  creditQty?: number;
  rate?: number;
  amount?: number;
  costAmount?: number;
  isReversal?: boolean;
  reversedEntryId?: unknown;
  narration?: string;
  idempotencyKey?: string | null;
}

export interface AuditPaymentRow {
  _id?: unknown;
  date: Date | string;
  voucherNo: string;
  partyName: string;
  type: "RECEIVE" | "PAY";
  amount: number;
  notes?: string;
  sourceTransaction?: string;
}

export interface AuditStockLayerRow {
  productName: string;
  unit: string;
  qtyIn: number;
  qtyRemaining: number;
  rate: number;
  date: Date | string;
  hsnCode?: string;
}

export interface AuditPartyRow {
  name: string;
  legalName?: string;
  type?: string;
  gstin?: string;
  stateCode?: string;
  totalSales?: number;
  totalPurchases?: number;
  totalReceived?: number;
  totalPaid?: number;
  outstandingBalance?: number;
}

export interface AuditLoanRow {
  loanType: string;
  lender: string;
  principalAmount: number;
  interestRate: number;
  tenure: number;
  tenureUnit?: string;
  emiAmount: number;
  totalPayable: number;
  totalInterest: number;
  loanStartDate?: Date | string;
  nextDueDate?: Date | string;
  status?: string;
}

export interface AuditLicenseRow {
  licenseName: string;
  licenseCategory?: string;
  issuingAuthority: string;
  licenseNumber?: string;
  issueDate?: Date | string;
  expiryDate?: Date | string;
  renewalFrequency?: string;
  status?: string;
}

export interface AuditGstr2bSnapshotRow {
  period: string;
  sourceLabel?: string;
  mode?: string;
  importedAt?: Date | string;
  portalInvoices: Array<{
    supplierGstin: string;
    invoiceNo: string;
    invoiceDate?: string;
    docType?: string;
    pos?: string;
    reverseCharge?: string;
    itcAvailable?: string;
    taxableValue?: number;
    cgst?: number;
    sgst?: number;
    igst?: number;
    cess?: number;
    totalTax?: number;
    invoiceTotal?: number;
  }>;
  decisions: Array<{
    key: string;
    status: string;
    note?: string;
  }>;
}

export interface AuditDocumentRow extends BookDocumentInput {
  supplierInvoiceNo?: string;
  eWayBill?: {
    ewbNo?: string;
    status?: string;
  };
}

export interface AuditTruncationFlags {
  purchases: boolean;
  sales: boolean;
  payments: boolean;
  ledger: boolean;
  stockLayers: boolean;
}

export interface AuditPackInput {
  email: string;
  fromDate: string;
  toDate: string;
  generatedAt: Date;
  company: AuditCompanyInfo | null;
  purchaseDocs: AuditDocumentRow[];
  salesDocs: AuditDocumentRow[];
  payments: AuditPaymentRow[];
  ledgerEntries: AuditLedgerRow[];
  stockLayers: AuditStockLayerRow[];
  closingStockValue: number;
  profitLossTotals: ProfitLossLedgerTotals;
  parties: AuditPartyRow[];
  loans: AuditLoanRow[];
  licenses: AuditLicenseRow[];
  gstr2bSnapshots: AuditGstr2bSnapshotRow[];
  truncated: AuditTruncationFlags;
  queryLimit: number;
}

export type AuditSeverity = "HIGH" | "MEDIUM" | "INFO";

export interface AuditException {
  severity: AuditSeverity;
  code: string;
  area: string;
  reference: string;
  message: string;
  suggestedAction: string;
}

export interface AuditPackManifest {
  packVersion: "1.0";
  generator: "Solicio Audit Working Papers";
  generatedAt: string;
  businessEmail: string;
  companyName: string;
  gstin: string;
  period: { from: string; to: string };
  counts: {
    salesInvoices: number;
    purchaseBills: number;
    payments: number;
    ledgerEntries: number;
    stockLayers: number;
    parties: number;
    loans: number;
    licenses: number;
    gstr2bSnapshots: number;
    exceptions: number;
  };
  truncated: AuditTruncationFlags;
  files: Array<{ name: string; bytes: number; sha256: string }>;
  disclaimer: string;
}

export interface AuditPackSummaryView {
  companyName: string;
  legalName: string;
  gstin: string;
  address: string;
  fromDate: string;
  toDate: string;
  generatedAtIso: string;
  profitLoss: ProfitLossSummary;
  gstSummary: ReturnType<typeof buildBooksSummary>["gstSummary"];
  closingStockValue: number;
  totalCashIn: number;
  totalCashOut: number;
  receivablesTotal: number;
  payablesTotal: number;
  activeLoansCount: number;
  totalLoanPrincipal: number;
  expiringOrExpiredLicenses: number;
  gstr2bPortalInvoiceCount: number;
  counts: AuditPackManifest["counts"];
  truncated: AuditTruncationFlags;
  exceptions: AuditException[];
  fileList: Array<{ name: string; bytes: number; sha256: string }>;
}

function toYmd(raw?: Date | string): string {
  if (!raw) return "";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? "" : formatLocalDateYMD(d);
}

function makeCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\n");
}

export function escapeHtml(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInr(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getDefaultIndianFyRange(now: Date = new Date()): { from: string; to: string } {
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return {
    from: `${year}-04-01`,
    to: formatLocalDateYMD(now),
  };
}

export function validateAuditDateRange(from: string, to: string): string | null {
  const re = /^\d{4}-\d{2}-\d{2}$/;
  if (!re.test(from) || !re.test(to)) {
    return "Dates must use YYYY-MM-DD format.";
  }
  if (from > to) {
    return "The start date cannot be later than the end date.";
  }
  return null;
}

export function computeAuditExceptions(
  input: AuditPackInput,
  books: ReturnType<typeof buildBooksSummary>
): AuditException[] {
  const exceptions: AuditException[] = [];
  const truncatedNames = (Object.entries(input.truncated) as Array<[string, boolean]>)
    .filter(([, hit]) => hit)
    .map(([name]) => name);

  if (truncatedNames.length > 0) {
    exceptions.push({
      severity: "HIGH",
      code: "DATA_TRUNCATED",
      area: "Completeness",
      reference: truncatedNames.join(", "),
      message: `One or more collections reached the ${input.queryLimit.toLocaleString("en-IN")}-row export cap.`,
      suggestedAction: "Split the audit pack into smaller date ranges (e.g., quarterly) so no records are omitted.",
    });
  }

  for (const entry of input.ledgerEntries) {
    if (entry.isReversal) {
      exceptions.push({
        severity: "INFO",
        code: "REVERSAL_ENTRY",
        area: "Day Book",
        reference: entry.voucherNo,
        message: `Reversal entry recorded for ${entry.itemName || entry.voucherType}${entry.reversedEntryId ? ` (reverses ${String(entry.reversedEntryId)})` : ""}.`,
        suggestedAction: "Verify narration and reason for reversal during vouching.",
      });
    }
  }

  const purchaseDocByVoucher = new Map(input.purchaseDocs.map((d) => [d.voucherNo, d]));
  for (const row of books.purchaseRegister) {
    const rawDoc = purchaseDocByVoucher.get(row.voucherNo);
    if (row.supplyType === "B2B" && !rawDoc?.supplierInvoiceNo?.trim()) {
      exceptions.push({
        severity: "MEDIUM",
        code: "MISSING_SUPPLIER_INV_NO",
        area: "Purchase Register",
        reference: row.voucherNo,
        message: `B2B purchase from ${row.supplierName} is missing the supplier's original invoice number.`,
        suggestedAction: "Verify against the vendor tax invoice for accurate GSTR-2B matching.",
      });
    }
    if (row.gstr2bReadiness === "INVALID_GSTIN") {
      exceptions.push({
        severity: "HIGH",
        code: "INVALID_GSTIN",
        area: "Purchase Register",
        reference: row.voucherNo,
        message: `Supplier GSTIN "${row.supplierGstin}" failed format validation.`,
        suggestedAction: "Confirm supplier GSTIN before claiming Input Tax Credit (ITC).",
      });
    } else if (row.gstr2bReadiness === "NO_GSTIN_NO_ITC" && row.totalTax > 0) {
      exceptions.push({
        severity: "MEDIUM",
        code: "NO_GSTIN_NO_ITC",
        area: "Purchase Register",
        reference: row.voucherNo,
        message: `Purchase from ${row.supplierName} has GST (${formatInr(row.totalTax)}) without a supplier GSTIN.`,
        suggestedAction: "ITC is typically ineligible without a valid B2B tax invoice GSTIN.",
      });
    }
  }

  let sandboxIrnCount = 0;
  let sandboxEwbCount = 0;
  const checkMissingHsn = (docs: AuditDocumentRow[], area: string) => {
    for (const doc of docs) {
      const items = Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : doc.item ? [doc.item] : [];
      const missingCount = items.filter((it) => !it.hsnCode?.trim()).length;
      if (missingCount > 0) {
        exceptions.push({
          severity: "MEDIUM",
          code: "MISSING_HSN",
          area,
          reference: doc.voucherNo,
          message: `${missingCount} line item(s) missing HSN/SAC code.`,
          suggestedAction: "Add HSN/SAC codes for complete GST return summaries.",
        });
      }
      if (doc.eInvoice?.irn) sandboxIrnCount += 1;
      if (doc.eWayBill?.ewbNo) sandboxEwbCount += 1;
    }
  };
  checkMissingHsn(input.salesDocs, "Sales Register");
  checkMissingHsn(input.purchaseDocs, "Purchase Register");

  if (sandboxIrnCount > 0 || sandboxEwbCount > 0) {
    exceptions.push({
      severity: "INFO",
      code: "SANDBOX_EINVOICE",
      area: "GST e-Invoicing",
      reference: `${sandboxIrnCount} IRN / ${sandboxEwbCount} EWB`,
      message: "IRN and E-Way Bill records generated in Solicio come from a local sandbox simulator, not live NIC/GST portal filings.",
      suggestedAction: "Attach official IRP/portal acknowledgments separately if live filing applies.",
    });
  }

  for (const snap of input.gstr2bSnapshots) {
    const disputed = snap.decisions.filter((d) => d.status === "DISPUTED" || d.status === "HOLD_ITC");
    if (disputed.length > 0) {
      exceptions.push({
        severity: "MEDIUM",
        code: "GSTR2B_OPEN_DECISIONS",
        area: "GSTR-2B",
        reference: snap.period,
        message: `${disputed.length} GSTR-2B line(s) marked DISPUTED or HOLD_ITC.`,
        suggestedAction: "Resolve open supplier discrepancies before finalizing ITC claims.",
      });
    }
    const ineligible = snap.portalInvoices.filter((inv) => inv.itcAvailable === "N");
    if (ineligible.length > 0) {
      exceptions.push({
        severity: "INFO",
        code: "GSTR2B_INELIGIBLE_ITC",
        area: "GSTR-2B",
        reference: snap.period,
        message: `${ineligible.length} portal invoice(s) marked ITC unavailable (itcAvailable = N).`,
        suggestedAction: "Exclude ineligible ITC from GSTR-3B claims.",
      });
    }
  }

  const refNow = input.generatedAt.getTime();
  for (const lic of input.licenses) {
    if (!lic.expiryDate) continue;
    const exp = new Date(lic.expiryDate).getTime();
    if (Number.isNaN(exp)) continue;
    const daysLeft = Math.ceil((exp - refNow) / 86_400_000);
    if (daysLeft <= 0) {
      exceptions.push({
        severity: "HIGH",
        code: "LICENSE_EXPIRED",
        area: "Licenses",
        reference: lic.licenseName,
        message: `Expired ${Math.abs(daysLeft)} day(s) ago (${toYmd(lic.expiryDate)}).`,
        suggestedAction: "Renew license and file pending compliance confirmations.",
      });
    } else if (daysLeft <= 30) {
      exceptions.push({
        severity: "MEDIUM",
        code: "LICENSE_EXPIRING",
        area: "Licenses",
        reference: lic.licenseName,
        message: `Expires in ${daysLeft} day(s) (${toYmd(lic.expiryDate)}).`,
        suggestedAction: "Schedule renewal before expiry to avoid penalties.",
      });
    }
  }

  for (const loan of input.loans) {
    if (loan.status === "overdue") {
      exceptions.push({
        severity: "HIGH",
        code: "OVERDUE_LOAN",
        area: "Loans",
        reference: `${loan.lender} — ${loan.loanType}`,
        message: "Loan status is marked overdue.",
        suggestedAction: "Verify repayments and update lender reconciliation.",
      });
    }
  }

  for (const layer of input.stockLayers) {
    if (layer.rate <= 0) {
      exceptions.push({
        severity: "MEDIUM",
        code: "ZERO_COST_STOCK",
        area: "Inventory",
        reference: `${layer.productName} (${layer.unit})`,
        message: `FIFO layer on ${toYmd(layer.date)} has unit cost ${formatInr(layer.rate)}.`,
        suggestedAction: "Verify purchase rate to ensure closing stock and COGS are not understated.",
      });
    }
  }

  return exceptions;
}

function buildCoverHtml(view: AuditPackSummaryView): string {
  const highCount = view.exceptions.filter((e) => e.severity === "HIGH").length;
  const medCount = view.exceptions.filter((e) => e.severity === "MEDIUM").length;
  const infoCount = view.exceptions.filter((e) => e.severity === "INFO").length;

  const fileRows = view.fileList
    .map(
      (f) => `<tr>
        <td class="mono">${escapeHtml(f.name)}</td>
        <td class="num">${f.bytes.toLocaleString("en-IN")} B</td>
        <td class="mono hash">${escapeHtml(f.sha256.slice(0, 16))}…</td>
      </tr>`
    )
    .join("");

  const excRows = view.exceptions
    .slice(0, 100)
    .map(
      (ex) => `<tr>
        <td><span class="badge badge-${ex.severity.toLowerCase()}">${escapeHtml(ex.severity)}</span></td>
        <td>${escapeHtml(ex.area)}</td>
        <td class="mono">${escapeHtml(ex.reference)}</td>
        <td>${escapeHtml(ex.message)}</td>
        <td>${escapeHtml(ex.suggestedAction)}</td>
      </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Solicio Audit Working Papers — ${escapeHtml(view.fromDate)} to ${escapeHtml(view.toDate)}</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#192820;background:#f7f8f3;margin:0;padding:24px;line-height:1.45}
  .sheet{max-width:960px;margin:0 auto;background:#fff;border:1px solid #d6dfd5;border-radius:14px;padding:32px}
  h1{margin:0 0 6px;font-size:26px;letter-spacing:-0.03em}
  h2{margin:26px 0 10px;font-size:15px;text-transform:uppercase;letter-spacing:0.06em;color:#26543d;border-bottom:1px solid #d6dfd5;padding-bottom:6px}
  .muted{color:#4c5c51;font-size:13px}
  .meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin:18px 0;padding:14px;background:#edf2e9;border-radius:10px}
  .meta dt{font-size:11px;text-transform:uppercase;color:#4c5c51}
  .meta dd{margin:2px 0 0;font-weight:600;font-size:14px}
  .kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px}
  .kpi{border:1px solid #d6dfd5;border-radius:10px;padding:12px}
  .kpi span{display:block;font-size:12px;color:#4c5c51}
  .kpi strong{display:block;margin-top:4px;font-size:17px;font-variant-numeric:tabular-nums}
  table{width:100%;border-collapse:collapse;font-size:12.5px}
  th,td{border:1px solid #d6dfd5;padding:7px 9px;text-align:left;vertical-align:top}
  th{background:#edf2e9;font-weight:600}
  .num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
  .mono{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:11.5px}
  .hash{color:#4c5c51}
  .badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:10.5px;font-weight:600}
  .badge-high{background:#fdecec;color:#991b1b}
  .badge-medium{background:#f5e7cc;color:#70480e}
  .badge-info{background:#dcebb2;color:#324728}
  .note{margin-top:20px;padding:12px 14px;border-radius:10px;background:#f5e7cc;color:#70480e;font-size:12.5px}
  .checks{margin:0;padding-left:18px;font-size:13px}
  .checks li{margin:4px 0}
  @media print{body{background:#fff;padding:0}.sheet{border:none;border-radius:0;padding:0;max-width:none}}
</style>
</head>
<body>
<div class="sheet">
  <h1>Audit Working Papers Pack</h1>
  <p class="muted">Prepared by Solicio · Period: <strong>${escapeHtml(view.fromDate)}</strong> to <strong>${escapeHtml(view.toDate)}</strong> · Generated ${escapeHtml(view.generatedAtIso)}</p>

  <dl class="meta">
    <div><dt>Business</dt><dd>${escapeHtml(view.companyName)}</dd></div>
    <div><dt>GSTIN</dt><dd class="mono">${escapeHtml(view.gstin || "Unregistered / Not set")}</dd></div>
    <div><dt>Address</dt><dd>${escapeHtml(view.address || "—")}</dd></div>
    <div><dt>Exception flags</dt><dd>${highCount} High · ${medCount} Medium · ${infoCount} Info</dd></div>
  </dl>

  <h2>Financial Summary</h2>
  <div class="kpis">
    <div class="kpi"><span>Net sales</span><strong>${escapeHtml(formatInr(view.profitLoss.sales))}</strong></div>
    <div class="kpi"><span>Net purchases</span><strong>${escapeHtml(formatInr(view.profitLoss.purchases))}</strong></div>
    <div class="kpi"><span>FIFO COGS</span><strong>${escapeHtml(formatInr(view.profitLoss.cogs))}</strong></div>
    <div class="kpi"><span>Gross profit (${view.profitLoss.grossMarginPct}%)</span><strong>${escapeHtml(formatInr(view.profitLoss.grossProfit))}</strong></div>
    <div class="kpi"><span>Net profit</span><strong>${escapeHtml(formatInr(view.profitLoss.netProfit))}</strong></div>
    <div class="kpi"><span>Closing stock (FIFO)</span><strong>${escapeHtml(formatInr(view.closingStockValue))}</strong></div>
    <div class="kpi"><span>Output GST</span><strong>${escapeHtml(formatInr(view.gstSummary.outputTax.totalTax))}</strong></div>
    <div class="kpi"><span>Eligible ITC</span><strong>${escapeHtml(formatInr(view.gstSummary.eligibleItc.totalTax))}</strong></div>
    <div class="kpi"><span>Net GST position</span><strong>${escapeHtml(formatInr(view.gstSummary.netGst.total))}</strong></div>
    <div class="kpi"><span>Cash received</span><strong>${escapeHtml(formatInr(view.totalCashIn))}</strong></div>
    <div class="kpi"><span>Cash paid</span><strong>${escapeHtml(formatInr(view.totalCashOut))}</strong></div>
    <div class="kpi"><span>Receivables / Payables</span><strong>${escapeHtml(formatInr(view.receivablesTotal))} / ${escapeHtml(formatInr(view.payablesTotal))}</strong></div>
  </div>

  <h2>Pack Contents (SHA-256 Verified)</h2>
  <table>
    <thead><tr><th>File</th><th class="num">Size</th><th>SHA-256 (prefix)</th></tr></thead>
    <tbody>${fileRows}</tbody>
  </table>

  <h2>Audit Exceptions (${view.exceptions.length})</h2>
  ${
    view.exceptions.length === 0
      ? `<p class="muted">No automated exception flags detected for this period.</p>`
      : `<table>
          <thead><tr><th>Severity</th><th>Area</th><th>Reference</th><th>Issue</th><th>Suggested Review</th></tr></thead>
          <tbody>${excRows}</tbody>
        </table>
        ${view.exceptions.length > 100 ? `<p class="muted" style="margin-top:6px">Showing first 100 flags. See <code>10-Audit-Exceptions.csv</code> for all ${view.exceptions.length} items.</p>` : ""}`
  }

  <h2>Items Requiring External CA Verification</h2>
  <ul class="checks">
    <li>Bank statements and Bank Reconciliation Statement (BRS)</li>
    <li>Original signed vendor invoices, rent agreements, and tax payment challans</li>
    <li>Balance Sheet, Trial Balance, fixed assets, depreciation, TDS/TCS, and payroll records</li>
    <li>Official filed GST portal acknowledgments (GSTR-1, GSTR-2B, GSTR-3B)</li>
  </ul>

  <div class="note">
    <strong>Important Disclaimer:</strong> This binder arranges working papers from Solicio records for accountant review. It is not an audited financial statement or statutory tax audit report (e.g., Form 3CD / Section 44AB). IRN and E-Way Bill values generated inside Solicio come from a local sandbox simulator and are not live government filings.
  </div>
</div>
</body>
</html>`;
}

export function buildAuditPackArtifacts(input: AuditPackInput): {
  files: Record<string, Uint8Array>;
  manifest: AuditPackManifest;
  summary: AuditPackSummaryView;
} {
  const books = buildBooksSummary({
    purchaseDocs: input.purchaseDocs,
    salesDocs: input.salesDocs,
  });

  const profitLoss = computeProfitLossSummary(input.profitLossTotals, input.closingStockValue);
  const gstr1 = buildGstr1Json({
    sellerGstin: input.company?.gstin,
    sellerStateCode: input.company?.stateCode,
    fromDate: input.fromDate,
    salesDocs: input.salesDocs,
  });

  const exceptions = computeAuditExceptions(input, books);

  let totalCashIn = 0;
  let totalCashOut = 0;
  for (const p of input.payments) {
    if (p.type === "RECEIVE") totalCashIn = addMoney(totalCashIn, p.amount);
    else totalCashOut = addMoney(totalCashOut, p.amount);
  }

  let receivablesTotal = 0;
  let payablesTotal = 0;
  for (const party of input.parties) {
    const bal = roundMoney(Number(party.outstandingBalance || 0));
    if (bal > 0) receivablesTotal = addMoney(receivablesTotal, bal);
    else if (bal < 0) payablesTotal = addMoney(payablesTotal, Math.abs(bal));
  }

  const activeLoans = input.loans.filter((l) => l.status !== "closed");
  const totalLoanPrincipal = activeLoans.reduce((sum, l) => addMoney(sum, Number(l.principalAmount || 0)), 0);

  const nowMs = input.generatedAt.getTime();
  const expiringOrExpiredLicenses = input.licenses.filter((lic) => {
    if (!lic.expiryDate) return false;
    const exp = new Date(lic.expiryDate).getTime();
    if (Number.isNaN(exp)) return false;
    return Math.ceil((exp - nowMs) / 86_400_000) <= 30;
  }).length;

  const gstr2bPortalInvoiceCount = input.gstr2bSnapshots.reduce(
    (sum, s) => sum + s.portalInvoices.length,
    0
  );

  // Build numbered working papers (raw UTF-8 strings before hashing/zipping)
  const textFiles: Record<string, string> = {};

  textFiles["01-Day-Book.csv"] = makeCsv(
    [
      "Date",
      "Voucher No",
      "Voucher Type",
      "Party",
      "Party Type",
      "Item",
      "Unit",
      "Debit Qty",
      "Credit Qty",
      "Rate",
      "Amount",
      "Cost Amount (FIFO)",
      "Is Reversal",
      "Reversed Entry ID",
      "Idempotency Key",
      "Narration",
    ],
    input.ledgerEntries.map((e) => [
      toYmd(e.date),
      e.voucherNo,
      e.voucherType,
      e.partyName || "Cash",
      e.partyType || "Cash",
      e.itemName || "",
      e.unit || "",
      e.debitQty ?? 0,
      e.creditQty ?? 0,
      roundMoney(Number(e.rate || 0)),
      roundMoney(Number(e.amount || 0)),
      roundMoney(Number(e.costAmount || 0)),
      e.isReversal ? "YES" : "NO",
      e.reversedEntryId ? String(e.reversedEntryId) : "",
      e.idempotencyKey || "",
      e.narration || "",
    ])
  );

  textFiles["02-Sales-Register.csv"] = makeCsv(
    [
      "Date",
      "Invoice No",
      "Buyer",
      "Buyer GSTIN",
      "Supply Type",
      "Place of Supply",
      "Reverse Charge",
      "Items",
      "Taxable Value",
      "CGST",
      "SGST",
      "IGST",
      "Cess",
      "Total Tax",
      "Invoice Total",
      "e-Invoice Status",
      "IRN (Sandbox)",
    ],
    books.salesRegister.map((r) => [
      toYmd(r.date),
      r.voucherNo,
      r.buyerName,
      r.buyerGstin,
      r.supplyType,
      r.placeOfSupply,
      r.reverseCharge,
      r.itemCount,
      r.taxableValue,
      r.cgst,
      r.sgst,
      r.igst,
      r.cess,
      r.totalTax,
      r.invoiceTotal,
      r.eInvoiceStatus,
      r.irn,
    ])
  );

  textFiles["02-GSTR1.json"] = JSON.stringify(gstr1, null, 2);

  const purchaseDocByVoucher = new Map(input.purchaseDocs.map((d) => [d.voucherNo, d]));
  textFiles["03-Purchase-Register.csv"] = makeCsv(
    [
      "Date",
      "Voucher No",
      "Supplier Invoice No",
      "Supplier",
      "Supplier GSTIN",
      "Supply Type",
      "Place of Supply",
      "Reverse Charge",
      "Items",
      "Taxable Value",
      "CGST",
      "SGST",
      "IGST",
      "Cess",
      "Total Tax",
      "Invoice Total",
      "GSTR-2B Status",
      "ITC Eligible",
    ],
    books.purchaseRegister.map((r) => [
      toYmd(r.date),
      r.voucherNo,
      purchaseDocByVoucher.get(r.voucherNo)?.supplierInvoiceNo || "",
      r.supplierName,
      r.supplierGstin,
      r.supplyType,
      r.placeOfSupply,
      r.reverseCharge,
      r.itemCount,
      r.taxableValue,
      r.cgst,
      r.sgst,
      r.igst,
      r.cess,
      r.totalTax,
      r.invoiceTotal,
      r.gstr2bReadiness,
      r.eligibleForItc ? "YES" : "NO",
    ])
  );

  const gstr2bRows: unknown[][] = [];
  for (const snap of input.gstr2bSnapshots) {
    const decisionMap = new Map(snap.decisions.map((d) => [d.key, d]));
    for (const inv of snap.portalInvoices) {
      const key = `${inv.supplierGstin.toUpperCase()}|${inv.invoiceNo.toUpperCase()}`;
      const dec = decisionMap.get(key);
      gstr2bRows.push([
        snap.period,
        snap.sourceLabel || "",
        snap.mode || "",
        inv.supplierGstin,
        inv.invoiceNo,
        inv.invoiceDate || "",
        inv.docType || "INV",
        inv.pos || "",
        inv.reverseCharge || "N",
        inv.itcAvailable || "Y",
        roundMoney(Number(inv.taxableValue || 0)),
        roundMoney(Number(inv.cgst || 0)),
        roundMoney(Number(inv.sgst || 0)),
        roundMoney(Number(inv.igst || 0)),
        roundMoney(Number(inv.cess || 0)),
        roundMoney(Number(inv.totalTax || 0)),
        roundMoney(Number(inv.invoiceTotal || 0)),
        dec?.status || "NONE",
        dec?.note || "",
      ]);
    }
  }
  textFiles["03-GSTR2B-Reconciliation.csv"] = makeCsv(
    [
      "Period",
      "Source",
      "Import Mode",
      "Supplier GSTIN",
      "Invoice No",
      "Invoice Date",
      "Doc Type",
      "POS",
      "RCM",
      "ITC Available",
      "Taxable Value",
      "CGST",
      "SGST",
      "IGST",
      "Cess",
      "Total Tax",
      "Invoice Total",
      "Decision Status",
      "Decision Note",
    ],
    gstr2bRows
  );

  textFiles["04-Cash-and-Bank-Book.csv"] = makeCsv(
    ["Date", "Voucher No", "Party", "Type", "Amount", "Source Transaction", "Notes"],
    input.payments.map((p) => [
      toYmd(p.date),
      p.voucherNo,
      p.partyName,
      p.type,
      roundMoney(Number(p.amount || 0)),
      p.sourceTransaction || "",
      p.notes || "",
    ])
  );

  const gstAndHsnRows: unknown[][] = [
    ["SUMMARY", "Output GST (Sales)", books.gstSummary.outputTax.taxableValue, books.gstSummary.outputTax.cgst, books.gstSummary.outputTax.sgst, books.gstSummary.outputTax.igst, books.gstSummary.outputTax.cess, books.gstSummary.outputTax.totalTax],
    ["SUMMARY", "Input GST (Total Purchases)", books.gstSummary.inputTaxTotal.taxableValue, books.gstSummary.inputTaxTotal.cgst, books.gstSummary.inputTaxTotal.sgst, books.gstSummary.inputTaxTotal.igst, books.gstSummary.inputTaxTotal.cess, books.gstSummary.inputTaxTotal.totalTax],
    ["SUMMARY", "Eligible ITC", books.gstSummary.eligibleItc.taxableValue, books.gstSummary.eligibleItc.cgst, books.gstSummary.eligibleItc.sgst, books.gstSummary.eligibleItc.igst, books.gstSummary.eligibleItc.cess, books.gstSummary.eligibleItc.totalTax],
    ["SUMMARY", "Ineligible ITC", books.gstSummary.ineligibleItc.taxableValue, books.gstSummary.ineligibleItc.cgst, books.gstSummary.ineligibleItc.sgst, books.gstSummary.ineligibleItc.igst, books.gstSummary.ineligibleItc.cess, books.gstSummary.ineligibleItc.totalTax],
    ["SUMMARY", "Net GST Position (Output - Eligible ITC)", "", books.gstSummary.netGst.cgst, books.gstSummary.netGst.sgst, books.gstSummary.netGst.igst, books.gstSummary.netGst.cess, books.gstSummary.netGst.total],
  ];
  for (const h of books.hsnSummary.sales) {
    gstAndHsnRows.push(["HSN_SALES", `${h.hsnCode || "MISSING"} @ ${h.gstRate}%`, h.taxableAmount, h.cgstAmount, h.sgstAmount, h.igstAmount, h.cessAmount, h.totalTax]);
  }
  for (const h of books.hsnSummary.purchases) {
    gstAndHsnRows.push(["HSN_PURCHASES", `${h.hsnCode || "MISSING"} @ ${h.gstRate}%`, h.taxableAmount, h.cgstAmount, h.sgstAmount, h.igstAmount, h.cessAmount, h.totalTax]);
  }
  textFiles["05-GST-and-HSN-Summary.csv"] = makeCsv(
    ["Section", "Label / HSN", "Taxable Value", "CGST", "SGST", "IGST", "Cess", "Total Tax"],
    gstAndHsnRows
  );

  textFiles["06-FIFO-Stock-Valuation.csv"] = makeCsv(
    ["Purchase Date", "Product", "HSN/SAC", "Unit", "Qty In", "Qty Remaining", "FIFO Unit Cost", "Layer Value"],
    input.stockLayers.map((l) => [
      toYmd(l.date),
      l.productName,
      l.hsnCode || "",
      l.unit,
      l.qtyIn,
      l.qtyRemaining,
      roundMoney(Number(l.rate || 0)),
      roundMoney(Number(l.qtyRemaining || 0) * Number(l.rate || 0)),
    ])
  );

  textFiles["07-Profit-and-Loss.csv"] = makeCsv(
    ["Line Item", "Amount (INR)"],
    [
      ["Opening Stock (FIFO derived)", profitLoss.openingStock],
      ["Net Purchases (Purchases - Returns)", profitLoss.purchases],
      ["Closing Stock (FIFO)", profitLoss.closingStock],
      ["Cost of Goods Sold (COGS)", profitLoss.cogs],
      ["Net Sales (Sales - Returns)", profitLoss.sales],
      ["Gross Profit", profitLoss.grossProfit],
      ["Gross Margin %", profitLoss.grossMarginPct],
      ["Operating Expenses", profitLoss.expenses],
      ["Taxes Paid", profitLoss.taxesPaid],
      ["Inventory Write-Downs", profitLoss.inventoryWriteDowns],
      ["Net Profit", profitLoss.netProfit],
    ]
  );

  textFiles["08-Parties-Balances.csv"] = makeCsv(
    [
      "Party Name",
      "Legal Name",
      "Type",
      "GSTIN",
      "State Code",
      "Total Sales",
      "Total Purchases",
      "Total Received",
      "Total Paid",
      "Outstanding Balance (+Rec / -Pay)",
    ],
    input.parties.map((p) => [
      p.name,
      p.legalName || "",
      p.type || "",
      p.gstin || "",
      p.stateCode || "",
      roundMoney(Number(p.totalSales || 0)),
      roundMoney(Number(p.totalPurchases || 0)),
      roundMoney(Number(p.totalReceived || 0)),
      roundMoney(Number(p.totalPaid || 0)),
      roundMoney(Number(p.outstandingBalance || 0)),
    ])
  );

  const loanAndLicenseRows: unknown[][] = [];
  for (const l of input.loans) {
    loanAndLicenseRows.push([
      "LOAN",
      `${l.lender} — ${l.loanType}`,
      l.status || "active",
      "",
      toYmd(l.loanStartDate),
      toYmd(l.nextDueDate),
      roundMoney(Number(l.principalAmount || 0)),
      `${l.interestRate}%`,
      `EMI ${roundMoney(Number(l.emiAmount || 0))} / Total ${roundMoney(Number(l.totalPayable || 0))}`,
    ]);
  }
  for (const lic of input.licenses) {
    loanAndLicenseRows.push([
      "LICENSE",
      lic.licenseName,
      lic.status || "active",
      lic.licenseNumber || "",
      toYmd(lic.issueDate),
      toYmd(lic.expiryDate),
      "",
      lic.licenseCategory || "Business",
      `${lic.issuingAuthority}${lic.renewalFrequency ? ` (${lic.renewalFrequency})` : ""}`,
    ]);
  }
  textFiles["09-Loans-and-Licenses.csv"] = makeCsv(
    ["Type", "Name / Lender", "Status", "License No", "Start / Issue Date", "Next Due / Expiry Date", "Principal (INR)", "Rate / Category", "Details"],
    loanAndLicenseRows
  );

  textFiles["10-Audit-Exceptions.csv"] = makeCsv(
    ["Severity", "Code", "Area", "Reference", "Issue", "Suggested Action"],
    exceptions.map((ex) => [ex.severity, ex.code, ex.area, ex.reference, ex.message, ex.suggestedAction])
  );

  const counts: AuditPackManifest["counts"] = {
    salesInvoices: input.salesDocs.length,
    purchaseBills: input.purchaseDocs.length,
    payments: input.payments.length,
    ledgerEntries: input.ledgerEntries.length,
    stockLayers: input.stockLayers.length,
    parties: input.parties.length,
    loans: input.loans.length,
    licenses: input.licenses.length,
    gstr2bSnapshots: input.gstr2bSnapshots.length,
    exceptions: exceptions.length,
  };

  // Encode data files first to compute SHA-256 checksums for cover sheet & manifest
  const encodedFiles: Record<string, Uint8Array> = {};
  const fileList: Array<{ name: string; bytes: number; sha256: string }> = [];

  for (const name of Object.keys(textFiles).sort()) {
    const bytes = strToU8(textFiles[name]);
    encodedFiles[name] = bytes;
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    fileList.push({ name, bytes: bytes.byteLength, sha256 });
  }

  const companyName = input.company?.legalName || input.company?.name || input.email;
  const addressParts = [
    input.company?.address,
    input.company?.city,
    input.company?.state,
    input.company?.pincode,
  ].filter(Boolean);

  const summary: AuditPackSummaryView = {
    companyName,
    legalName: input.company?.legalName || "",
    gstin: input.company?.gstin || "",
    address: addressParts.join(", "),
    fromDate: input.fromDate,
    toDate: input.toDate,
    generatedAtIso: input.generatedAt.toISOString(),
    profitLoss,
    gstSummary: books.gstSummary,
    closingStockValue: roundMoney(input.closingStockValue),
    totalCashIn,
    totalCashOut,
    receivablesTotal,
    payablesTotal,
    activeLoansCount: activeLoans.length,
    totalLoanPrincipal,
    expiringOrExpiredLicenses,
    gstr2bPortalInvoiceCount,
    counts,
    truncated: input.truncated,
    exceptions,
    fileList,
  };

  const coverHtml = buildCoverHtml(summary);
  const coverBytes = strToU8(coverHtml);
  encodedFiles["00-Cover-and-Index.html"] = coverBytes;
  const coverHash = createHash("sha256").update(coverBytes).digest("hex");

  const fullFileList = [
    { name: "00-Cover-and-Index.html", bytes: coverBytes.byteLength, sha256: coverHash },
    ...fileList,
  ];
  summary.fileList = fullFileList;

  const manifest: AuditPackManifest = {
    packVersion: "1.0",
    generator: "Solicio Audit Working Papers",
    generatedAt: input.generatedAt.toISOString(),
    businessEmail: input.email,
    companyName,
    gstin: input.company?.gstin || "",
    period: { from: input.fromDate, to: input.toDate },
    counts,
    truncated: input.truncated,
    files: fullFileList,
    disclaimer:
      "Working papers arranged from Solicio records for CA review. Not an audited financial statement or statutory tax audit report. IRN/E-Way Bill records generated in Solicio are simulated in a local sandbox.",
  };

  encodedFiles["manifest.json"] = strToU8(JSON.stringify(manifest, null, 2));

  return { files: encodedFiles, manifest, summary };
}

export function createAuditPackZip(files: Record<string, Uint8Array>): Uint8Array {
  return zipSync(files, { level: 6 });
}
