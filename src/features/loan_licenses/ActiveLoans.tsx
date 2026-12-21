"use client";

import React from "react";
import { AlertCircle, Clock, CreditCard, ShieldCheck, Trash2, Wallet } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface Loan {
  _id: string;
  loanType?: string;
  lender?: string;
  status: "active" | "overdue" | "closed";
  emiAmount?: number;
  principalAmount?: number;
  tenure?: number;
  tenureUnit?: string;
  interestRate?: number;
  nextDueDate?: string;
}

interface ActiveLoansProps {
  data: Loan[];
  loading: boolean;
  setLoans: React.Dispatch<React.SetStateAction<Loan[]>>;
}

const formatMoney = (value: number | undefined | null) => {
  if (typeof value !== "number") return "—";
  return `₹${value.toLocaleString("en-IN")}`;
};

const daysUntil = (date: string | undefined | null) => {
  if (!date) return undefined;
  const now = new Date();
  const target = new Date(date);
  return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
};

function statusTone(status: Loan["status"]): "positive" | "critical" | undefined {
  if (status === "active") return "positive";
  if (status === "overdue") return "critical";
  return undefined;
}

export default function ActiveLoans({ data, loading, setLoans }: ActiveLoansProps) {
  const handleDeleteLoan = async (loanId: string) => {
    const ok = confirm("Are you sure you want to remove this loan?");
    if (!ok) return;
    try {
      await fetch(`/api/loans?id=${loanId}`, { method: "DELETE" });
      setLoans((prev) => prev.filter((l) => l._id !== loanId));
    } catch (error) {
      console.error("Failed to delete loan", error);
    }
  };

  if (loading) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Loading loans…</span>
      </div>
    );
  }

  return (
    <section className={styles.sectionStack} aria-label="Active loans">
      <div className={styles.toolbar}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <CreditCard size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Active loans</h2>
            <p className={styles.panelSubtitle}>Credit facilities and monthly EMI schedules</p>
          </div>
        </div>
        <span className={styles.pill}>{data.length} loan{data.length === 1 ? "" : "s"}</span>
      </div>

      {data.length === 0 ? (
        <div className={styles.emptyCard}>
          <ShieldCheck size={28} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>No active loans</p>
          <p>Loans recorded from the Loans &amp; Credit tool will appear here.</p>
        </div>
      ) : (
        <div className={styles.threeCol}>
          {data.map((loan) => {
            const daysLeft = daysUntil(loan.nextDueDate);
            const dueTone =
              daysLeft !== undefined && daysLeft <= 0
                ? "critical"
                : daysLeft !== undefined && daysLeft <= 7
                  ? "warning"
                  : "positive";

            return (
              <article key={loan._id} className={styles.subCard}>
                <div className={styles.panelHeader}>
                  <div className={styles.panelHeaderLeft}>
                    <span className={styles.iconTileSmall}>
                      <Wallet size={16} aria-hidden="true" />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <h3 className={styles.panelTitle} style={{ fontSize: "1.02rem" }}>
                        {loan.loanType || "Business loan"}
                      </h3>
                      <p className={styles.panelSubtitle}>{loan.lender || "Financial institution"}</p>
                    </div>
                  </div>
                  <span className={styles.pill} data-tone={statusTone(loan.status)} style={{ textTransform: "capitalize" }}>
                    {loan.status}
                  </span>
                </div>

                <div className={styles.panelBody} style={{ display: "grid", gap: 12, flex: 1 }}>
                  <div className={styles.metricTileStage}>
                    <span className={styles.metricLabel}>Monthly EMI</span>
                    <span className={styles.metricValue} style={{ fontSize: "1.45rem" }}>
                      {formatMoney(loan.emiAmount)}
                    </span>
                    {loan.tenure && (
                      <span style={{ fontSize: "0.78rem", opacity: 0.85 }}>
                        Tenure: {loan.tenure} {loan.tenureUnit || "months"}
                      </span>
                    )}
                  </div>

                  <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>Principal</span>
                      <span className={styles.metricValue}>{formatMoney(loan.principalAmount)}</span>
                    </div>
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>Interest</span>
                      <span className={styles.metricValue}>
                        {loan.interestRate ?? 0}% <small style={{ fontSize: "0.72rem", color: "var(--muted)" }}>p.a.</small>
                      </span>
                    </div>
                  </div>

                  {loan.status === "active" && daysLeft !== undefined && (
                    <div className={styles.metricTileRow} data-tone={dueTone} style={{ justifyContent: "flex-start" }}>
                      <Clock size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: "0.86rem", fontWeight: 540 }}>
                        {daysLeft <= 0 ? "Payment due today" : `Next payment in ${daysLeft} days`}
                      </span>
                    </div>
                  )}
                  {loan.status === "overdue" && (
                    <div className={styles.metricTileRow} data-tone="critical" style={{ justifyContent: "flex-start" }}>
                      <AlertCircle size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
                      <span style={{ fontSize: "0.86rem", fontWeight: 540 }}>Payment overdue</span>
                    </div>
                  )}
                </div>

                {loan.status !== "closed" && (
                  <div className={styles.panelFooter}>
                    <span className={styles.fieldHint}>Manage record</span>
                    <button
                      type="button"
                      onClick={() => handleDeleteLoan(loan._id)}
                      className={styles.iconAction}
                      data-tone="danger"
                      title="Remove loan"
                      aria-label={`Remove ${loan.loanType || "loan"}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
