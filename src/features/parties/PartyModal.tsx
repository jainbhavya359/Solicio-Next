"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface PartyRecord {
  _id?: string;
  name: string;
  type: "Customer" | "Supplier" | string;
  category: "Individual" | "Company" | string;
  contactPerson?: string;
  phone?: string;
  emailAddress?: string;
  gstin?: string;
  pan?: string;
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  paymentTerms?: string;
  totalSales?: number;
  totalPurchases?: number;
  totalReceived?: number;
  totalPaid?: number;
  lastTransactionDate?: string;
}

interface PartyModalProps {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
  email: string;
  initialData?: PartyRecord | null;
}

const PAYMENT_TERMS = [
  { label: "Immediate", value: "Immediate" },
  { label: "Net 7", value: "Net 7" },
  { label: "Net 15", value: "Net 15" },
  { label: "Net 30", value: "Net 30" },
];

export default function PartyModal({ open, onClose, onSave, email, initialData }: PartyModalProps) {
  const [loading, setLoading] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    type: "Customer",
    category: "Individual",
    contactPerson: "",
    phone: "",
    emailAddress: "",
    gstin: "",
    pan: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    paymentTerms: "",
  });

  useEffect(() => {
    if (!open) return;
    setShowConfirm(false);
    if (initialData) {
      setFormData({
        name: initialData.name || "",
        type: initialData.type || "Customer",
        category: initialData.category || "Individual",
        contactPerson: initialData.contactPerson || "",
        phone: initialData.phone || "",
        emailAddress: initialData.emailAddress || "",
        gstin: initialData.gstin || "",
        pan: initialData.pan || "",
        address: initialData.address || "",
        city: initialData.city || "",
        state: initialData.state || "",
        pincode: initialData.pincode || "",
        paymentTerms: initialData.paymentTerms || "",
      });
    } else {
      setFormData({
        name: "",
        type: "Customer",
        category: "Individual",
        contactPerson: "",
        phone: "",
        emailAddress: "",
        gstin: "",
        pan: "",
        address: "",
        city: "",
        state: "",
        pincode: "",
        paymentTerms: "",
      });
    }
  }, [open, initialData]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveClick = () => {
    if (!formData.name.trim()) {
      toast.error("Name is required");
      return;
    }
    setShowConfirm(true);
  };

  const confirmSave = async () => {
    setLoading(true);
    setShowConfirm(false);
    try {
      const res = initialData?._id
        ? await axios.put("/api/parties", { _id: initialData._id, email, ...formData })
        : await axios.post("/api/parties", { email, ...formData });

      if (res.data.success) {
        toast.success(initialData ? "Contact updated" : "Contact saved");
        onSave();
        onClose();
      }
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      toast.error(message || "Failed to save contact");
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="party-modal-title">
        <div className={styles.modalCardWide} style={{ maxWidth: 640 }}>
          <div className={styles.modalHeader}>
            <div>
              <h2 id="party-modal-title" className={styles.panelTitle}>
                {initialData ? "Edit contact" : "New contact"}
              </h2>
              <p className={styles.panelSubtitle}>
                {initialData ? "Update party profile details" : "Add a customer or supplier"}
              </p>
            </div>
            <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close modal">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <div className={styles.modalBody}>
            <div className={styles.fieldGroup}>
              <h3 className={styles.fieldGroupTitle}>Identity</h3>
              <div className={styles.formGrid}>
                <label className={`${styles.field} ${styles.fieldFull}`}>
                  <span className={styles.fieldLabel}>Name *</span>
                  <input
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="Enter full name or business name"
                    className={styles.input}
                    autoFocus={!initialData}
                  />
                </label>

                <div className={styles.field}>
                  <span className={styles.fieldLabel}>Relationship</span>
                  <div className={styles.tabGroup}>
                    {["Customer", "Supplier"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFormData((p) => ({ ...p, type: t }))}
                        className={styles.tabButton}
                        data-active={formData.type === t}
                        style={{ flex: 1 }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className={styles.field}>
                  <span className={styles.fieldLabel}>Structure</span>
                  <div className={styles.tabGroup}>
                    {["Individual", "Company"].map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setFormData((p) => ({ ...p, category: c }))}
                        className={styles.tabButton}
                        data-active={formData.category === c}
                        style={{ flex: 1 }}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <h3 className={styles.fieldGroupTitle}>Contact details</h3>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Phone</span>
                  <input
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="+91 98765 43210"
                    className={styles.input}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Email</span>
                  <input
                    name="emailAddress"
                    type="email"
                    value={formData.emailAddress}
                    onChange={handleChange}
                    placeholder="contact@business.com"
                    className={styles.input}
                  />
                </label>
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <h3 className={styles.fieldGroupTitle}>Tax &amp; address</h3>
              <div className={styles.formGrid}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>GSTIN</span>
                  <input
                    name="gstin"
                    value={formData.gstin}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))
                    }
                    placeholder="Tax ID"
                    className={styles.input}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>State</span>
                  <input
                    name="state"
                    value={formData.state}
                    onChange={handleChange}
                    placeholder="Maharashtra"
                    className={styles.input}
                  />
                </label>
                {formData.category === "Company" && (
                  <label className={`${styles.field} ${styles.fieldFull}`}>
                    <span className={styles.fieldLabel}>Payment terms</span>
                    <select
                      name="paymentTerms"
                      value={formData.paymentTerms}
                      onChange={handleChange}
                      className={styles.select}
                    >
                      <option value="">Standard terms</option>
                      {PAYMENT_TERMS.map((p) => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className={`${styles.field} ${styles.fieldFull}`}>
                  <span className={styles.fieldLabel}>Address</span>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    placeholder="Street address, city, pincode"
                    className={styles.textarea}
                  />
                </label>
              </div>
            </div>
          </div>

          <div className={styles.modalFooter}>
            <button type="button" onClick={onClose} className={styles.quietButton}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveClick}
              disabled={loading}
              className={styles.primaryButton}
            >
              <CheckCircle2 size={16} aria-hidden="true" />
              {loading ? "Saving…" : initialData ? "Update contact" : "Save contact"}
            </button>
          </div>
        </div>
      </div>

      {showConfirm && (
        <div className={styles.modalBackdrop} style={{ zIndex: 70 }} role="dialog" aria-modal="true">
          <div className={styles.modalCard} style={{ textAlign: "center", display: "grid", gap: 14 }}>
            <span className={styles.iconTile} data-tone="warning" style={{ marginInline: "auto" }}>
              <AlertTriangle size={20} aria-hidden="true" />
            </span>
            <div>
              <h3 className={styles.modalTitle}>Confirm changes?</h3>
              <p className={styles.panelSubtitle} style={{ marginTop: 6 }}>
                Verify all details before {initialData ? "updating" : "saving"} this contact.
              </p>
            </div>
            <div style={{ display: "flex", gap: 10 }}>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                className={styles.quietButton}
                style={{ flex: 1 }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmSave}
                className={styles.primaryButton}
                style={{ flex: 1 }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
