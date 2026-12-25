"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  AlertTriangle,
  Calendar,
  Download,
  Eye,
  FileArchive,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  GitCompareArrows,
  Landmark,
  Printer,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import DocumentModal from "../documents/DocumentModal";
import Gstr2bReconciler from "./Gstr2bReconciler";
import { formatLocalDateYMD } from "@/src/utils/dates";
import {
  escapeCsvCell,
  type BookHSNRow,
  type Gstr2bReadiness,
  type PurchaseRegisterRow,
  type SalesRegisterRow,
  type TaxSummaryBucket,
} from "@/src/utils/books";
import styles from "@/src/features/dashboard/Dashboard.module.css";

type BookTab = "purchases" | "sales" | "cash" | "daybook" | "gst" | "gstr2b";

interface CashBookRow {
  id: string;
  voucherNo: string;
  date: string;
  partyName: string;
  type: "RECEIVE" | "PAY";
  amount: number;
  sourceTransaction: string;
  notes: string;
}

interface DayBookRow {
  id: string;
  voucherNo: string;
  date: string;
  voucherType: string;
  partyName: string;
  itemName: string;
  unit: string;
  debitQty: number;
  creditQty: number;
  rate: number;
  amount: number;
  isReversal: boolean;
  narration: string;
}

interface BooksPayload {
  meta: {
    from: string;
    to: string;
    limit: number;
    truncated: {
      purchases: boolean;
      sales: boolean;
      payments: boolean;
      dayBook: boolean;
    };
  };
  purchaseRegister: PurchaseRegisterRow[];
  salesRegister: SalesRegisterRow[];
  gstSummary: {
    outputTax: TaxSummaryBucket;
    inputTaxTotal: TaxSummaryBucket;
    eligibleItc: TaxSummaryBucket;
    ineligibleItc: TaxSummaryBucket;
    rcm: { count: number; tax: number };
    b2bSalesCount: number;
    eInvoiceReadyCount: number;
    netGst: { cgst: number; sgst: number; igst: number; cess: number; total: number };
  };
  hsnSummary: {
    sales: BookHSNRow[];
    purchases: BookHSNRow[];
  };
  cashBook: {
    rows: CashBookRow[];
    totalReceipts: number;
    totalPayments: number;
    netMovement: number;
  };
  dayBook: DayBookRow[];
}

