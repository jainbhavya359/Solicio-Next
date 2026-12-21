"use client";

import React, { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import toast from "react-hot-toast";
import { Calendar, FileText, IndianRupee, Plus, X } from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface FinancialHistoryEntry {
  _id: string;
  date: string;
  amount: number;
  narration?: string;
  voucherNo?: string;
}

const formatIndianNumber = (value: string | number) => {
  if (value === null || value === undefined || value === "") return "";
  const parts = value.toString().split(".");
  if (parts[0] && parts[0] !== "-") {
    parts[0] = Number(parts[0]).toLocaleString("en-IN");
  }
  return parts.join(".");
};

type FinancialEntryModalProps = {
  isOpen: boolean;
  onClose: () => void;
  type: "Expense" | "TaxPayment" | "StockWriteOff";
  onSuccess: () => void;
};

export default function FinancialEntryModal({
  isOpen,
  onClose,
  type,
  onSuccess,
}: FinancialEntryModalProps) {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [date, setDate] = useState(() => formatLocalDateYMD(new Date()));
  const [amount, setAmount] = useState("");
  const [narration, setNarration] = useState("");
  const [loading, setLoading] = useState(false);

  const [history, setHistory] = useState<FinancialHistoryEntry[]>([]);
  const [fetchingHistory, setFetchingHistory] = useState(false);

  const typeLabels = {
    Expense: {
      title: "Operating expenses",
      btn: "Add expense",
      placeholder: "e.g., Office rent, electricity",
    },
    TaxPayment: {
      title: "Taxes paid",
      btn: "Record tax payment",
      placeholder: "e.g., GST payment Q1",
    },
    StockWriteOff: {
      title: "Inventory write-downs",
      btn: "Record write-down",
      placeholder: "e.g., Damaged goods",
    },
  };
  const labels = typeLabels[type];

  const fetchHistory = useCallback(async () => {
    if (!email) return;
    setFetchingHistory(true);
    try {
      const res = await axios.get<FinancialHistoryEntry[]>("/api/financial-entry", {
        params: { email, type },
      });
      setHistory(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setFetchingHistory(false);
    }
  }, [email, type]);

  useEffect(() => {
    if (isOpen && email) {
      fetchHistory();
    }
  }, [isOpen, email, fetchHistory]);

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, "");
    if (/^\d*\.?\d*$/.test(raw)) {
      setAmount(raw);
    }
  };

  const handleSave = async () => {
    if (!amount || Number(amount) <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    setLoading(true);
    try {
      await axios.post("/api/financial-entry", {
        email,
        date,
        voucherType: type,
        amount: Number(amount),
        narration,
      });
      toast.success("Entry recorded successfully");
      setAmount("");
      setNarration("");
      fetchHistory();
      onSuccess();
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      toast.error(message || "Failed to record entry");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-labelledby="financial-entry-modal-title"
    >
      <div className={styles.modalCardWide} style={{ maxWidth: 560 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="financial-entry-modal-title" className={styles.panelTitle}>
              {labels.title}
            </h2>
            <p className={styles.panelSubtitle}>Posted entries are immutable for audit integrity.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={styles.iconAction}
            aria-label="Close modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.formGrid}>
            <label className={styles.field}>
              <span className={styles.fieldLabel} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Calendar size={14} aria-hidden="true" /> Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={styles.input}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.fieldLabel} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <IndianRupee size={14} aria-hidden="true" /> Amount
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={formatIndianNumber(amount)}
                onChange={handleAmountChange}
                placeholder="0.00"
                className={styles.input}
              />
            </label>
            <label className={`${styles.field} ${styles.fieldFull}`}>
              <span className={styles.fieldLabel} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <FileText size={14} aria-hidden="true" /> Description
              </span>
              <input
                type="text"
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder={labels.placeholder}
                className={styles.input}
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleSave}
            disabled={loading}
            className={styles.primaryButton}
            style={{ width: "100%" }}
          >
            <Plus size={16} aria-hidden="true" />
            {loading ? "Recording…" : labels.btn}
          </button>

          <div style={{ display: "grid", gap: 10, paddingTop: 6 }}>
            <h3 className={styles.fieldGroupTitle}>Recent entries</h3>
            {fetchingHistory ? (
              <p className={styles.panelSubtitle}>Loading history…</p>
            ) : history.length === 0 ? (
              <div className={styles.emptyCard} style={{ padding: 24 }}>
                No recent entries recorded yet.
              </div>
            ) : (
              <ul style={{ display: "grid", gap: 8 }}>
                {history.map((entry) => (
                  <li key={entry._id} className={styles.metricTileRow}>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontWeight: 560, fontSize: "0.9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {entry.narration || entry.voucherNo}
                      </p>
                      <p className={styles.fieldHint}>
                        {new Date(entry.date).toLocaleDateString("en-IN")}
                      </p>
                    </div>
                    <strong style={{ color: "var(--risk)", fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                      ₹{Number(entry.amount || 0).toLocaleString("en-IN")}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
