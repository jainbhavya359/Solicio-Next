"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Printer, RotateCcw, Save } from "lucide-react";
import {
  DEFAULT_PRINT_SETTINGS,
  MULTI_COPY_LABELS,
  PAPER_SIZE_OPTIONS,
  TEMPLATE_OPTIONS,
  type PaperSize,
  type PrintSettings,
  type PrintTemplate,
} from "@/src/utils/printSettings";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface ToggleItem {
  key:
    | "showLogo"
    | "showSellerGstin"
    | "showBuyerGstin"
    | "showHsnSummary"
    | "showTaxColumns"
    | "showBankDetails"
    | "showAmountInWords"
    | "showDeclaration"
    | "showSignatory"
    | "showQrCode"
    | "showRemarks";
  label: string;
}

const SECTION_TOGGLES: ToggleItem[] = [
  { key: "showLogo", label: "Company logo" },
  { key: "showSellerGstin", label: "Seller GSTIN" },
  { key: "showBuyerGstin", label: "Buyer / Supplier GSTIN" },
  { key: "showTaxColumns", label: "HSN & GST columns" },
  { key: "showHsnSummary", label: "HSN/SAC tax summary table" },
  { key: "showAmountInWords", label: "Amount in words" },
  { key: "showBankDetails", label: "Bank & UPI details" },
  { key: "showDeclaration", label: "Declaration text" },
  { key: "showSignatory", label: "Authorized signatory" },
  { key: "showQrCode", label: "e-Invoice QR code & IRN" },
  { key: "showRemarks", label: "Remarks / notes" },
];

export default function PrintSettingsPanel({
  email,
  value,
  onChange,
  compact = false,
  onSaved,
}: {
  email: string;
  value: PrintSettings;
  onChange: (next: PrintSettings) => void;
  compact?: boolean;
  onSaved?: (saved: PrintSettings) => void;
}) {
  const [saving, setSaving] = useState(false);

  const update = <K extends keyof PrintSettings>(key: K, nextVal: PrintSettings[K]) => {
    onChange({ ...value, [key]: nextVal });
  };

  const handleSave = async () => {
    if (!email) return;
    setSaving(true);
    try {
      const res = await axios.post("/api/company-profile", {
        email,
        printSettingsOnly: true,
        printSettings: value,
      });
      const saved = res.data?.printSettings || value;
      toast.success("Print settings saved as default");
      onSaved?.(saved);
    } catch (err) {
      console.error("Failed saving print settings:", err);
      toast.error("Failed to save print settings");
    } finally {
      setSaving(false);
    }
  };

  const content = (
    <div style={{ display: "grid", gap: compact ? 14 : 18 }}>
      {/* Paper, Template & Copies */}
      <div className={styles.formGrid3}>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Paper size</span>
          <select
            value={value.paperSize}
            onChange={(e) => update("paperSize", e.target.value as PaperSize)}
            className={styles.select}
          >
            {PAPER_SIZE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Print template</span>
          <select
            value={value.template}
            onChange={(e) => update("template", e.target.value as PrintTemplate)}
            className={styles.select}
          >
            {TEMPLATE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span className={styles.fieldLabel}>Copies per print</span>
          <select
            value={value.copies}
            onChange={(e) => update("copies", Number(e.target.value) as 1 | 2 | 3)}
            className={styles.select}
          >
            <option value={1}>1 — Single copy</option>
            <option value={2}>2 — Original + Duplicate</option>
            <option value={3}>3 — Original + Duplicate + Triplicate</option>
          </select>
        </label>
      </div>

      {value.copies === 1 && (
        <label className={styles.field} style={{ maxWidth: 360 }}>
          <span className={styles.fieldLabel}>Copy heading label</span>
          <input
            list="solicio-copy-labels"
            value={value.copyLabel}
            onChange={(e) => update("copyLabel", e.target.value)}
            placeholder="Original for Recipient"
            className={styles.input}
          />
          <datalist id="solicio-copy-labels">
            {MULTI_COPY_LABELS.map((lbl) => (
              <option key={lbl} value={lbl} />
            ))}
            <option value="Accounts / Record Copy" />
          </datalist>
        </label>
      )}

      {/* Tally F12-style Show/Hide Checkboxes */}
      <div className={styles.fieldGroup}>
        <h4 className={styles.fieldGroupTitle}>Show / hide invoice sections</h4>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
            gap: 8,
          }}
        >
          {SECTION_TOGGLES.map((item) => (
            <label
              key={item.key}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "7px 10px",
                borderRadius: 10,
                border: "1px solid var(--line)",
                background: "var(--surface)",
                fontSize: "0.84rem",
                color: "var(--ink)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={value[item.key]}
                onChange={(e) => update(item.key, e.target.checked)}
                style={{ width: 15, height: 15, accentColor: "var(--brand)" }}
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Custom Declaration & Footer Note */}
      {!compact && (
        <div className={styles.formGrid}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Declaration wording</span>
            <textarea
              rows={2}
              value={value.declarationText}
              onChange={(e) => update("declarationText", e.target.value)}
              className={styles.textarea}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Footer note / jurisdiction</span>
            <textarea
              rows={2}
              value={value.footerNote}
              onChange={(e) => update("footerNote", e.target.value)}
              placeholder="e.g., Subject to Mumbai jurisdiction. E. & O.E."
              className={styles.textarea}
            />
          </label>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 10 }}>
        <button
          type="button"
          onClick={() => onChange({ ...DEFAULT_PRINT_SETTINGS })}
          className={styles.quietButton}
        >
          <RotateCcw size={14} aria-hidden="true" />
          Reset defaults
        </button>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={styles.primaryButton}
        >
          {saving ? <span className={styles.spinner} aria-hidden="true" /> : <Save size={15} aria-hidden="true" />}
          <span>{saving ? "Saving…" : compact ? "Save as default" : "Save print settings"}</span>
        </button>
      </div>
    </div>
  );

  if (compact) {
    return (
      <div className={styles.fieldGroup} style={{ background: "var(--wash)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Printer size={16} aria-hidden="true" />
          <h4 className={styles.fieldGroupTitle} style={{ margin: 0 }}>
            Configure print (Tally-style · live preview)
          </h4>
        </div>
        {content}
      </div>
    );
  }

  return (
    <section className={styles.healthPanel} aria-label="Invoice print settings">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <Printer size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Invoice & bill print settings</h2>
            <p className={styles.panelSubtitle}>
              Choose paper size (A4 / A5 / 80mm thermal), template, number of copies, and visible sections just like Tally
            </p>
          </div>
        </div>
      </div>
      <div className={styles.panelBody}>{content}</div>
    </section>
  );
}