function money(val: number): string {
  return `₹${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTaxBreakupHint(row: { cgst: number; sgst: number; igst: number; cess: number }): string {
  const parts: string[] = [];
  if (row.cgst > 0) parts.push(`C ₹${row.cgst.toLocaleString("en-IN")}`);
  if (row.sgst > 0) parts.push(`S ₹${row.sgst.toLocaleString("en-IN")}`);
  if (row.igst > 0) parts.push(`I ₹${row.igst.toLocaleString("en-IN")}`);
  if (row.cess > 0) parts.push(`Cess ₹${row.cess.toLocaleString("en-IN")}`);
  return parts.length > 0 ? parts.join(" · ") : "No tax";
}

function gstr2bBadge(status: Gstr2bReadiness): { label: string; tone: "positive" | "warning" | "critical" | undefined } {
  switch (status) {
    case "READY_TO_MATCH":
      return { label: "Ready for 2B", tone: "positive" };
    case "RCM_APPLICABLE":
      return { label: "RCM", tone: "warning" };
    case "INVALID_GSTIN":
      return { label: "Invalid GSTIN", tone: "critical" };
    case "NO_GSTIN_NO_ITC":
    default:
      return { label: "No GSTIN (No ITC)", tone: undefined };
  }
}

function eInvoiceBadge(status: string): { label: string; tone: "positive" | "warning" | "critical" | undefined } {
  switch (status) {
    case "GENERATED":
      return { label: "IRN Generated", tone: "positive" };
    case "READY":
      return { label: "Ready for IRP", tone: "warning" };
    case "FAILED":
      return { label: "Failed", tone: "critical" };
    case "CANCELLED":
      return { label: "Cancelled", tone: "critical" };
    case "SKIPPED":
      return { label: "Skipped", tone: undefined };
    default:
      return { label: "N/A", tone: undefined };
  }
}

function getIndianFYStart(now: Date): string {
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return formatLocalDateYMD(new Date(year, 3, 1));
}

function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const csv = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function BooksWorkspace({ email }: { email: string }) {
  const [tab, setTab] = useState<BookTab>("purchases");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    return formatLocalDateYMD(new Date(d.getFullYear(), d.getMonth(), 1));
  });
  const [toDate, setToDate] = useState(() => formatLocalDateYMD(new Date()));

  const [data, setData] = useState<BooksPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingAuditPack, setDownloadingAuditPack] = useState(false);
  const [docVoucherNo, setDocVoucherNo] = useState<string | null>(null);

  const loadBooks = useCallback(
    async (signal?: AbortSignal) => {
      if (!email) return;
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get<BooksPayload>("/api/books", {
          params: { email, from: fromDate, to: toDate },
          signal,
        });
        if (!signal?.aborted) setData(res.data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error("Failed loading books:", err);
        setError("Unable to load books of accounts for this period. Please retry.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [email, fromDate, toDate]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadBooks(controller.signal);
    return () => controller.abort();
  }, [loadBooks]);

  const applyPreset = (preset: "thisMonth" | "lastMonth" | "quarter" | "fy") => {
    const now = new Date();
    if (preset === "thisMonth") {
      setFromDate(formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), 1)));
      setToDate(formatLocalDateYMD(now));
    } else if (preset === "lastMonth") {
      setFromDate(formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth() - 1, 1)));
      setToDate(formatLocalDateYMD(new Date(now.getFullYear(), now.getMonth(), 0)));
    } else if (preset === "quarter") {
      const qStart = Math.floor(now.getMonth() / 3) * 3;
      setFromDate(formatLocalDateYMD(new Date(now.getFullYear(), qStart, 1)));
      setToDate(formatLocalDateYMD(now));
    } else {
      setFromDate(getIndianFYStart(now));
      setToDate(formatLocalDateYMD(now));
    }
  };

  const q = search.trim().toLowerCase();

  const filteredPurchases = useMemo(
    () =>
      (data?.purchaseRegister ?? []).filter((r) =>
        !q
          ? true
          : r.voucherNo.toLowerCase().includes(q) ||
            r.supplierName.toLowerCase().includes(q) ||
            r.supplierGstin.toLowerCase().includes(q)
      ),
    [data, q]
  );

  const filteredSales = useMemo(
    () =>
      (data?.salesRegister ?? []).filter((r) =>
        !q
          ? true
          : r.voucherNo.toLowerCase().includes(q) ||
            r.buyerName.toLowerCase().includes(q) ||
            r.buyerGstin.toLowerCase().includes(q)
      ),
    [data, q]
  );

  const filteredCash = useMemo(
    () =>
      (data?.cashBook.rows ?? []).filter((r) =>
        !q
          ? true
          : r.voucherNo.toLowerCase().includes(q) ||
            r.partyName.toLowerCase().includes(q) ||
            r.sourceTransaction.toLowerCase().includes(q)
      ),
    [data, q]
  );

  const filteredDayBook = useMemo(
    () =>
      (data?.dayBook ?? []).filter((r) =>
        !q
          ? true
          : r.voucherNo.toLowerCase().includes(q) ||
            r.partyName.toLowerCase().includes(q) ||
            r.itemName.toLowerCase().includes(q) ||
            r.voucherType.toLowerCase().includes(q)
      ),
    [data, q]
  );

  const handleDownloadAuditPack = async () => {
    if (!email || downloadingAuditPack) return;
    setDownloadingAuditPack(true);
    setError(null);
    try {
      const url = `/api/books/audit-pack?email=${encodeURIComponent(email)}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || "Failed to generate audit pack.");
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objUrl;
      link.download = `solicio-audit-pack-${fromDate}-to-${toDate}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to generate audit pack. Please retry.");
    } finally {
      setDownloadingAuditPack(false);
    }
  };

  const handleExportGstr1Json = () => {
    const url = `/api/books/gstr1?email=${encodeURIComponent(email)}&from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`;
    const link = document.createElement("a");
    link.href = url;
    link.download = `gstr1-${fromDate}-to-${toDate}.json`;
    link.click();
  };

  const handleExportCsv = () => {
    if (!data) return;
    if (tab === "purchases") {
      downloadCsv(
        `purchase-register-gstr2b-${fromDate}-to-${toDate}.csv`,
        [
          "Supplier GSTIN",
          "Bill No",
          "Bill Date",
          "Supplier Name",
          "Supply Type",
          "Place of Supply",
          "RCM",
          "Taxable Value",
          "CGST",
          "SGST",
          "IGST",
          "Cess",
          "Total Tax (ITC)",
          "Invoice Total",
          "GSTR-2B Readiness",
        ],
        filteredPurchases.map((r) => [
          r.supplierGstin || "URP",
          r.voucherNo,
          r.date.slice(0, 10),
          r.supplierName,
          r.supplyType,
          r.placeOfSupply,
          r.reverseCharge,
          r.taxableValue,
          r.cgst,
          r.sgst,
          r.igst,
          r.cess,
          r.totalTax,
          r.invoiceTotal,
          r.gstr2bReadiness,
        ])
      );
    } else if (tab === "sales") {
      downloadCsv(
        `sales-register-gstr1-${fromDate}-to-${toDate}.csv`,
        [
          "Buyer GSTIN",
          "Invoice No",
          "Invoice Date",
          "Customer Name",
          "Supply Type",
          "Place of Supply",
          "RCM",
          "Taxable Value",
          "CGST",
          "SGST",
          "IGST",
          "Cess",
          "Total Tax",
          "Invoice Total",
          "e-Invoice Status",
          "IRN",
        ],
        filteredSales.map((r) => [
          r.buyerGstin || "URP",
          r.voucherNo,
          r.date.slice(0, 10),
          r.buyerName,
          r.supplyType,
          r.placeOfSupply,
          r.reverseCharge,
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
    } else if (tab === "cash") {
      downloadCsv(
        `cash-bank-book-${fromDate}-to-${toDate}.csv`,
        ["Date", "Voucher No", "Party", "Type", "Inflow (Debit)", "Outflow (Credit)", "Source", "Notes"],
        filteredCash.map((r) => [
          r.date.slice(0, 10),
          r.voucherNo,
          r.partyName,
          r.type,
          r.type === "RECEIVE" ? r.amount : 0,
          r.type === "PAY" ? r.amount : 0,
          r.sourceTransaction,
          r.notes,
        ])
      );
    } else if (tab === "daybook") {
      downloadCsv(
        `day-book-${fromDate}-to-${toDate}.csv`,
        ["Date", "Voucher No", "Type", "Party", "Item", "Unit", "Debit Qty", "Credit Qty", "Rate", "Amount", "Reversal", "Narration"],
        filteredDayBook.map((r) => [
          r.date.slice(0, 10),
          r.voucherNo,
          r.voucherType,
          r.partyName,
          r.itemName,
          r.unit,
          r.debitQty,
          r.creditQty,
          r.rate,
          r.amount,
          r.isReversal ? "Yes" : "No",
          r.narration,
        ])
      );
    } else {
      downloadCsv(
        `hsn-summary-${fromDate}-to-${toDate}.csv`,
        ["Book", "HSN/SAC", "GST %", "Taxable Value", "CGST", "SGST", "IGST", "Cess", "Total Tax"],
        [
          ...data.hsnSummary.sales.map((h) => [
            "Sales",
            h.hsnCode,
            h.gstRate,
            h.taxableAmount,
            h.cgstAmount,
            h.sgstAmount,
            h.igstAmount,
            h.cessAmount,
            h.totalTax,
          ]),
          ...data.hsnSummary.purchases.map((h) => [
            "Purchases",
            h.hsnCode,
            h.gstRate,
            h.taxableAmount,
            h.cgstAmount,
            h.sgstAmount,
            h.igstAmount,
            h.cessAmount,
            h.totalTax,
          ]),
        ]
      );
    }
  };

  const anyTruncated =
    data &&
    (data.meta.truncated.purchases ||
      data.meta.truncated.sales ||
      data.meta.truncated.payments ||
      data.meta.truncated.dayBook);

  return (
    <div className={styles.sectionStack}>
      {/* Date Range & Presets */}
      <div className={styles.filterBar}>
        <div className={styles.filterTitle}>
          <span className={styles.iconTileSmall}>
            <Calendar size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.filterTitleText}>Accounting period</p>
            <p className={styles.filterSubtext}>Filters all registers, Day Book, and GST / GSTR-2B summaries</p>
          </div>
        </div>

        <div className={styles.filterFields}>
          <label className={styles.filterLabel}>
            <span>From</span>
            <input
              type="date"
              data-shortcut="period"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={styles.filterInput}
            />
          </label>
          <label className={styles.filterLabel}>
            <span>To</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={styles.filterInput}
            />
          </label>
          <button type="button" data-shortcut="refresh" onClick={() => loadBooks()} disabled={loading} className={styles.quietButton}>
            <RefreshCw size={15} aria-hidden="true" />
            Refresh
          </button>
          <a
            href={`/audit-pack?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.quietButton}
            title="Open printable A4 audit working papers binder"
          >
            <Printer size={15} aria-hidden="true" />
            Audit Binder
          </a>
          <button
            type="button"
            onClick={handleDownloadAuditPack}
            disabled={downloadingAuditPack || !email}
            className={styles.primaryButton}
            title="Download all registers, GST/GSTR-2B, FIFO valuation, P&L, exceptions, and SHA-256 manifest as a .zip"
          >
            <FileArchive size={15} aria-hidden="true" />
            {downloadingAuditPack ? "Preparing…" : "Audit Pack (.zip)"}
          </button>
        </div>
      </div>

      {/* Quick period presets & Book Tabs */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div className={styles.tabGroup} role="tablist" aria-label="Books of accounts">
          <button type="button" role="tab" data-shortcut="purchases" aria-selected={tab === "purchases"} data-active={tab === "purchases"} onClick={() => setTab("purchases")} className={styles.tabButton}>
            <ShoppingBag size={14} aria-hidden="true" />
            Purchase register
          </button>
          <button type="button" role="tab" data-shortcut="sales" aria-selected={tab === "sales"} data-active={tab === "sales"} onClick={() => setTab("sales")} className={styles.tabButton}>
            <ReceiptText size={14} aria-hidden="true" />
            Sales register
          </button>
          <button type="button" role="tab" data-shortcut="cash" aria-selected={tab === "cash"} data-active={tab === "cash"} onClick={() => setTab("cash")} className={styles.tabButton}>
            <Wallet size={14} aria-hidden="true" />
            Cash & bank
          </button>
          <button type="button" role="tab" data-shortcut="daybook" aria-selected={tab === "daybook"} data-active={tab === "daybook"} onClick={() => setTab("daybook")} className={styles.tabButton}>
            <FileSpreadsheet size={14} aria-hidden="true" />
            Day book
          </button>
          <button type="button" role="tab" data-shortcut="gst" aria-selected={tab === "gst"} data-active={tab === "gst"} onClick={() => setTab("gst")} className={styles.tabButton}>
            <Landmark size={14} aria-hidden="true" />
            GST summary
          </button>
          <button type="button" role="tab" data-shortcut="gstr2b" aria-selected={tab === "gstr2b"} data-active={tab === "gstr2b"} onClick={() => setTab("gstr2b")} className={styles.tabButton}>
            <GitCompareArrows size={14} aria-hidden="true" />
            GSTR-2B match
          </button>
        </div>

        <div className={styles.buttonRow}>
          <button type="button" data-shortcut="presetMonth" onClick={() => applyPreset("thisMonth")} className={styles.quietButton} style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.78rem" }}>This month</button>
          <button type="button" data-shortcut="presetLastMonth" onClick={() => applyPreset("lastMonth")} className={styles.quietButton} style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.78rem" }}>Last month</button>
          <button type="button" data-shortcut="presetQuarter" onClick={() => applyPreset("quarter")} className={styles.quietButton} style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.78rem" }}>Quarter</button>
          <button type="button" data-shortcut="presetFy" onClick={() => applyPreset("fy")} className={styles.quietButton} style={{ minHeight: 34, padding: "4px 10px", fontSize: "0.78rem" }}>FY to date</button>
        </div>
      </div>

      {/* GSTR-2B reconciliation readiness note */}
      {tab === "purchases" && (
        <div className={styles.noticeCard} data-tone="positive">
          <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
            <FileCheck2 size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <div>
              <p style={{ fontWeight: 600, fontSize: "0.9rem", color: "var(--ink)" }}>
                GSTR-2B reconciliation ready
              </p>
              <p className={styles.fieldHint} style={{ marginTop: 2 }}>
                Every B2B purchase bill with a valid Supplier GSTIN is tagged <strong>Ready for 2B</strong> and carries the exact matching keys (GSTIN, Bill No, Date, Taxable Value, CGST/SGST/IGST, Cess, RCM) for GSTR-2B auto-matching in the next phase.
              </p>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className={styles.errorBanner} role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => loadBooks()} className={styles.quietButton}>
            Retry
          </button>
        </div>
      )}

      {anyTruncated && (
        <div className={styles.degradedBanner} role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          Showing up to {data?.meta.limit} latest records per book. Narrow the date range to see complete totals for older periods.
        </div>
      )}

      {loading ? (
        <div className={styles.loadingBox} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Loading books of accounts…</span>
        </div>
      ) : data ? (
        <>
          {/* Search + Export Toolbar */}
          {tab !== "gst" && tab !== "gstr2b" && (
            <div className={styles.toolbar}>
              <label className={styles.field} style={{ flex: "1 1 260px", maxWidth: 420 }}>
                <span className={styles.fieldLabel} style={{ display: "none" }}>Search book entries</span>
                <div style={{ position: "relative" }}>
                  <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by voucher no, party, GSTIN, or item…"
                    className={styles.input}
                    style={{ paddingLeft: 36 }}
                  />
                </div>
              </label>

              <div className={styles.buttonRow}>
                {tab === "sales" && (
                  <button type="button" data-shortcut="exportGstr1" onClick={handleExportGstr1Json} className={styles.quietButton}>
                    <FileJson size={15} aria-hidden="true" />
                    Export GSTR-1 JSON
                  </button>
                )}
                <button type="button" data-shortcut="exportCsv" onClick={handleExportCsv} className={styles.primaryButton}>
                  <Download size={15} aria-hidden="true" />
                  Export CSV
                </button>
              </div>
            </div>
          )}

          {/* PURCHASE REGISTER (GSTR-2B BASE) */}
          {tab === "purchases" && (
            <div className={styles.sectionStack}>
              <div className={styles.kpiGrid}>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Total purchases ({data.gstSummary.inputTaxTotal.count} bills)</p>
                  <p className={styles.kpiValue}>{money(data.gstSummary.inputTaxTotal.invoiceTotal)}</p>
                  <p className={styles.panelSubtitle}>Taxable {money(data.gstSummary.inputTaxTotal.taxableValue)}</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Eligible B2B ITC</p>
                  <p className={styles.kpiValue} style={{ color: "var(--brand)" }}>
                    {money(data.gstSummary.eligibleItc.totalTax)}
                  </p>
                  <p className={styles.panelSubtitle}>{data.gstSummary.eligibleItc.count} GST-registered bills</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>No GSTIN / Ineligible</p>
                  <p className={styles.kpiValue}>{money(data.gstSummary.ineligibleItc.invoiceTotal)}</p>
                  <p className={styles.panelSubtitle}>{data.gstSummary.ineligibleItc.count} bills excluded from 2B</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Reverse charge (RCM)</p>
                  <p className={styles.kpiValue}>{money(data.gstSummary.rcm.tax)}</p>
                  <p className={styles.panelSubtitle}>{data.gstSummary.rcm.count} RCM bills</p>
                </article>
              </div>

              {filteredPurchases.length === 0 ? (
                <div className={styles.emptyCard}>
                  <ShoppingBag size={26} aria-hidden="true" />
                  <p style={{ fontWeight: 570, color: "var(--ink)" }}>No purchase bills in this period</p>
                  <p>Record supplier bills in Inventory to build your Purchase Register for GSTR-2B matching.</p>
                </div>
              ) : (
                <div className={styles.tableCard}>
                  <div className={styles.resultsTableWrap}>
                    <table className={styles.resultsTable}>
                      <thead>
                        <tr>
                          <th>Bill No / Date</th>
                          <th>Supplier / GSTIN</th>
                          <th>Supply / POS</th>
                          <th style={{ textAlign: "right" }}>Taxable</th>
                          <th style={{ textAlign: "right" }}>GST</th>
                          <th style={{ textAlign: "right" }}>Total</th>
                          <th>GSTR-2B</th>
                          <th style={{ textAlign: "right" }}>View</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPurchases.map((row) => {
                          const badge = gstr2bBadge(row.gstr2bReadiness);
                          return (
                            <tr key={row.id}>
                              <td>
                                <div style={{ fontWeight: 580, fontFamily: "monospace", whiteSpace: "nowrap" }}>{row.voucherNo}</div>
                                <div className={styles.fieldHint}>{shortDate(row.date)}</div>
                              </td>
                              <td>
                                <div style={{ fontWeight: 560 }}>{row.supplierName}</div>
                                <div className={styles.fieldHint} style={{ fontFamily: row.supplierGstin ? "monospace" : undefined }}>
                                  {row.supplierGstin || "Unregistered (URP)"}
                                </div>
                              </td>
                              <td>
                                <div>{row.supplyType}{row.reverseCharge === "Y" ? " · RCM" : ""}</div>
                                <div className={styles.fieldHint}>{row.placeOfSupply}</div>
                              </td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(row.taxableValue)}</td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                                <div style={{ fontWeight: 560, whiteSpace: "nowrap" }}>{money(row.totalTax)}</div>
                                <div className={styles.fieldHint}>{formatTaxBreakupHint(row)}</div>
                              </td>
                              <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(row.invoiceTotal)}</td>
                              <td>
                                <span className={styles.pill} data-tone={badge.tone}>{badge.label}</span>
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <button type="button" onClick={() => setDocVoucherNo(row.voucherNo)} className={styles.iconAction} aria-label={`View bill ${row.voucherNo}`}>
                                  <Eye size={15} aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SALES REGISTER (GSTR-1 BASE) */}
          {tab === "sales" && (
            <div className={styles.sectionStack}>
              <div className={styles.kpiGrid}>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Total sales ({data.gstSummary.outputTax.count} invoices)</p>
                  <p className={styles.kpiValue}>{money(data.gstSummary.outputTax.invoiceTotal)}</p>
                  <p className={styles.panelSubtitle}>Taxable {money(data.gstSummary.outputTax.taxableValue)}</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Output GST liability</p>
                  <p className={styles.kpiValue} style={{ color: "var(--warm-ink)" }}>
                    {money(data.gstSummary.outputTax.totalTax)}
                  </p>
                  <p className={styles.panelSubtitle}>CGST+SGST+IGST+Cess</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>B2B invoices</p>
                  <p className={styles.kpiValue}>{data.gstSummary.b2bSalesCount}</p>
                  <p className={styles.panelSubtitle}>Registered buyers</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Ready for e-Invoice</p>
                  <p className={styles.kpiValue}>{data.gstSummary.eInvoiceReadyCount}</p>
                  <p className={styles.panelSubtitle}>Pending IRP submission</p>
                </article>
              </div>

              {filteredSales.length === 0 ? (
                <div className={styles.emptyCard}>
                  <ReceiptText size={26} aria-hidden="true" />
                  <p style={{ fontWeight: 570, color: "var(--ink)" }}>No sales invoices in this period</p>
                  <p>Create sales invoices in Inventory to populate your Sales Register.</p>
                </div>
              ) : (
                <div className={styles.tableCard}>
                  <div className={styles.resultsTableWrap}>
                    <table className={styles.resultsTable}>
                      <thead>
                        <tr>
                          <th>Invoice No / Date</th>
                          <th>Buyer / GSTIN</th>
                          <th>Supply / POS</th>
                          <th style={{ textAlign: "right" }}>Taxable</th>
                          <th style={{ textAlign: "right" }}>GST</th>
                          <th style={{ textAlign: "right" }}>Total</th>
                          <th>e-Invoice</th>
                          <th style={{ textAlign: "right" }}>View</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredSales.map((row) => {
                          const badge = eInvoiceBadge(row.eInvoiceStatus);
                          return (
                            <tr key={row.id}>
                              <td>
                                <div style={{ fontWeight: 580, fontFamily: "monospace", whiteSpace: "nowrap" }}>{row.voucherNo}</div>
                                <div className={styles.fieldHint}>{shortDate(row.date)}</div>
                              </td>
                              <td>
                                <div style={{ fontWeight: 560 }}>{row.buyerName}</div>
                                <div className={styles.fieldHint} style={{ fontFamily: row.buyerGstin ? "monospace" : undefined }}>
                                  {row.buyerGstin || "Consumer (B2C)"}
                                </div>
                              </td>
                              <td>
                                <div>{row.supplyType}</div>
                                <div className={styles.fieldHint}>{row.placeOfSupply}</div>
                              </td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(row.taxableValue)}</td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                                <div style={{ fontWeight: 560, whiteSpace: "nowrap" }}>{money(row.totalTax)}</div>
                                <div className={styles.fieldHint}>{formatTaxBreakupHint(row)}</div>
                              </td>
                              <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{money(row.invoiceTotal)}</td>
                              <td>
                                <span className={styles.pill} data-tone={badge.tone}>{badge.label}</span>
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <button type="button" onClick={() => setDocVoucherNo(row.voucherNo)} className={styles.iconAction} aria-label={`View invoice ${row.voucherNo}`}>
                                  <Eye size={15} aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* CASH & BANK BOOK */}
          {tab === "cash" && (
            <div className={styles.sectionStack}>
              <div className={styles.threeCol}>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Total receipts (Inflow)</p>
                  <p className={styles.kpiValue} style={{ color: "var(--brand)" }}>{money(data.cashBook.totalReceipts)}</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Total payments (Outflow)</p>
                  <p className={styles.kpiValue} style={{ color: "var(--risk)" }}>{money(data.cashBook.totalPayments)}</p>
                </article>
                <article className={styles.kpiTile}>
                  <p className={styles.kpiLabel}>Net cash movement</p>
                  <p className={styles.kpiValue}>{money(data.cashBook.netMovement)}</p>
                </article>
              </div>

              {filteredCash.length === 0 ? (
                <div className={styles.emptyCard}>
                  <Wallet size={26} aria-hidden="true" />
                  <p style={{ fontWeight: 570, color: "var(--ink)" }}>No receipts or payments recorded</p>
                  <p>Immediate settlements and party payments will appear here chronologically.</p>
                </div>
              ) : (
                <div className={styles.tableCard}>
                  <div className={styles.resultsTableWrap}>
                    <table className={styles.resultsTable}>
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Voucher No</th>
                          <th>Party</th>
                          <th>Type</th>
                          <th>Reference</th>
                          <th style={{ textAlign: "right" }}>Receipt (Dr)</th>
                          <th style={{ textAlign: "right" }}>Payment (Cr)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCash.map((row) => (
                          <tr key={row.id}>
                            <td style={{ whiteSpace: "nowrap", color: "var(--muted)" }}>{shortDate(row.date)}</td>
                            <td style={{ fontFamily: "monospace", fontWeight: 560 }}>{row.voucherNo}</td>
                            <td>
                              <div style={{ fontWeight: 560 }}>{row.partyName}</div>
                              {row.notes && <div className={styles.fieldHint}>{row.notes}</div>}
                            </td>
                            <td>
                              <span className={styles.pill} data-tone={row.type === "RECEIVE" ? "positive" : "warning"}>
                                {row.type === "RECEIVE" ? "Receipt" : "Payment"}
                              </span>
                            </td>
                            <td style={{ fontFamily: "monospace", color: "var(--muted)" }}>{row.sourceTransaction || "—"}</td>
                            <td style={{ textAlign: "right", color: "var(--brand)", fontWeight: 580, fontVariantNumeric: "tabular-nums" }}>
                              {row.type === "RECEIVE" ? money(row.amount) : "—"}
                            </td>
                            <td style={{ textAlign: "right", color: "var(--risk)", fontWeight: 580, fontVariantNumeric: "tabular-nums" }}>
                              {row.type === "PAY" ? money(row.amount) : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* DAY BOOK */}
          {tab === "daybook" && (
            filteredDayBook.length === 0 ? (
              <div className={styles.emptyCard}>
                <FileSpreadsheet size={26} aria-hidden="true" />
                <p style={{ fontWeight: 570, color: "var(--ink)" }}>No journal entries in this period</p>
                <p>Purchases, sales, expenses, tax payments, and reversals appear here in chronological order.</p>
              </div>
            ) : (
              <div className={styles.tableCard}>
                <div className={styles.resultsTableWrap}>
                  <table className={styles.resultsTable}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Voucher No</th>
                        <th>Type</th>
                        <th>Party</th>
                        <th>Particulars</th>
                        <th style={{ textAlign: "right" }}>In (Qty)</th>
                        <th style={{ textAlign: "right" }}>Out (Qty)</th>
                        <th style={{ textAlign: "right" }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDayBook.map((row) => (
                        <tr key={row.id} style={row.isReversal ? { opacity: 0.72 } : undefined}>
                          <td style={{ whiteSpace: "nowrap", color: "var(--muted)" }}>{shortDate(row.date)}</td>
                          <td style={{ fontFamily: "monospace", fontWeight: 560 }}>{row.voucherNo}</td>
                          <td>
                            <span className={styles.pill} data-tone={row.isReversal ? "critical" : row.voucherType === "Sale" ? "positive" : undefined}>
                              {row.voucherType}{row.isReversal ? " (Rev)" : ""}
                            </span>
                          </td>
                          <td>{row.partyName}</td>
                          <td>
                            <div style={{ fontWeight: 550 }}>{row.itemName}</div>
                            {row.narration && <div className={styles.fieldHint}>{row.narration}</div>}
                          </td>
                          <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{row.debitQty > 0 ? `${row.debitQty} ${row.unit}` : "—"}</td>
                          <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{row.creditQty > 0 ? `${row.creditQty} ${row.unit}` : "—"}</td>
                          <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{money(row.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          )}

          {/* GST SUMMARY & HSN TABLES */}
          {tab === "gst" && (
            <div className={styles.sectionStack}>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button type="button" data-shortcut="exportCsv" onClick={handleExportCsv} className={styles.primaryButton}>
                  <Download size={15} aria-hidden="true" />
                  Export HSN CSV
                </button>
              </div>

              <div className={styles.threeCol}>
                <article className={styles.subCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>Output GST (Sales)</h3>
                  </div>
                  <div className={styles.panelBody} style={{ display: "grid", gap: 6, fontSize: "0.88rem" }}>
                    <div className={styles.detailRow}><span>Taxable sales</span><span className={styles.detailVal}>{money(data.gstSummary.outputTax.taxableValue)}</span></div>
                    <div className={styles.detailRow}><span>CGST</span><span className={styles.detailVal}>{money(data.gstSummary.outputTax.cgst)}</span></div>
                    <div className={styles.detailRow}><span>SGST</span><span className={styles.detailVal}>{money(data.gstSummary.outputTax.sgst)}</span></div>
                    <div className={styles.detailRow}><span>IGST</span><span className={styles.detailVal}>{money(data.gstSummary.outputTax.igst)}</span></div>
                    <div className={styles.detailRow}><span>Cess</span><span className={styles.detailVal}>{money(data.gstSummary.outputTax.cess)}</span></div>
                    <div className={styles.detailRow} style={{ borderTop: "1px solid var(--line)", paddingTop: 8, fontWeight: 600 }}>
                      <span>Total output tax</span>
                      <span className={styles.detailVal}>{money(data.gstSummary.outputTax.totalTax)}</span>
                    </div>
                  </div>
                </article>

                <article className={styles.subCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>Eligible ITC (Books)</h3>
                  </div>
                  <div className={styles.panelBody} style={{ display: "grid", gap: 6, fontSize: "0.88rem" }}>
                    <div className={styles.detailRow}><span>B2B taxable</span><span className={styles.detailVal}>{money(data.gstSummary.eligibleItc.taxableValue)}</span></div>
                    <div className={styles.detailRow}><span>CGST</span><span className={styles.detailVal}>{money(data.gstSummary.eligibleItc.cgst)}</span></div>
                    <div className={styles.detailRow}><span>SGST</span><span className={styles.detailVal}>{money(data.gstSummary.eligibleItc.sgst)}</span></div>
                    <div className={styles.detailRow}><span>IGST</span><span className={styles.detailVal}>{money(data.gstSummary.eligibleItc.igst)}</span></div>
                    <div className={styles.detailRow}><span>Cess</span><span className={styles.detailVal}>{money(data.gstSummary.eligibleItc.cess)}</span></div>
                    <div className={styles.detailRow} style={{ borderTop: "1px solid var(--line)", paddingTop: 8, fontWeight: 600 }}>
                      <span>Total eligible ITC</span>
                      <span className={styles.detailVal} style={{ color: "var(--brand)" }}>{money(data.gstSummary.eligibleItc.totalTax)}</span>
                    </div>
                  </div>
                </article>

                <article className={styles.subCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>Net GST position</h3>
                  </div>
                  <div className={styles.panelBody} style={{ display: "grid", gap: 6, fontSize: "0.88rem" }}>
                    <div className={styles.detailRow}><span>CGST net</span><span className={styles.detailVal}>{money(data.gstSummary.netGst.cgst)}</span></div>
                    <div className={styles.detailRow}><span>SGST net</span><span className={styles.detailVal}>{money(data.gstSummary.netGst.sgst)}</span></div>
                    <div className={styles.detailRow}><span>IGST net</span><span className={styles.detailVal}>{money(data.gstSummary.netGst.igst)}</span></div>
                    <div className={styles.detailRow}><span>Cess net</span><span className={styles.detailVal}>{money(data.gstSummary.netGst.cess)}</span></div>
                    <div className={styles.summaryTotalCard} style={{ marginTop: 8 }}>
                      <span style={{ fontSize: "0.76rem", opacity: 0.85 }}>
                        {data.gstSummary.netGst.total >= 0 ? "Net GST payable" : "Excess ITC available"}
                      </span>
                      <strong style={{ fontSize: "1.45rem", fontVariantNumeric: "tabular-nums" }}>
                        {money(Math.abs(data.gstSummary.netGst.total))}
                      </strong>
                    </div>
                  </div>
                </article>
              </div>

              <div className={styles.adaptiveGrid}>
                <div className={styles.tableCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>HSN / SAC summary — Sales</h3>
                  </div>
                  {data.hsnSummary.sales.length === 0 ? (
                    <div className={styles.emptyCard} style={{ border: 0 }}>No sales HSN data</div>
                  ) : (
                    <div className={styles.resultsTableWrap}>
                      <table className={styles.resultsTable}>
                        <thead>
                          <tr>
                            <th>HSN/SAC</th>
                            <th style={{ textAlign: "right" }}>Rate</th>
                            <th style={{ textAlign: "right" }}>Taxable</th>
                            <th style={{ textAlign: "right" }}>Tax</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.hsnSummary.sales.map((h, i) => (
                            <tr key={i}>
                              <td style={{ fontFamily: "monospace" }}>{h.hsnCode}</td>
                              <td style={{ textAlign: "right" }}>{h.gstRate}%</td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(h.taxableAmount)}</td>
                              <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{money(h.totalTax)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className={styles.tableCard}>
                  <div className={styles.panelHeader}>
                    <h3 className={styles.panelTitle}>HSN / SAC summary — Purchases</h3>
                  </div>
                  {data.hsnSummary.purchases.length === 0 ? (
                    <div className={styles.emptyCard} style={{ border: 0 }}>No purchase HSN data</div>
                  ) : (
                    <div className={styles.resultsTableWrap}>
                      <table className={styles.resultsTable}>
                        <thead>
                          <tr>
                            <th>HSN/SAC</th>
                            <th style={{ textAlign: "right" }}>Rate</th>
                            <th style={{ textAlign: "right" }}>Taxable</th>
                            <th style={{ textAlign: "right" }}>Tax</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.hsnSummary.purchases.map((h, i) => (
                            <tr key={i}>
                              <td style={{ fontFamily: "monospace" }}>{h.hsnCode}</td>
                              <td style={{ textAlign: "right" }}>{h.gstRate}%</td>
                              <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(h.taxableAmount)}</td>
                              <td style={{ textAlign: "right", fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{money(h.totalTax)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* GSTR-2B RECONCILIATION */}
          {tab === "gstr2b" && (
            <Gstr2bReconciler
              email={email}
              initialPeriod={fromDate.slice(0, 7)}
              onBillRecorded={() => loadBooks()}
            />
          )}
        </>
      ) : null}

      {docVoucherNo && email && (
        <DocumentModal
          open={Boolean(docVoucherNo)}
          onClose={() => setDocVoucherNo(null)}
          voucherNo={docVoucherNo}
          email={email}
        />
      )}
    </div>
  );
}
