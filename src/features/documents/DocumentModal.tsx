"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Ban,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileCheck2,
  Printer,
  SlidersHorizontal,
  Truck,
  X,
} from "lucide-react";
import PrintableDocument, { type PrintableDocData } from "./PrintableDocument";
import PrintSettingsPanel from "./PrintSettingsPanel";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import {
  DEFAULT_PRINT_SETTINGS,
  getPageCssForPaperSize,
  normalizePrintSettings,
  type PrintSettings,
} from "@/src/utils/printSettings";
import {
  explainApiError,
  explainNicIssue,
  type ExplainedIssue,
  type RawValidationIssue,
} from "@/src/utils/errorExplainer";
import styles from "@/src/features/dashboard/Dashboard.module.css";
import marketing from "@/src/components/home/Homepage.module.css";

interface DocumentModalProps {
  open: boolean;
  onClose: () => void;
  voucherNo: string;
  email: string;
}

export default function DocumentModal({
  open,
  onClose,
  voucherNo,
  email,
}: DocumentModalProps) {
  const [docData, setDocData] = useState<(PrintableDocData & { type: "Invoice" | "Bill" }) | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const [generating, setGenerating] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState("2");
  const [cancelRemarks, setCancelRemarks] = useState("");
  const [issues, setIssues] = useState<ExplainedIssue[]>([]);
  const [panelHeading, setPanelHeading] = useState<string | undefined>(undefined);

  const [showJson, setShowJson] = useState(false);
  const [jsonPayload, setJsonPayload] = useState<Record<string, unknown> | null>(null);
  const [loadingJson, setLoadingJson] = useState(false);

  const [showPrintConfig, setShowPrintConfig] = useState(false);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(DEFAULT_PRINT_SETTINGS);
  const [theme, setTheme] = useState<string | null>(null);

  // E-Way Bill (Sandbox) state
  const [showEwbForm, setShowEwbForm] = useState(false);
  const [ewbBusy, setEwbBusy] = useState(false);
  const [ewbMode, setEwbMode] = useState<"1" | "2" | "3" | "4">("1");
  const [ewbDistance, setEwbDistance] = useState("150");
  const [ewbVehicleNo, setEwbVehicleNo] = useState("");
  const [ewbVehicleType, setEwbVehicleType] = useState<"R" | "O">("R");
  const [ewbTransDocNo, setEwbTransDocNo] = useState("");
  const [ewbTransporterId, setEwbTransporterId] = useState("");
  const [ewbTransporterName, setEwbTransporterName] = useState("");

  // Sync light/dark theme from dashboard root so CSS variables resolve inside the body portal
  useEffect(() => {
    if (!open) return;
    const root = document.getElementById("solicio-dashboard") || document.querySelector("[data-solicio-theme-root]");
    const readTheme = () => setTheme(root?.getAttribute("data-theme") || null);
    readTheme();
    if (!root) return;
    const observer = new MutationObserver(readTheme);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, [open]);

  const requestKey = `${email}:${voucherNo}`;
  const loading = open && Boolean(voucherNo) && Boolean(email) && loadedKey !== requestKey;

  useEffect(() => {
    if (!open || !voucherNo || !email) return;
    const controller = new AbortController();
    Promise.all([
      axios.get("/api/document", { params: { email, voucherNo }, signal: controller.signal }),
      axios.get("/api/company-profile", { params: { email }, signal: controller.signal }),
    ])
      .then(([docRes, profRes]) => {
        setDocData(docRes.data);
        setPrintSettings(normalizePrintSettings(profRes.data?.printSettings));
        setIssues([]);
        setPanelHeading(undefined);
        setShowJson(false);
        setShowCancelForm(false);
        setShowEwbForm(false);
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        console.error("Failed to fetch document:", err);
        setDocData(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedKey(requestKey);
      });
    return () => controller.abort();
  }, [open, voucherNo, email, requestKey]);

  // Lock background scroll while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const isSaleInvoice = docData?.type === "Invoice";
  const irnStatus = docData?.eInvoice?.status || "NOT_APPLICABLE";
  const ewbStatus = docData?.eWayBill?.status || "NOT_GENERATED";
  const ewbRecommended = isSaleInvoice && Number(docData?.total || 0) > 50_000;

  const handleGenerateEwb = async () => {
    setEwbBusy(true);
    setIssues([]);
    setPanelHeading(undefined);
    try {
      const res = await axios.post("/api/einvoice/eway-bill", {
        email,
        voucherNo,
        transMode: ewbMode,
        distanceKm: Number(ewbDistance || 0),
        vehicleNo: ewbVehicleNo,
        vehicleType: ewbVehicleType,
        transDocNo: ewbTransDocNo,
        transporterId: ewbTransporterId,
        transporterName: ewbTransporterName,
      });
      if (res.data?.document) setDocData(res.data.document);
      setShowEwbForm(false);
      toast.success("Sandbox E-Way Bill generated!");
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as {
            error?: string;
            issues?: Array<{ field: string; message: string }>;
          } | undefined)
        : undefined;
      if (data?.issues?.length) {
        setIssues(
          data.issues.map((i) => ({
            code: i.field.toUpperCase(),
            field: i.field,
            title: `E-Way Bill: ${i.field}`,
            explanation: i.message,
            suggestedFix: "Correct the transport detail and click Generate Sandbox E-Way Bill again.",
            severity: "error" as const,
          }))
        );
        setPanelHeading("E-Way Bill details need attention");
      } else {
        setIssues([
          explainApiError({
            message: data?.error,
            status: axios.isAxiosError(err) ? err.response?.status : undefined,
            context: "generating E-Way Bill",
          }),
        ]);
      }
    } finally {
      setEwbBusy(false);
    }
  };

  const handleCancelEwb = async () => {
    setEwbBusy(true);
    setIssues([]);
    try {
      const res = await axios.delete("/api/einvoice/eway-bill", {
        data: { email, voucherNo, reason: "Cancelled from invoice preview" },
      });
      if (res.data?.document) setDocData(res.data.document);
      toast.success("Sandbox E-Way Bill cancelled");
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)
        : undefined;
      setIssues([
        explainApiError({
          message: data?.error,
          status: axios.isAxiosError(err) ? err.response?.status : undefined,
          context: "cancelling E-Way Bill",
        }),
      ]);
    } finally {
      setEwbBusy(false);
    }
  };

  const handlePrint = () => {
    // Inject dynamic @page rule matching selected paper size (A4 / A5 / 80mm thermal)
    const styleEl = document.createElement("style");
    styleEl.setAttribute("data-solicio-page-size", "true");
    styleEl.textContent = `@media print { ${getPageCssForPaperSize(printSettings.paperSize)} }`;
    document.head.appendChild(styleEl);

    document.body.classList.add("solicio-printing");
    const cleanup = () => {
      document.body.classList.remove("solicio-printing");
      styleEl.remove();
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
    // Safety cleanup for browsers that don't fire afterprint reliably
    setTimeout(cleanup, 1000);
  };

  const handleLoadJson = async () => {
    if (showJson) {
      setShowJson(false);
      return;
    }
    setLoadingJson(true);
    try {
      const res = await axios.get("/api/einvoice/schema", {
        params: { email, voucherNo },
      });
      setJsonPayload(res.data.schema || null);
      const rawIssues: RawValidationIssue[] = res.data.issues || [];
      setIssues(rawIssues.map(explainNicIssue));
      setPanelHeading(
        rawIssues.length > 0
          ? "Fix these details before generating the GST e-Invoice"
          : undefined
      );
      setShowJson(true);
    } catch (err: unknown) {
      const status = axios.isAxiosError(err) ? err.response?.status : undefined;
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setIssues([explainApiError({ message, status, context: "loading IRP JSON" })]);
      setPanelHeading("Could not load e-Invoice JSON v1.1");
    } finally {
      setLoadingJson(false);
    }
  };

  const handleDownloadJson = () => {
    if (!jsonPayload) return;
    const blob = new Blob([JSON.stringify(jsonPayload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `einvoice-v1.1-${voucherNo}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    if (!jsonPayload) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(jsonPayload, null, 2));
      toast.success("IRP JSON copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  const handleGenerateIrn = async () => {
    setGenerating(true);
    setIssues([]);
    setPanelHeading(undefined);
    try {
      const res = await axios.post("/api/einvoice/generate", { email, voucherNo });
      if (res.data?.document) {
        setDocData(res.data.document);
      }
      toast.success(
        res.data?.duplicate
          ? "IRN already exists for this invoice (code 2150)."
          : "Sandbox IRN & QR code generated!"
      );
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as {
          error?: string;
          errorCode?: string;
          issues?: RawValidationIssue[];
          schema?: Record<string, unknown>;
        } | undefined;
        if (data?.issues?.length) {
          setIssues(data.issues.map(explainNicIssue));
          setPanelHeading("e-Invoice blocked — fix these required GST portal fields");
          if (data.schema) setJsonPayload(data.schema);
        } else {
          setIssues([
            explainApiError({
              message: data?.error,
              status: err.response?.status,
              errorCode: data?.errorCode,
              context: "generating e-Invoice",
            }),
          ]);
          setPanelHeading("Could not generate e-Invoice");
        }
      } else {
        setIssues([explainApiError({ context: "generating e-Invoice" })]);
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleCancelIrn = async () => {
    setCancelling(true);
    setIssues([]);
    try {
      const res = await axios.post("/api/einvoice/cancel", {
        email,
        voucherNo,
        reasonCode: cancelReason,
        remarks: cancelRemarks,
      });
      if (res.data?.document) {
        setDocData(res.data.document);
      }
      setShowCancelForm(false);
      toast.success("Sandbox IRN cancelled");
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string; errorCode?: string } | undefined)
        : undefined;
      setIssues([
        explainApiError({
          message: data?.error,
          status: axios.isAxiosError(err) ? err.response?.status : undefined,
          errorCode: data?.errorCode,
          context: "cancelling IRN",
        }),
      ]);
      setPanelHeading("IRN cancellation could not be completed");
    } finally {
      setCancelling(false);
    }
  };

  return createPortal(
    <div
      data-solicio-print-portal="true"
      data-theme={theme || undefined}
      className={`${marketing.home} ${styles.modalBackdrop}`}
      style={{
        minHeight: 0,
        background: "color-mix(in srgb, #101b14 68%, transparent)",
        ["--risk" as string]: "light-dark(#8b3540, #f2b6c0)",
        ["--risk-bg" as string]: "light-dark(#f9e7ea, #4a2c34)",
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-modal-title"
    >
      <div
        data-print-card="true"
        className={styles.modalCardWide}
        style={{ maxWidth: 940 }}
      >
        <div data-no-print="true" className={styles.modalHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile} data-tone="positive">
              <CheckCircle2 size={20} aria-hidden="true" />
            </span>
            <div>
              <h3 id="document-modal-title" className={styles.panelTitle}>
                {isSaleInvoice ? "Sales invoice" : "Purchase bill"}
              </h3>
              <p className={styles.panelSubtitle}>Voucher {voucherNo}</p>
            </div>
          </div>

          <div className={styles.buttonRow}>
            <a
              href={`/${isSaleInvoice ? "invoice" : "bill"}/${encodeURIComponent(voucherNo)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.quietButton}
              style={{ textDecoration: "none" }}
            >
              <ExternalLink size={15} aria-hidden="true" />
              Open page
            </a>
            <button
              type="button"
              onClick={() => setShowPrintConfig((v) => !v)}
              className={styles.quietButton}
              aria-expanded={showPrintConfig}
            >
              <SlidersHorizontal size={15} aria-hidden="true" />
              {showPrintConfig ? "Hide config" : "Configure"}
            </button>
            <button type="button" onClick={handlePrint} className={styles.primaryButton}>
              <Printer size={16} aria-hidden="true" />
              Print / PDF
            </button>
            <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div data-print-body="true" className={styles.modalBody}>
          {/* Live Tally-style Print Configuration Panel */}
          {showPrintConfig && (
            <div data-no-print="true">
              <PrintSettingsPanel
                email={email}
                value={printSettings}
                onChange={setPrintSettings}
                compact
                onSaved={(saved) => setPrintSettings(saved)}
              />
            </div>
          )}
          {/* Persistent Explained Error / Validation Panel */}
          {issues.length > 0 && (
            <div data-no-print="true">
              <PersistentErrorPanel
                heading={panelHeading}
                issues={issues}
                onDismiss={() => {
                  setIssues([]);
                  setPanelHeading(undefined);
                }}
              />
            </div>
          )}

          {/* IRP JSON v1.1 Preview Drawer */}
          {showJson && jsonPayload && (
            <div data-no-print="true" className={styles.fieldGroup} style={{ gap: 10 }}>
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                <h4 className={styles.fieldGroupTitle} style={{ margin: 0 }}>
                  Official NIC e-Invoice Schema v1.1 JSON
                </h4>
                <div className={styles.buttonRow}>
                  <button type="button" onClick={handleCopyJson} className={styles.quietButton} style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.78rem" }}>
                    <Copy size={13} aria-hidden="true" />
                    Copy
                  </button>
                  <button type="button" onClick={handleDownloadJson} className={styles.quietButton} style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.78rem" }}>
                    <Download size={13} aria-hidden="true" />
                    Download .json
                  </button>
                </div>
              </div>
              <pre
                style={{
                  maxHeight: 240,
                  overflow: "auto",
                  padding: 12,
                  borderRadius: 10,
                  border: "1px solid var(--line)",
                  background: "var(--paper)",
                  color: "var(--ink)",
                  fontSize: "0.74rem",
                  lineHeight: 1.45,
                }}
              >
                {JSON.stringify(jsonPayload, null, 2)}
              </pre>
            </div>
          )}

          {/* Inline 24h Cancel Form */}
          {showCancelForm && (
            <div data-no-print="true" className={styles.fieldGroup}>
              <h4 className={styles.fieldGroupTitle}>Cancel IRN (allowed within 24 hours of acknowledgement)</h4>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Reason code</span>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className={styles.select}
                  >
                    <option value="1">1 — Duplicate</option>
                    <option value="2">2 — Data entry mistake</option>
                    <option value="3">3 — Order cancelled</option>
                    <option value="4">4 — Others</option>
                  </select>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Remarks</span>
                  <input
                    value={cancelRemarks}
                    onChange={(e) => setCancelRemarks(e.target.value)}
                    placeholder="Optional note"
                    className={styles.input}
                  />
                </label>
              </div>
              <div className={styles.buttonRow} style={{ justifyContent: "flex-end" }}>
                <button type="button" onClick={() => setShowCancelForm(false)} className={styles.quietButton}>
                  Keep IRN
                </button>
                <button type="button" disabled={cancelling} onClick={handleCancelIrn} className={styles.dangerButton}>
                  {cancelling ? "Cancelling…" : "Confirm cancel IRN"}
                </button>
              </div>
            </div>
          )}

          {/* E-Way Bill (Sandbox) Form */}
          {showEwbForm && (
            <div data-no-print="true" className={styles.fieldGroup} style={{ gap: 10 }}>
              <p className={styles.fieldLabel}>
                Generate E-Way Bill — Sandbox Simulator {ewbRecommended ? "(Recommended: invoice > ₹50,000)" : ""}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Transport Mode</span>
                  <select value={ewbMode} onChange={(e) => setEwbMode(e.target.value as "1" | "2" | "3" | "4")} className={styles.select}>
                    <option value="1">1 — Road</option>
                    <option value="2">2 — Rail</option>
                    <option value="3">3 — Air</option>
                    <option value="4">4 — Ship</option>
                  </select>
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Distance (km)</span>
                  <input type="number" min={1} max={4000} value={ewbDistance} onChange={(e) => setEwbDistance(e.target.value)} className={styles.input} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Vehicle Type</span>
                  <select value={ewbVehicleType} onChange={(e) => setEwbVehicleType(e.target.value as "R" | "O")} className={styles.select}>
                    <option value="R">Regular (200 km/day)</option>
                    <option value="O">ODC (20 km/day)</option>
                  </select>
                </label>
                {ewbMode === "1" ? (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Vehicle No</span>
                    <input value={ewbVehicleNo} onChange={(e) => setEwbVehicleNo(e.target.value)} placeholder="MH12AB1234" className={styles.input} />
                  </label>
                ) : (
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>LR / AWB / Doc No</span>
                    <input value={ewbTransDocNo} onChange={(e) => setEwbTransDocNo(e.target.value)} placeholder="LR-12345" className={styles.input} />
                  </label>
                )}
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Transporter GSTIN (optional)</span>
                  <input value={ewbTransporterId} onChange={(e) => setEwbTransporterId(e.target.value)} placeholder="27AAPFU0939F1ZV" className={styles.input} />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Transporter Name (optional)</span>
                  <input value={ewbTransporterName} onChange={(e) => setEwbTransporterName(e.target.value)} placeholder="ABC Logistics" className={styles.input} />
                </label>
              </div>
              <div className={styles.buttonRow}>
                <button type="button" onClick={() => setShowEwbForm(false)} className={styles.quietButton}>
                  Cancel
                </button>
                <button type="button" disabled={ewbBusy} onClick={handleGenerateEwb} className={styles.primaryButton}>
                  <Truck size={15} aria-hidden="true" />
                  {ewbBusy ? "Generating…" : "Generate Sandbox E-Way Bill"}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className={styles.loadingBox} style={{ border: 0 }} role="status">
              <span className={styles.spinner} aria-hidden="true" />
              <span>Loading document…</span>
            </div>
          ) : docData ? (
            <div style={{ background: "#fff", color: "#0f172a", borderRadius: 10 }}>
              <PrintableDocument type={docData.type} doc={docData} printSettings={printSettings} />
            </div>
          ) : (
            <div className={styles.errorBanner} role="alert">
              Document not found. Please check the ledger.
            </div>
          )}
        </div>

        <div data-no-print="true" className={styles.modalFooter} style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
          <div className={styles.buttonRow}>
            {isSaleInvoice && (
              <>
                <button
                  type="button"
                  onClick={handleLoadJson}
                  disabled={loadingJson}
                  className={styles.quietButton}
                >
                  <Code2 size={15} aria-hidden="true" />
                  {loadingJson ? "Loading…" : showJson ? "Hide IRP JSON" : "IRP JSON v1.1"}
                </button>

                {irnStatus !== "GENERATED" && irnStatus !== "CANCELLED" && (
                  <button
                    type="button"
                    onClick={handleGenerateIrn}
                    disabled={generating}
                    className={styles.primaryButton}
                  >
                    <FileCheck2 size={15} aria-hidden="true" />
                    {generating ? "Generating…" : "Generate e-Invoice (Sandbox)"}
                  </button>
                )}

                {irnStatus === "GENERATED" && (
                  <button
                    type="button"
                    onClick={() => setShowCancelForm((v) => !v)}
                    className={styles.dangerButton}
                  >
                    <Ban size={15} aria-hidden="true" />
                    Cancel IRN (24h)
                  </button>
                )}

                {irnStatus !== "CANCELLED" && ewbStatus !== "GENERATED" && (
                  <button
                    type="button"
                    onClick={() => setShowEwbForm((v) => !v)}
                    className={ewbRecommended ? styles.primaryButton : styles.quietButton}
                  >
                    <Truck size={15} aria-hidden="true" />
                    {showEwbForm ? "Hide E-Way Bill" : ewbRecommended ? "E-Way Bill (>₹50k)" : "E-Way Bill"}
                  </button>
                )}

                {ewbStatus === "GENERATED" && (
                  <button
                    type="button"
                    disabled={ewbBusy}
                    onClick={handleCancelEwb}
                    className={styles.dangerButton}
                  >
                    <Ban size={15} aria-hidden="true" />
                    Cancel EWB
                  </button>
                )}
              </>
            )}
          </div>

          <button type="button" onClick={onClose} className={styles.quietButton}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
