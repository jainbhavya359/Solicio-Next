"use client";

import Link from "next/link";
import { AlertTriangle, ArrowLeft, Download, Printer } from "lucide-react";
import type { AuditPackSummaryView } from "@/src/utils/auditPack";

function formatInr(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function AuditPackBinder({
  summary,
  email,
}: {
  summary: AuditPackSummaryView;
  email: string;
}) {
  const zipHref = `/api/books/audit-pack?email=${encodeURIComponent(email)}&from=${encodeURIComponent(summary.fromDate)}&to=${encodeURIComponent(summary.toDate)}`;
  const highCount = summary.exceptions.filter((e) => e.severity === "HIGH").length;
  const medCount = summary.exceptions.filter((e) => e.severity === "MEDIUM").length;
  const infoCount = summary.exceptions.filter((e) => e.severity === "INFO").length;
  const anyTruncated = Object.values(summary.truncated).some(Boolean);

  return (
    <div style={{ minHeight: "100vh", background: "#f7f8f3", color: "#192820", padding: "24px 16px" }}>
      <style>{`
        .binder-toolbar { max-width: 960px; margin: 0 auto 16px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px; }
        .binder-btn { display: inline-flex; align-items: center; gap: 7px; padding: 9px 16px; border-radius: 999px; border: 1px solid #d6dfd5; background: #fff; color: #192820; font-size: 13px; font-weight: 560; cursor: pointer; text-decoration: none; }
        .binder-btn-primary { background: #26543d; color: #fff; border-color: #26543d; }
        .binder-sheet { max-width: 960px; margin: 0 auto; background: #fff; border: 1px solid #d6dfd5; border-radius: 16px; padding: 36px; line-height: 1.45; }
        .binder-sheet h1 { margin: 0 0 6px; font-size: 28px; letter-spacing: -0.03em; }
        .binder-sheet h2 { margin: 28px 0 12px; font-size: 14px; text-transform: uppercase; letter-spacing: 0.06em; color: #26543d; border-bottom: 1px solid #d6dfd5; padding-bottom: 6px; }
        .binder-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; margin: 18px 0; padding: 14px; background: #edf2e9; border-radius: 10px; }
        .binder-meta dt { font-size: 11px; text-transform: uppercase; color: #4c5c51; }
        .binder-meta dd { margin: 2px 0 0; font-weight: 600; font-size: 14px; }
        .binder-kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 10px; }
        .binder-kpi { border: 1px solid #d6dfd5; border-radius: 10px; padding: 12px; }
        .binder-kpi span { display: block; font-size: 12px; color: #4c5c51; }
        .binder-kpi strong { display: block; margin-top: 4px; font-size: 16px; font-variant-numeric: tabular-nums; }
        .binder-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
        .binder-table th, .binder-table td { border: 1px solid #d6dfd5; padding: 7px 9px; text-align: left; vertical-align: top; }
        .binder-table th { background: #edf2e9; font-weight: 600; }
        .binder-num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .binder-mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 11.5px; }
        .binder-badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; }
        .binder-high { background: #fdecec; color: #991b1b; }
        .binder-medium { background: #f5e7cc; color: #70480e; }
        .binder-info { background: #dcebb2; color: #324728; }
        .binder-note { margin-top: 22px; padding: 13px 15px; border-radius: 10px; background: #f5e7cc; color: #70480e; font-size: 12.5px; }
        @media print {
          @page { size: A4; margin: 12mm; }
          .binder-toolbar { display: none !important; }
          body, div { background: #fff !important; padding: 0 !important; }
          .binder-sheet { border: none !important; border-radius: 0 !important; padding: 0 !important; max-width: none !important; }
          .binder-sheet h2 { break-after: avoid; }
          .binder-table tr { break-inside: avoid; }
        }
      `}</style>

      <div className="binder-toolbar">
        <Link href="/dashboard" className="binder-btn">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to dashboard
        </Link>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <a href={zipHref} className="binder-btn">
            <Download size={15} aria-hidden="true" />
            Download full .zip pack
          </a>
          <button type="button" onClick={() => window.print()} className="binder-btn binder-btn-primary">
            <Printer size={15} aria-hidden="true" />
            Print / Save as PDF
          </button>
        </div>
      </div>

      <article className="binder-sheet">
        <header>
          <h1>Audit Working Papers Binder</h1>
          <p style={{ margin: 0, color: "#4c5c51", fontSize: 13 }}>
            Solicio · Reporting period <strong>{summary.fromDate}</strong> to <strong>{summary.toDate}</strong> · Generated{" "}
            {summary.generatedAtIso.slice(0, 19).replace("T", " ")} UTC
          </p>
        </header>

        <dl className="binder-meta">
          <div>
            <dt>Business</dt>
            <dd>{summary.companyName}</dd>
          </div>
          <div>
            <dt>GSTIN</dt>
            <dd className="binder-mono">{summary.gstin || "Unregistered / Not set"}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>{summary.address || "—"}</dd>
          </div>
          <div>
            <dt>Automated flags</dt>
            <dd>{highCount} High · {medCount} Medium · {infoCount} Info</dd>
          </div>
        </dl>

        {anyTruncated && (
          <div className="binder-note" style={{ display: "flex", alignItems: "flex-start", gap: 8, marginTop: 0 }}>
            <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              One or more collections reached the export row limit. Split the reporting period into smaller ranges (e.g., quarterly) so all entries are included.
            </span>
          </div>
        )}

        <h2>1. Profit &amp; Loss Summary (FIFO)</h2>
        <div className="binder-kpis">
          <div className="binder-kpi"><span>Net sales</span><strong>{formatInr(summary.profitLoss.sales)}</strong></div>
          <div className="binder-kpi"><span>Net purchases</span><strong>{formatInr(summary.profitLoss.purchases)}</strong></div>
          <div className="binder-kpi"><span>Opening stock</span><strong>{formatInr(summary.profitLoss.openingStock)}</strong></div>
          <div className="binder-kpi"><span>Closing stock (FIFO)</span><strong>{formatInr(summary.closingStockValue)}</strong></div>
          <div className="binder-kpi"><span>COGS</span><strong>{formatInr(summary.profitLoss.cogs)}</strong></div>
          <div className="binder-kpi"><span>Gross profit ({summary.profitLoss.grossMarginPct}%)</span><strong>{formatInr(summary.profitLoss.grossProfit)}</strong></div>
          <div className="binder-kpi"><span>Expenses / Taxes / Write-downs</span><strong>{formatInr(summary.profitLoss.expenses + summary.profitLoss.taxesPaid + summary.profitLoss.inventoryWriteDowns)}</strong></div>
          <div className="binder-kpi"><span>Net profit</span><strong>{formatInr(summary.profitLoss.netProfit)}</strong></div>
        </div>

        <h2>2. GST &amp; Input Tax Credit Summary</h2>
        <div className="binder-kpis">
          <div className="binder-kpi"><span>Output GST (Sales)</span><strong>{formatInr(summary.gstSummary.outputTax.totalTax)}</strong></div>
          <div className="binder-kpi"><span>Input GST (Total Purchases)</span><strong>{formatInr(summary.gstSummary.inputTaxTotal.totalTax)}</strong></div>
          <div className="binder-kpi"><span>Eligible ITC</span><strong>{formatInr(summary.gstSummary.eligibleItc.totalTax)}</strong></div>
          <div className="binder-kpi"><span>Ineligible ITC</span><strong>{formatInr(summary.gstSummary.ineligibleItc.totalTax)}</strong></div>
          <div className="binder-kpi"><span>Net GST position</span><strong>{formatInr(summary.gstSummary.netGst.total)}</strong></div>
          <div className="binder-kpi"><span>GSTR-2B portal lines imported</span><strong>{summary.gstr2bPortalInvoiceCount}</strong></div>
        </div>

        <h2>3. Cash, Parties, Loans &amp; Licenses</h2>
        <div className="binder-kpis">
          <div className="binder-kpi"><span>Cash received</span><strong>{formatInr(summary.totalCashIn)}</strong></div>
          <div className="binder-kpi"><span>Cash paid</span><strong>{formatInr(summary.totalCashOut)}</strong></div>
          <div className="binder-kpi"><span>Receivables (+ve parties)</span><strong>{formatInr(summary.receivablesTotal)}</strong></div>
          <div className="binder-kpi"><span>Payables (-ve parties)</span><strong>{formatInr(summary.payablesTotal)}</strong></div>
          <div className="binder-kpi"><span>Active loans ({summary.activeLoansCount})</span><strong>{formatInr(summary.totalLoanPrincipal)}</strong></div>
          <div className="binder-kpi"><span>Licenses expiring/expired</span><strong>{summary.expiringOrExpiredLicenses}</strong></div>
        </div>

        <h2>4. Working Papers Index (Included in .zip Download)</h2>
        <table className="binder-table">
          <thead>
            <tr>
              <th>File</th>
              <th className="binder-num">Size</th>
              <th>SHA-256 (prefix)</th>
            </tr>
          </thead>
          <tbody>
            {summary.fileList.map((f) => (
              <tr key={f.name}>
                <td className="binder-mono">{f.name}</td>
                <td className="binder-num">{f.bytes.toLocaleString("en-IN")} B</td>
                <td className="binder-mono" style={{ color: "#4c5c51" }}>{f.sha256.slice(0, 16)}…</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>5. Automated Audit Exceptions ({summary.exceptions.length})</h2>
        {summary.exceptions.length === 0 ? (
          <p style={{ color: "#4c5c51", fontSize: 13 }}>No automated exception flags detected for this period.</p>
        ) : (
          <>
            <table className="binder-table">
              <thead>
                <tr>
                  <th>Severity</th>
                  <th>Area</th>
                  <th>Reference</th>
                  <th>Issue</th>
                  <th>Suggested Review</th>
                </tr>
              </thead>
              <tbody>
                {summary.exceptions.slice(0, 100).map((ex, idx) => (
                  <tr key={`${ex.code}-${ex.reference}-${idx}`}>
                    <td>
                      <span className={`binder-badge binder-${ex.severity.toLowerCase()}`}>
                        {ex.severity}
                      </span>
                    </td>
                    <td>{ex.area}</td>
                    <td className="binder-mono">{ex.reference}</td>
                    <td>{ex.message}</td>
                    <td>{ex.suggestedAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {summary.exceptions.length > 100 && (
              <p style={{ color: "#4c5c51", fontSize: 12, marginTop: 8 }}>
                Showing first 100 exceptions. Download the full .zip pack for <code>10-Audit-Exceptions.csv</code> containing all {summary.exceptions.length} items.
              </p>
            )}
          </>
        )}

        <h2>6. External Items for CA Verification</h2>
        <ul style={{ margin: 0, paddingLeft: 20, fontSize: 13 }}>
          <li>Bank statements and Bank Reconciliation Statement (BRS)</li>
          <li>Original signed vendor invoices, rent agreements, and tax payment challans</li>
          <li>Balance Sheet, Trial Balance, fixed assets, depreciation, TDS/TCS, and payroll records</li>
          <li>Official filed GST portal acknowledgments (GSTR-1, GSTR-2B, GSTR-3B)</li>
        </ul>

        <div className="binder-note">
          <strong>Disclaimer:</strong> This binder arranges working papers from Solicio records for accountant review. It is not an audited financial statement or statutory tax audit report (e.g., Form 3CD / Section 44AB). IRN and E-Way Bill values generated inside Solicio come from a local sandbox simulator and are not live government filings.
        </div>
      </article>
    </div>
  );
}
