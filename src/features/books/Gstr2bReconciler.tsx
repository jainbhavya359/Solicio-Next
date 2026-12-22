"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import {
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  CloudDownload,
  Download,
  FileJson,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import Purchase from "@/src/features/stock/Purchase";
import type { TransactionPrefill } from "@/src/features/stock/TransactionBuilder";
import { escapeCsvCell } from "@/src/utils/books";
import type {
  Gstr2bDecisionStatus,
  Gstr2bReconRow,
  ReconStatus,
} from "@/src/utils/gstr2b";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface Gstr2bReconcilerProps {
  email: string;
  initialPeriod: string; // YYYY-MM
  onBillRecorded?: () => void;
}

interface Gstr2bApiResponse {
  period: string;
  hasSnapshot: boolean;
  targetMonthB2bCount: number;
  snapshotMeta: {
    sourceLabel: string;
    mode: string;
    importedAt: string;
    portalInvoiceCount: number;
  } | null;
  counts: {
    matched: number;
    probableMatch: number;
    mismatched: number;
    missingIn2b: number;
    missingInBooks: number;
    creditDebitNotes: number;
  };
  totals: {
    matchedItc: number;
    atRiskItc: number;
    unclaimedPortalItc: number;
    ineligiblePortalItc: number;
  };
  rows: Gstr2bReconRow[];
  pagination: {
    page: number;
    limit: number;
    totalRows: number;
    totalPages: number;
  };
}

