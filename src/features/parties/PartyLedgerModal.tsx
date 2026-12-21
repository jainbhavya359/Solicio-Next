"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { ArrowRightLeft, History, TrendingDown, TrendingUp, X } from "lucide-react";
import type { PartyRecord } from "./PartyModal";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface PaymentRecord {
  _id: string;
  type: "RECEIVE" | "PAY";
  amount: number;
  date: string;
  notes?: string;
  voucherNo: string;
  sourceTransaction?: string;
}

interface PartyLedgerModalProps {
  open: boolean;
  onClose: () => void;
  party: PartyRecord;
  email: string;
}

export default function PartyLedgerModal({ open, onClose, party, email }: PartyLedgerModalProps) {
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);

  useEffect(() => {
    if (!open || !party || !email) return;

    const fetchLedger = async () => {
      setLoading(true);
      try {
        const res = await axios.get<PaymentRecord[]>("/api/payments", {
          params: { email, partyName: party.name },
        });
        setPayments(Array.isArray(res.data) ? res.data : []);
      } catch {
        toast.error("Failed to load payment history");
      } finally {
        setLoading(false);
      }
    };

    fetchLedger();
  }, [open, party, email]);

  if (!open || !party) return null;

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="party-ledger-title">
      <div className={styles.modalCardWide} style={{ maxWidth: 620 }}>
        <div className={styles.modalHeader}>
          <div>
            <h2 id="party-ledger-title" className={styles.panelTitle}>
              Payment history
            </h2>
            <p className={styles.panelSubtitle}>{party.name}</p>
          </div>
          <button type="button" onClick={onClose} className={styles.iconAction} aria-label="Close modal">
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          {loading ? (
            <div className={styles.loadingBox} style={{ border: 0 }} role="status">
              <span className={styles.spinner} aria-hidden="true" />
              <span>Loading payment history…</span>
            </div>
          ) : payments.length === 0 ? (
            <div className={styles.emptyCard} style={{ border: 0 }}>
              <History size={26} aria-hidden="true" />
              <p style={{ fontWeight: 570, color: "var(--ink)" }}>No payments yet</p>
              <p>Settle an invoice or bill to see payment history here.</p>
            </div>
          ) : (
            <ul style={{ display: "grid", gap: 10 }}>
              {payments.map((payment) => {
                const isReceive = payment.type === "RECEIVE";
                return (
                  <li key={payment._id} className={styles.fieldGroup} style={{ padding: 14 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                      <div style={{ display: "flex", gap: 10, minWidth: 0 }}>
                        <span className={styles.iconTileSmall} data-tone={isReceive ? "positive" : "critical"}>
                          {isReceive ? (
                            <TrendingUp size={15} aria-hidden="true" />
                          ) : (
                            <TrendingDown size={15} aria-hidden="true" />
                          )}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                            <span className={styles.pill} data-tone={isReceive ? "positive" : "critical"}>
                              {isReceive ? "Received" : "Paid"}
                            </span>
                            <span className={styles.fieldHint}>
                              {new Date(payment.date).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                          <p style={{ marginTop: 6, fontSize: "0.9rem", fontWeight: 550 }}>
                            {payment.notes || "Settlement transaction"}
                          </p>
                          {payment.sourceTransaction && (
                            <p className={styles.fieldHint} style={{ marginTop: 2 }}>
                              Source: {payment.sourceTransaction}
                            </p>
                          )}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <p
                          className={styles.metricValue}
                          style={{ color: isReceive ? "var(--brand)" : "var(--risk)" }}
                        >
                          ₹{payment.amount.toLocaleString("en-IN")}
                        </p>
                        <p className={styles.fieldHint} style={{ display: "inline-flex", alignItems: "center", gap: 4, marginTop: 4 }}>
                          <ArrowRightLeft size={11} aria-hidden="true" />
                          {payment.voucherNo}
                        </p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
