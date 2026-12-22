"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
  Ban,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCheck2,
  Printer,
  X,
} from "lucide-react";
import PrintableDocument, { type PrintableDocData } from "./PrintableDocument";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import {
  explainApiError,
  explainNicIssue,
  type ExplainedIssue,
  type RawValidationIssue,
} from "@/src/utils/errorExplainer";
import styles from "@/src/features/dashboard/Dashboard.module.css";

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

  const requestKey = `${email}:${voucherNo}`;
  const loading = open && Boolean(voucherNo) && Boolean(email) && loadedKey !== requestKey;

  useEffect(() => {
    if (!open || !voucherNo || !email) return;
    const controller = new AbortController();
    axios
      .get("/api/document", { params: { email, voucherNo }, signal: controller.signal })
      .then((res) => {
        setDocData(res.data);
        setIssues([]);
        setPanelHeading(undefined);
        setShowJson(false);
        setShowCancelForm(false);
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

  if (!open) return null;

  const isSaleInvoice = docData?.type === "Invoice";
  const irnStatus = docData?.eInvoice?.status || "NOT_APPLICABLE";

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
          setPanelHeading(
            "e-Invoice blocked — fix these required GST portal fields"
          );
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

  return (
    <div
      className={`${styles.modalBackdrop} print:static print:bg-transparent print:p-0`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-modal-title"
    >
      <div
        className={`${styles.modalCardWide} print:max-w-none print:max-h-none print:border-0 print:rounded-none`}
        style={{ maxWidth: 920 }}
      >
        <div className={`${styles.modalHeader} print:hidden`}>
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
            <button type="button" onClick={() => window.print()} className={styles.primaryButton}>
              <Printer size={16} aria-hidden="true" />
              Print
            </button>
            <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className={`${styles.modalBody} print:p-0 print:overflow-visible`} style={{ display: "grid", gap: 14 }}>
          {/* Persistent Explained Error / Validation Panel */}
          {issues.length > 0 && (
            <div className="print:hidden">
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
            <div className={`${styles.fieldGroup} print:hidden`} style={{ gap: 10 }}>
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
            <div className={`${styles.fieldGroup} print:hidden`}>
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

          {loading ? (
            <div className={styles.loadingBox} style={{ border: 0 }} role="status">
              <span className={styles.spinner} aria-hidden="true" />
              <span>Loading document…</span>
            </div>
          ) : docData ? (
            <div style={{ background: "#fff", color: "#192820", borderRadius: 12, overflow: "hidden" }}>
              <PrintableDocument type={docData.type} doc={docData} />
            </div>
          ) : (
            <div className={styles.errorBanner} role="alert">
              Document not found. Please check the ledger.
            </div>
          )}
        </div>

        <div className={`${styles.modalFooter} print:hidden`} style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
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
              </>
            )}
          </div>

          <button type="button" onClick={onClose} className={styles.quietButton}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
