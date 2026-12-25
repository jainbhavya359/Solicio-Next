"use client";

import { useState, type FormEvent } from "react";
import axios from "axios";
import { AlertCircle, CheckCircle2, Loader2, Plus, ShieldCheck } from "lucide-react";
import styles from "@/src/features/loan_licenses/Licenses.module.css";

const CATEGORIES = ["Tax", "Business", "Labor", "Environmental", "Financial", "Other"] as const;
const FREQUENCIES = [
  { value: "yearly", label: "Yearly" },
  { value: "monthly", label: "Monthly" },
  { value: "one-time", label: "One-time" },
] as const;

type AddLicenseCardProps = {
  email: string;
  onCreated?: () => void | Promise<void>;
};

const INITIAL_FORM = {
  licenseName: "",
  licenseCategory: "Business",
  issuingAuthority: "",
  licenseNumber: "",
  issueDate: "",
  expiryDate: "",
  renewalRequired: true,
  renewalFrequency: "yearly",
  remarks: "",
};

export function AddLicenseCard({ email, onCreated }: AddLicenseCardProps) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const licenseName = form.licenseName.trim();
    const issuingAuthority = form.issuingAuthority.trim();

    if (!licenseName || !issuingAuthority) {
      setError("Please enter both the license name and issuing authority.");
      return;
    }

    if (!form.issueDate || !form.expiryDate) {
      setError("Please select both the issue date and expiry date.");
      return;
    }

    if (new Date(form.expiryDate).getTime() < new Date(form.issueDate).getTime()) {
      setError("Expiry date cannot be earlier than the issue date.");
      return;
    }

    setSubmitting(true);
    try {
      await axios.post("/api/licenses", {
        email: email || undefined,
        licenseName,
        licenseCategory: form.licenseCategory,
        issuingAuthority,
        licenseNumber: form.licenseNumber.trim() || undefined,
        issueDate: form.issueDate,
        expiryDate: form.expiryDate,
        renewalRequired: form.renewalRequired,
        renewalFrequency: form.renewalFrequency,
        remarks: form.remarks.trim() || undefined,
      });

      setForm(INITIAL_FORM);
      setSuccess(`Saved "${licenseName}" to your license records.`);
      await onCreated?.();
    } catch (err) {
      if (axios.isAxiosError<{ error?: string }>(err)) {
        setError(err.response?.data?.error || "Could not save the license. Please try again.");
      } else {
        setError("Could not save the license. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className={styles.formCard} onSubmit={handleSubmit} noValidate>
      <div className={styles.formHeader}>
        <span className={styles.iconTile} aria-hidden="true">
          <ShieldCheck size={20} />
        </span>
        <div>
          <h3>Add a license record</h3>
          <p>Required fields are validated before saving to your business account.</p>
        </div>
      </div>

      {error && (
        <div className={`${styles.alertBox} ${styles.alertError}`} role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className={`${styles.alertBox} ${styles.alertSuccess}`} role="status">
          <CheckCircle2 size={17} aria-hidden="true" />
          <span>{success}</span>
        </div>
      )}

      <div className={styles.formGrid}>
        <div className={styles.field}>
          <label htmlFor="license-name" className={styles.label}>
            License name
          </label>
          <input
            id="license-name"
            className={styles.input}
            placeholder="e.g. GST Registration, FSSAI, Trade License"
            value={form.licenseName}
            onChange={(e) => setForm({ ...form, licenseName: e.target.value })}
            required
          />
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="license-category" className={styles.label}>
              Category
            </label>
            <select
              id="license-category"
              className={styles.select}
              value={form.licenseCategory}
              onChange={(e) => setForm({ ...form, licenseCategory: e.target.value })}
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="license-number" className={styles.label}>
              License number <span className={styles.optional}>(optional)</span>
            </label>
            <input
              id="license-number"
              className={styles.input}
              placeholder="e.g. UDYAM-UP-01-0001234"
              value={form.licenseNumber}
              onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
            />
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="issuing-authority" className={styles.label}>
            Issuing authority
          </label>
          <input
            id="issuing-authority"
            className={styles.input}
            placeholder="e.g. Ministry of MSME, CBIC, Municipal Corporation"
            value={form.issuingAuthority}
            onChange={(e) => setForm({ ...form, issuingAuthority: e.target.value })}
            required
          />
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="issue-date" className={styles.label}>
              Issue date
            </label>
            <input
              id="issue-date"
              type="date"
              className={styles.input}
              value={form.issueDate}
              onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
              required
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="expiry-date" className={styles.label}>
              Expiry date
            </label>
            <input
              id="expiry-date"
              type="date"
              className={styles.input}
              value={form.expiryDate}
              onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
              required
            />
          </div>
        </div>

        <div className={styles.twoCol}>
          <div className={styles.field}>
            <label htmlFor="renewal-frequency" className={styles.label}>
              Renewal frequency
            </label>
            <select
              id="renewal-frequency"
              className={styles.select}
              value={form.renewalFrequency}
              onChange={(e) => setForm({ ...form, renewalFrequency: e.target.value })}
            >
              {FREQUENCIES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className={styles.field} style={{ alignContent: "end", paddingBottom: 10 }}>
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={form.renewalRequired}
                onChange={(e) => setForm({ ...form, renewalRequired: e.target.checked })}
              />
              Renewal required
            </label>
          </div>
        </div>

        <div className={styles.field}>
          <label htmlFor="license-remarks" className={styles.label}>
            Notes <span className={styles.optional}>(optional)</span>
          </label>
          <textarea
            id="license-remarks"
            className={styles.textarea}
            placeholder="Renewal portal notes, contact office, or conditions..."
            value={form.remarks}
            onChange={(e) => setForm({ ...form, remarks: e.target.value })}
          />
        </div>
      </div>

      <button type="submit" className={styles.submitButton} disabled={submitting}>
        {submitting ? (
          <>
            <Loader2 size={17} className={styles.spin} aria-hidden="true" />
            Saving license…
          </>
        ) : (
          <>
            <Plus size={17} aria-hidden="true" />
            Save license record
          </>
        )}
      </button>
    </form>
  );
}
