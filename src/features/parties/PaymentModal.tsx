"use client";

import { useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { TrendingDown, TrendingUp, X } from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { PartyRecord } from "./PartyModal";
import styles from "@/src/features/dashboard/Dashboard.module.css";

const formatIndianNumber = (value: string | number) => {
  if (value === null || value === undefined || value === "") return "";
  const parts = value.toString().split(".");
  if (parts[0] && parts[0] !== "-") {
    parts[0] = Number(parts[0]).toLocaleString("en-IN");
  }
  return parts.join(".");
};

interface PaymentModalProps {
  initialType?: "RECEIVE" | "PAY";
  open: boolean;
  onClose: () => void;
  party: PartyRecord;
  email: string;
  onSave: () => void;
}

export default function PaymentModal({ open, onClose, party, email, onSave, initialType = "RECEIVE" }: PaymentModalProps) {
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState<"RECEIVE" | "PAY">(initialType);
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => formatLocalDateYMD(new Date()));
  const [notes, setNotes] = useState("");

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/,/g, "");
    if (/^\d*\.?\d*$/.test(raw)) {
      setAmount(raw);
    }
  };

  if (!open || !party) return null;

  const toTake = (party.totalSales || 0) - (party.totalReceived || 0);
  const toGive = (party.totalPurchases || 0) - (party.totalPaid || 0);
  const maxAllowed = type === "RECEIVE" ? toTake : toGive;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);

    if (!amount || numAmount <= 0) {
      toast.error("Enter a valid amount");
      return;
    }

    if (numAmount > maxAllowed) {
      toast.error(
        `Cannot ${type === "RECEIVE" ? "receive" : "pay"} more than ₹${maxAllowed.toLocaleString("en-IN")}`
      );
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post("/api/payments", {
        email,
        partyName: party.name,
        type,
        amount: numAmount,
        date,
        notes,
      });
      if (res.data.success) {
        toast.success(`Payment of ₹${numAmount.toLocaleString("en-IN")} recorded`);
        onSave();
        onClose();
        setAmount("");
        setNotes("");
      }
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      toast.error(message || "Failed to record payment");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
      <div className={styles.modalCardWide} style={{ maxWidth: 460 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="payment-modal-title" className={styles.panelTitle}>Settle account</h2>
            <p className={styles.panelSubtitle}>{party.name}</p>
          </div>
          <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className={styles.modalBody}>
          <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
            <div className={styles.metricTileStage}>
              <span className={styles.metricLabel}>
                <TrendingUp size={13} aria-hidden="true" /> To take
              </span>
              <span className={styles.metricValue}>₹{toTake.toLocaleString("en-IN")}</span>
            </div>
            <div className={styles.metricTile} data-tone={toGive > 0 ? "critical" : undefined}>
              <span className={styles.metricLabel}>
                <TrendingDown size={13} aria-hidden="true" /> To give
              </span>
              <span className={styles.metricValue}>₹{toGive.toLocaleString("en-IN")}</span>
            </div>
          </div>

          <div className={styles.field}>
            <span className={styles.fieldLabel}>Direction</span>
            <div className={styles.tabGroup}>
              <button
                type="button"
                onClick={() => setType("RECEIVE")}
                className={styles.tabButton}
                data-active={type === "RECEIVE"}
                style={{ flex: 1 }}
              >
                Money received
              </button>
              <button
                type="button"
                onClick={() => setType("PAY")}
                className={styles.tabButton}
                data-active={type === "PAY"}
                style={{ flex: 1 }}
              >
                Money paid
              </button>
            </div>
          </div>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Amount (₹)</span>
            <input
              type="text"
              inputMode="decimal"
              required
              value={formatIndianNumber(amount)}
              onChange={handleAmountChange}
              placeholder={`Max ₹${maxAllowed.toLocaleString("en-IN")}`}
              autoFocus
              className={styles.input}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Date</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={styles.input}
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabel}>Reference / notes</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Cleared pending invoice"
              className={styles.input}
            />
          </label>

          <button type="submit" disabled={loading} className={styles.primaryButton} style={{ width: "100%" }}>
            {loading ? "Recording…" : "Record settlement"}
          </button>
        </form>
      </div>
    </div>
  );
}
