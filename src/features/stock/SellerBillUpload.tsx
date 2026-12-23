"use client";

import { useRef, useState } from "react";
import axios from "axios";
import { FileUp, Loader2, Sparkles, CheckCircle2, ExternalLink } from "lucide-react";
import PersistentErrorPanel from "@/src/components/ui/PersistentErrorPanel";
import type { ExplainedIssue } from "@/src/utils/errorExplainer";
import type { NormalizedSellerBill } from "@/src/lib/gst/billParser";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface SellerBillUploadProps {
  email: string;
  onParsed: (result: {
    parsed: NormalizedSellerBill;
    fileName: string;
    model: string;
  }) => void;
}

const ACCEPTED_TYPES = ".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp";

export default function SellerBillUpload({ email, onParsed }: SellerBillUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<ExplainedIssue | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setLastSummary(null);

    if (file.size > 5 * 1024 * 1024) {
      setError({
        title: "File too large",
        explanation: `"${file.name}" is larger than the 5 MB upload limit.`,
        suggestedFix: "Compress the PDF or take a lower-resolution photo under 5 MB and try again.",
        severity: "error",
      });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("email", email);
      formData.append("file", file);

      const res = await axios.post<{
        success: boolean;
        model: string;
        fileName: string;
        parsed: NormalizedSellerBill;
      }>("/api/stock/parse-bill", formData);

      const { parsed, model, fileName } = res.data;
      const matchedCount = parsed.items.filter((i) => i.matchedProduct).length;

      setLastSummary(
        `Scanned "${fileName}" with ${model} — ${parsed.items.length} item(s) extracted (${matchedCount} auto-matched). Review fields below before saving.`
      );
      onParsed({ parsed, fileName, model });
    } catch (err: unknown) {
      const data = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string; errorCode?: string } | undefined)
        : undefined;
      const code = data?.errorCode || "";
      const suggestedFix =
        code === "GEMINI_KEY_MISSING"
          ? "Add GEMINI_API_KEY (free key from Google AI Studio: https://aistudio.google.com/apikey) to your .env file and restart the dev server."
          : code === "GEMINI_MODEL_NOT_FOUND"
            ? "Update GEMINI_MODEL=gemini-3.5-flash-lite in your .env file (or remove GEMINI_MODEL to use the default) and restart the dev server."
            : code === "GEMINI_RATE_LIMIT"
              ? "Wait ~60 seconds for the free-tier quota window to reset, then upload the bill again."
              : code === "GEMINI_REJECTED"
                ? "Double-check your GEMINI_API_KEY and verify the file is a valid, uncorrupted PDF or image."
                : "Check the file clarity or enter the purchase details manually below.";

      setError({
        code: code || undefined,
        title: "Could not scan seller bill",
        explanation: data?.error || "Failed to extract fields from this file.",
        suggestedFix,
        severity: "error",
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className={styles.fieldGroup} style={{ gap: 10 }}>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f && !uploading) handleFile(f);
        }}
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          padding: "14px 16px",
          borderRadius: 14,
          border: `1.5px dashed ${dragging ? "var(--brand)" : "var(--line)"}`,
          background: dragging ? "var(--accent)" : "var(--wash)",
          transition: "background-color 140ms ease, border-color 140ms ease",
        }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, maxWidth: 620 }}>
          <span className={styles.iconTileSmall} style={{ flexShrink: 0, marginTop: 2 }}>
            {uploading ? (
              <Loader2 size={16} className="animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles size={16} aria-hidden="true" />
            )}
          </span>
          <div>
            <p style={{ fontWeight: 600, fontSize: "0.9rem", color: "var(--ink)" }}>
              {uploading
                ? "Scanning seller bill with Gemini Flash…"
                : "Auto-fill from seller purchase bill (Gemini Flash)"}
            </p>
            <p className={styles.fieldHint} style={{ marginTop: 2 }}>
              Drop a valid PDF, JPG, PNG, or WebP invoice (max 5 MB). Solicio extracts supplier GSTIN, invoice number, HSN, quantities, rates & GST for your review—nothing is saved automatically.
            </p>
          </div>
        </div>

        <div className={styles.buttonRow}>
          <a
            href="/sample-seller-bill.html"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.quietButton}
            style={{ textDecoration: "none", fontSize: "0.8rem" }}
          >
            <ExternalLink size={14} aria-hidden="true" />
            Sample bill
          </a>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED_TYPES}
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={uploading || !email}
            onClick={() => inputRef.current?.click()}
            className={styles.primaryButton}
          >
            {uploading ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                Scanning…
              </>
            ) : (
              <>
                <FileUp size={15} aria-hidden="true" />
                Upload bill
              </>
            )}
          </button>
        </div>
      </div>

      {lastSummary && (
        <div className={styles.noticeCard} data-tone="positive" role="status">
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.84rem", fontWeight: 540 }}>
            <CheckCircle2 size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>{lastSummary}</span>
          </div>
        </div>
      )}

      {error && (
        <PersistentErrorPanel
          issues={[error]}
          onDismiss={() => setError(null)}
        />
      )}
    </div>
  );
}