function money(val: number): string {
  return `₹${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function inferGstRate(taxable: number, totalTax: number): number {
  if (!taxable || Math.abs(taxable) <= 0) return 0;
  const pct = (Math.abs(totalTax) / Math.abs(taxable)) * 100;
  const standard = [0, 5, 12, 18, 28];
  return standard.reduce((best, curr) =>
    Math.abs(curr - pct) < Math.abs(best - pct) ? curr : best
  );
}

function statusMeta(status: ReconStatus): {
  label: string;
  tone: "positive" | "warning" | "critical" | undefined;
} {
  switch (status) {
    case "MATCHED":
      return { label: "Matched", tone: "positive" };
    case "PROBABLE_MATCH":
      return { label: "Probable match", tone: "positive" };
    case "MISMATCHED":
      return { label: "Mismatch", tone: "warning" };
    case "MISSING_IN_2B":
      return { label: "Missing in 2B", tone: "critical" };
    case "MISSING_IN_BOOKS":
      return { label: "Missing in Books", tone: "warning" };
  }
}

export default function Gstr2bReconciler({
  email,
  initialPeriod,
  onBillRecorded,
}: Gstr2bReconcilerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [period, setPeriod] = useState(initialPeriod);
  const [statusFilter, setStatusFilter] = useState<"ALL" | ReconStatus>("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [data, setData] = useState<Gstr2bApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [recordPrefill, setRecordPrefill] = useState<TransactionPrefill | null>(null);
  const [recordReloadFlag, setRecordReloadFlag] = useState(false);

  const fetchRecon = useCallback(
    async (signal?: AbortSignal) => {
      if (!email || !period) return;
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get<Gstr2bApiResponse>("/api/books/gstr2b", {
          params: { email, period, page, limit: 50, status: statusFilter, q: search },
          signal,
        });
        if (!signal?.aborted) setData(res.data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        setError("Unable to load GSTR-2B reconciliation for this month.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [email, period, page, statusFilter, search]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchRecon(controller.signal);
    return () => controller.abort();
  }, [fetchRecon]);

  const importPayload = async (body: Record<string, unknown>, label: string) => {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      const res = await axios.post<Gstr2bApiResponse>("/api/books/gstr2b", {
        email,
        period,
        ...body,
      });
      setData(res.data);
      setPage(1);
      setStatusFilter("ALL");
      setShowPasteBox(false);
      setPasteText("");
      setNotice(`Saved GSTR-2B snapshot for ${period} (${res.data.snapshotMeta?.portalInvoiceCount ?? 0} rows). Persisted in MongoDB.`);
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setError(msg || "Could not import GSTR-2B data.");
    } finally {
      setBusy(null);
    }
  };

  const handleFile = async (file: File) => {
    const text = await file.text();
    const ext = file.name.toLowerCase();
    if (ext.endsWith(".csv") || ext.endsWith(".tsv") || ext.endsWith(".txt")) {
      await importPayload({ mode: "UPLOAD_CSV", sourceLabel: file.name, rawContent: text }, "upload");
      return;
    }
    try {
      const rawJson = JSON.parse(text);
      await importPayload({ mode: "UPLOAD_JSON", sourceLabel: file.name, rawJson }, "upload");
    } catch {
      setError("Could not parse JSON file. Upload a valid GSTR-2B .json or .csv/.tsv file.");
    }
  };

  const handleGspSync = async () => {
    setBusy("sync");
    setError(null);
    setNotice(null);
    try {
      const res = await axios.post<Gstr2bApiResponse>("/api/books/gstr2b/sync", {
        email,
        period,
      });
      setData(res.data);
      setPage(1);
      setStatusFilter("ALL");
      setNotice(
        `Synced ${res.data.snapshotMeta?.portalInvoiceCount ?? 0} GSTR-2B records for ${period} (Sandbox GSP simulator — includes sample Credit Note & Ineligible ITC).`
      );
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setError(msg || "GSTR-2B sync failed.");
    } finally {
      setBusy(null);
    }
  };

  const handleDecisionChange = async (row: Gstr2bReconRow, status: Gstr2bDecisionStatus) => {
    // Optimistic update
    setData((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) => (r.key === row.key ? { ...r, decision: status } : r)),
          }
        : prev
    );
    try {
      await axios.patch("/api/books/gstr2b", {
        email,
        period,
        key: row.key,
        status,
      });
    } catch {
      setError("Could not save decision. Please retry.");
      fetchRecon();
    }
  };

  const handleClearSnapshot = async () => {
    setBusy("clear");
    setError(null);
    setNotice(null);
    try {
      await axios.delete("/api/books/gstr2b", { params: { email, period } });
      await fetchRecon();
      setNotice(`Cleared saved GSTR-2B snapshot for ${period}.`);
    } catch {
      setError("Failed to clear snapshot.");
    } finally {
      setBusy(null);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await axios.get<Gstr2bApiResponse>("/api/books/gstr2b", {
        params: { email, period, status: statusFilter, q: search, export: "true" },
      });
      const headers = [
        "Status",
        "Doc Type",
        "Supplier GSTIN",
        "Invoice No",
        "Matched Book Invoice",
        "Supplier Name",
        "Book Date",
        "2B Date",
        "Book Taxable",
        "2B Taxable",
        "Book Tax",
        "2B Tax",
        "Diff",
        "RCM",
        "ITC Available",
        "Cross Period",
        "Decision",
        "Note",
      ];
      const csvRows = res.data.rows.map((r) => [
        r.status,
        r.docType,
        r.supplierGstin,
        r.invoiceNo,
        r.matchedBookInvoiceNo || "",
        r.supplierName,
        r.bookDate,
        r.portalDate,
        r.bookTaxable,
        r.portalTaxable,
        r.bookTax,
        r.portalTax,
        r.taxDiff,
        r.reverseCharge,
        r.itcAvailable,
        r.crossPeriod ? "Yes" : "No",
        r.decision,
        r.note,
      ]);
      const csv = [
        headers.map(escapeCsvCell).join(","),
        ...csvRows.map((r) => r.map(escapeCsvCell).join(",")),
      ].join("\r\n");

      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `gstr2b-reconciliation-${period}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Failed to export reconciliation CSV.");
    }
  };

  const openRecordBill = (row: Gstr2bReconRow) => {
    setRecordPrefill({
      partyGstin: row.supplierGstin,
      date: row.portalDate !== "—" ? row.portalDate : undefined,
      supplyType: "B2B",
      reverseCharge: row.reverseCharge,
      rate: Math.abs(row.portalTaxable),
      gstRate: inferGstRate(row.portalTaxable, row.portalTax),
      notes: `GSTR-2B Ref: ${row.invoiceNo}`,
    });
  };

  return (
    <div className={styles.sectionStack}>
      {/* Controls & Drop Zone */}
      <div
        className={styles.noticeCard}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) handleFile(file);
        }}
        style={{
          borderStyle: isDragging ? "dashed" : undefined,
          borderColor: isDragging ? "var(--brand)" : undefined,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 14, alignItems: "center" }}>
          <div style={{ maxWidth: 660 }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
              <p style={{ fontWeight: 620, fontSize: "0.95rem", color: "var(--ink)" }}>
                GSTR-2B Reconciliation & Persistence
              </p>
              <label className={styles.filterLabel} style={{ gap: 6 }}>
                <span>Return month</span>
                <input
                  type="month"
                  value={period}
                  onChange={(e) => {
                    setPeriod(e.target.value);
                    setPage(1);
                  }}
                  className={styles.filterInput}
                />
              </label>
            </div>
            <p className={styles.fieldHint} style={{ marginTop: 4 }}>
              Drag & drop a <strong>.json</strong>, <strong>.csv</strong>, or <strong>.tsv</strong> file here (supports official <code>docdata.b2b</code> + <code>cdnr</code> credit/debit notes, fuzzy invoice matching, and <strong>±1 month cross-period</strong> checks across <strong>{data?.targetMonthB2bCount ?? 0}</strong> B2B bills).
            </p>
          </div>

          <div className={styles.buttonRow}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,.tsv,.txt,application/json,text/csv"
              style={{ display: "none" }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFile(file);
                e.target.value = "";
              }}
            />
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={busy !== null} className={styles.quietButton}>
              <Upload size={15} aria-hidden="true" />
              {busy === "upload" ? "Importing…" : "Upload JSON / CSV"}
            </button>
            <button type="button" onClick={() => setShowPasteBox((v) => !v)} className={styles.quietButton}>
              <ClipboardPaste size={15} aria-hidden="true" />
              Paste from Excel
            </button>
            <button
              type="button"
              onClick={() => importPayload({ mode: "SAMPLE" }, "sample")}
              disabled={busy !== null}
              className={styles.quietButton}
            >
              <Sparkles size={15} aria-hidden="true" />
              {busy === "sample" ? "Loading…" : "Load sample"}
            </button>
            <button
              type="button"
              onClick={handleGspSync}
              disabled={busy !== null}
              className={styles.primaryButton}
            >
              <CloudDownload size={15} aria-hidden="true" />
              {busy === "sync" ? "Syncing…" : "Sync GSTR-2B (Sandbox)"}
            </button>
          </div>
        </div>
      </div>

      {/* Paste from Excel Drawer */}
      {showPasteBox && (
        <div className={styles.panelCard} style={{ gap: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>Paste rows directly from Excel / Google Sheets (TSV or CSV)</p>
            <button type="button" onClick={() => setShowPasteBox(false)} className={styles.iconAction} aria-label="Close paste drawer">
              <X size={16} />
            </button>
          </div>
          <p className={styles.fieldHint}>
            Include headers in the first row, e.g. <code>Supplier GSTIN, Invoice No, Invoice Date, Taxable Value, CGST, SGST, IGST, Cess</code>.
          </p>
          <textarea
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            rows={5}
            placeholder={"Supplier GSTIN\tInvoice No\tInvoice Date\tTaxable Value\tIGST\n27AABCU9603R1ZN\tINV-001\t2026-12-10\t10000\t1800"}
            className={styles.input}
            style={{ fontFamily: "monospace", fontSize: "0.8rem", minHeight: 110 }}
          />
          <div className={styles.buttonRow} style={{ justifyContent: "flex-end" }}>
            <button type="button" onClick={() => setShowPasteBox(false)} className={styles.quietButton}>
              Cancel
            </button>
            <button
              type="button"
              disabled={!pasteText.trim() || busy !== null}
              onClick={() =>
                importPayload(
                  { mode: "PASTE_EXCEL", sourceLabel: `Pasted Excel rows (${period})`, rawContent: pasteText },
                  "paste"
                )
              }
              className={styles.primaryButton}
            >
              {busy === "paste" ? "Importing…" : "Import pasted rows"}
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div className={styles.noticeCard} data-tone="positive" role="status">
          <p style={{ fontSize: "0.86rem", fontWeight: 540 }}>{notice}</p>
        </div>
      )}

      {error && (
        <div className={styles.errorBanner} role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading && !data ? (
        <div className={styles.loadingBox} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Loading saved GSTR-2B reconciliation…</span>
        </div>
      ) : !data?.hasSnapshot ? (
        <div className={styles.emptyCard}>
          <FileJson size={28} style={{ opacity: 0.6 }} aria-hidden="true" />
          <p style={{ fontWeight: 560, marginTop: 6 }}>No GSTR-2B snapshot saved for {period}</p>
          <p className={styles.fieldHint}>
            Upload a JSON/CSV file, paste directly from Excel, or click <strong>Sync GSTR-2B (Sandbox)</strong> to pull a simulated statement and save it to MongoDB.
          </p>
        </div>
      ) : (
        <>
          <div className={styles.kpiGrid}>
            <article className={styles.kpiTile}>
              <p className={styles.kpiLabel}>Matched ({data.counts.matched} exact · {data.counts.probableMatch} fuzzy)</p>
              <p className={styles.kpiValue} style={{ color: "var(--brand)" }}>{data.counts.matched + data.counts.probableMatch}</p>
              <p className={styles.panelSubtitle}>Safe ITC: {money(data.totals.matchedItc)}</p>
            </article>
            <article className={styles.kpiTile}>
              <p className={styles.kpiLabel}>Mismatched</p>
              <p className={styles.kpiValue} style={{ color: "var(--warm-ink)" }}>{data.counts.mismatched}</p>
              <p className={styles.panelSubtitle}>{data.counts.creditDebitNotes} CRN/DBN note(s)</p>
            </article>
            <article className={styles.kpiTile}>
              <p className={styles.kpiLabel}>Missing in 2B</p>
              <p className={styles.kpiValue} style={{ color: "var(--risk)" }}>{data.counts.missingIn2b}</p>
              <p className={styles.panelSubtitle}>ITC at risk: {money(data.totals.atRiskItc)}</p>
            </article>
            <article className={styles.kpiTile}>
              <p className={styles.kpiLabel}>Missing in Books</p>
              <p className={styles.kpiValue}>{data.counts.missingInBooks}</p>
              <p className={styles.panelSubtitle}>
                Unclaimed: {money(data.totals.unclaimedPortalItc)}
                {data.totals.ineligiblePortalItc > 0 ? ` · Ineligible: ${money(data.totals.ineligiblePortalItc)}` : ""}
              </p>
            </article>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
            <div className={styles.tabGroup}>
              {(["ALL", "MATCHED", "PROBABLE_MATCH", "MISMATCHED", "MISSING_IN_2B", "MISSING_IN_BOOKS"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  data-active={statusFilter === st}
                  onClick={() => {
                    setStatusFilter(st);
                    setPage(1);
                  }}
                  className={styles.tabButton}
                >
                  {st === "ALL" ? "All" : statusMeta(st).label}
                </button>
              ))}
            </div>

            <div className={styles.buttonRow}>
              <button type="button" onClick={handleExportCsv} className={styles.quietButton}>
                <Download size={15} aria-hidden="true" />
                Export CSV
              </button>
              <button type="button" onClick={handleClearSnapshot} disabled={busy !== null} className={styles.dangerButton}>
                <Trash2 size={14} aria-hidden="true" />
                Clear month
              </button>
            </div>
          </div>

          <div className={styles.toolbar}>
            <label className={styles.field} style={{ flex: "1 1 260px", maxWidth: 420 }}>
              <span className={styles.fieldLabel} style={{ display: "none" }}>Search reconciliation</span>
              <div style={{ position: "relative" }}>
                <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)" }} />
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search invoice no, GSTIN, or supplier…"
                  className={styles.input}
                  style={{ paddingLeft: 36 }}
                />
              </div>
            </label>

            {data.snapshotMeta && (
              <span className={styles.fieldHint}>
                Saved: <strong>{data.snapshotMeta.sourceLabel}</strong> · {new Date(data.snapshotMeta.importedAt).toLocaleString("en-IN")}
              </span>
            )}
          </div>

          <div className={styles.tableCard}>
            <div className={styles.resultsTableWrap}>
              <table className={styles.resultsTable}>
                <thead>
                  <tr>
                    <th>Status</th>
                    <th>Invoice / GSTIN</th>
                    <th style={{ textAlign: "right" }}>Books Tax</th>
                    <th style={{ textAlign: "right" }}>2B Tax</th>
                    <th style={{ textAlign: "right" }}>Diff</th>
                    <th>Decision / Action</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}>
                        No rows match this filter.
                      </td>
                    </tr>
                  ) : (
                    data.rows.map((row) => {
                      const badge = statusMeta(row.status);
                      return (
                        <tr key={`${row.key}-${row.docType}`}>
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "flex-start" }}>
                              <span className={styles.pill} data-tone={badge.tone}>{badge.label}</span>
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                                {row.docType !== "INV" && (
                                  <span className={styles.pill} data-tone="warning">{row.docType}</span>
                                )}
                                {row.reverseCharge === "Y" && (
                                  <span className={styles.pill} data-tone="warning">RCM</span>
                                )}
                                {row.itcAvailable === "N" && (
                                  <span className={styles.pill} data-tone="critical">Ineligible</span>
                                )}
                                {row.crossPeriod && (
                                  <span className={styles.pill}>±1 Mo</span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <div style={{ fontFamily: "monospace", fontWeight: 600 }}>
                              {row.invoiceNo}
                              {row.matchedBookInvoiceNo && (
                                <span className={styles.fieldHint}> (≈ {row.matchedBookInvoiceNo})</span>
                              )}
                            </div>
                            <div className={styles.fieldHint}>
                              {row.supplierGstin} · {row.supplierName}
                            </div>
                            <div className={styles.fieldHint} style={{ marginTop: 2 }}>{row.note}</div>
                          </td>
                          <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(row.bookTax)}</td>
                          <td style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{money(row.portalTax)}</td>
                          <td
                            style={{
                              textAlign: "right",
                              fontWeight: 600,
                              fontVariantNumeric: "tabular-nums",
                              color: Math.abs(row.taxDiff) > 1 ? "var(--risk)" : "var(--ink)",
                            }}
                          >
                            {money(row.taxDiff)}
                          </td>
                          <td>
                            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 136 }}>
                              <select
                                value={row.decision}
                                onChange={(e) => handleDecisionChange(row, e.target.value as Gstr2bDecisionStatus)}
                                className={styles.select}
                                style={{ minHeight: 32, padding: "4px 8px", fontSize: "0.78rem" }}
                                aria-label={`Decision for ${row.invoiceNo}`}
                              >
                                <option value="NONE">No action</option>
                                <option value="ACCEPTED">Accept ITC</option>
                                <option value="HOLD_ITC">Hold ITC</option>
                                <option value="DISPUTED">Disputed</option>
                              </select>
                              {row.status === "MISSING_IN_BOOKS" && row.docType === "INV" && (
                                <button
                                  type="button"
                                  onClick={() => openRecordBill(row)}
                                  className={styles.quietButton}
                                  style={{ minHeight: 30, padding: "3px 8px", fontSize: "0.76rem" }}
                                >
                                  <PlusCircle size={13} aria-hidden="true" />
                                  Record bill
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {data.pagination.totalPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
              <span className={styles.fieldHint}>
                Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.totalRows} rows)
              </span>
              <div className={styles.buttonRow}>
                <button
                  type="button"
                  disabled={data.pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className={styles.quietButton}
                >
                  <ChevronLeft size={15} />
                  Previous
                </button>
                <button
                  type="button"
                  disabled={data.pagination.page >= data.pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className={styles.quietButton}
                >
                  Next
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* One-Click Pre-Filled Record Missing Bill Modal */}
      {recordPrefill && (
        <div
          className={styles.modalBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Record missing purchase bill"
        >
          <div className={styles.modalCardWide}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.panelTitle}>Record missing purchase bill</h3>
                <p className={styles.panelSubtitle}>Pre-filled from GSTR-2B ({recordPrefill.notes})</p>
              </div>
              <button type="button" onClick={() => setRecordPrefill(null)} className={styles.iconAction} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className={styles.modalBody}>
              <Purchase
                visible={true}
                embedded={true}
                prefill={recordPrefill}
                reload={recordReloadFlag}
                reloadSetter={(val) => {
                  setRecordReloadFlag(val);
                  setRecordPrefill(null);
                  fetchRecon();
                  onBillRecorded?.();
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
