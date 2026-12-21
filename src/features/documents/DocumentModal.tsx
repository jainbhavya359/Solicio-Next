"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { CheckCircle2, Printer, X } from "lucide-react";
import PrintableDocument, { type PrintableDocData } from "./PrintableDocument";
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

  const requestKey = `${email}:${voucherNo}`;
  const loading = open && Boolean(voucherNo) && Boolean(email) && loadedKey !== requestKey;

  useEffect(() => {
    if (!open || !voucherNo || !email) return;
    const controller = new AbortController();
    axios
      .get("/api/document", { params: { email, voucherNo }, signal: controller.signal })
      .then((res) => setDocData(res.data))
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

  return (
    <div
      className={`${styles.modalBackdrop} print:static print:bg-transparent print:p-0`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-modal-title"
    >
      <div
        className={`${styles.modalCardWide} print:max-w-none print:max-h-none print:border-0 print:rounded-none`}
        style={{ maxWidth: 880 }}
      >
        <div className={`${styles.modalHeader} print:hidden`}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile} data-tone="positive">
              <CheckCircle2 size={20} aria-hidden="true" />
            </span>
            <div>
              <h3 id="document-modal-title" className={styles.panelTitle}>
                Transaction recorded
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

        <div className={`${styles.modalBody} print:p-0 print:overflow-visible`}>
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

        <div className={`${styles.modalFooter} print:hidden`}>
          <button type="button" onClick={onClose} className={styles.quietButton}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
