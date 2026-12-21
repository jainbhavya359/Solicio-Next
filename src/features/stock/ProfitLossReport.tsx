"use client";

import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import {
  Archive,
  BarChart3,
  Calendar,
  FileText,
  IndianRupee,
  Plus,
  ShoppingBag,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import ProfitLossWheel from "./ProfitLossWheel";
import FinancialEntryModal from "./FinancialEntryModal";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { ProfitLossSummary } from "@/src/utils/profitLoss";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface ProfitLossResponse {
  period: { from: string; to: string };
  summary: ProfitLossSummary;
}

export default function ProfitLossReport() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const curr = new Date();
  const firstDay = formatLocalDateYMD(new Date(curr.getFullYear(), curr.getMonth(), 1));
  const lastDay = formatLocalDateYMD(new Date(curr.getFullYear(), curr.getMonth() + 1, 0));

  const [from, setFrom] = useState(firstDay);
  const [to, setTo] = useState(lastDay);
  const [data, setData] = useState<ProfitLossResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [financialModalType, setFinancialModalType] = useState<
    "Expense" | "TaxPayment" | "StockWriteOff" | null
  >(null);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!email) return;
      setLoading(true);
      setError(null);
      try {
        const res = await axios.get("/api/profit-loss", {
          params: { email, from, to },
          signal,
        });
        setData(res.data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error("Failed to load P&L", err);
        setError("Failed to generate Profit & Loss statement.");
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [email, from, to]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (loading) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Generating Profit &amp; Loss statement…</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className={styles.errorBanner} role="alert">
        <span>{error || "No Profit & Loss data available."}</span>
        <button type="button" onClick={() => load()} className={styles.quietButton}>
          Retry
        </button>
      </div>
    );
  }

  const s = data.summary;

  return (
    <section className={styles.sectionStack} aria-label="Profit and loss statement">
      <div className={styles.filterBar}>
        <div className={styles.filterTitle}>
          <span className={styles.iconTile}>
            <FileText size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Profit &amp; loss statement</h2>
            <p className={styles.panelSubtitle}>
              Trading account, operating expenses, and net profit for the selected period
            </p>
          </div>
        </div>

        <div className={styles.filterFields}>
          <label className={styles.filterLabel}>
            <Calendar size={14} aria-hidden="true" />
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className={styles.filterInput}
              aria-label="From date"
            />
          </label>
          <label className={styles.filterLabel}>
            <span>to</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className={styles.filterInput}
              aria-label="To date"
            />
          </label>
          <button type="button" onClick={() => load()} className={styles.primaryButton}>
            Update
          </button>
        </div>
      </div>

      <div className={styles.twoCol} style={{ alignItems: "start" }}>
        <div className={styles.sectionStack}>
          {/* Trading Account */}
          <article className={styles.subCard}>
            <div className={styles.panelHeader}>
              <div className={styles.panelHeaderLeft}>
                <span className={styles.iconTile}>
                  <ShoppingBag size={19} aria-hidden="true" />
                </span>
                <div>
                  <h3 className={styles.panelTitle}>Trading account</h3>
                  <p className={styles.panelSubtitle}>Gross profit calculation</p>
                </div>
              </div>
              <span className={styles.pill} data-tone="positive">
                {s.grossMarginPct}% margin
              </span>
            </div>

            <div className={styles.panelBody}>
              <StatementRow label="Opening stock" value={s.openingStock} icon={Archive} />
              <StatementRow label="Net purchases" value={s.purchases} icon={ShoppingBag} />
              <StatementRow label="Closing stock" value={s.closingStock} icon={Archive} />
              <StatementRow label="Cost of goods sold (COGS)" value={s.cogs} icon={BarChart3} bold />
              <div className={styles.metricTileRow} data-tone="positive" style={{ marginTop: 10 }}>
                <span style={{ fontWeight: 590 }}>Gross profit</span>
                <strong style={{ fontSize: "1.15rem", fontVariantNumeric: "tabular-nums" }}>
                  ₹{s.grossProfit.toLocaleString("en-IN")}
                </strong>
              </div>
            </div>
          </article>

          {/* Profit & Loss Account */}
          <article className={styles.subCard}>
            <div className={styles.panelHeader}>
              <div className={styles.panelHeaderLeft}>
                <span className={styles.iconTile}>
                  <TrendingUp size={19} aria-hidden="true" />
                </span>
                <div>
                  <h3 className={styles.panelTitle}>Operating account</h3>
                  <p className={styles.panelSubtitle}>Net profit after expenses, taxes, and write-downs</p>
                </div>
              </div>
            </div>

            <div className={styles.panelBody}>
              <StatementRow
                label="Operating expenses"
                value={s.expenses}
                icon={IndianRupee}
                onAdd={() => setFinancialModalType("Expense")}
              />
              <StatementRow
                label="Taxes paid"
                value={s.taxesPaid || 0}
                icon={IndianRupee}
                onAdd={() => setFinancialModalType("TaxPayment")}
              />
              <StatementRow
                label="Inventory write-downs"
                value={s.inventoryWriteDowns}
                icon={Archive}
                onAdd={() => setFinancialModalType("StockWriteOff")}
              />
              <div className={styles.metricTileStage} style={{ marginTop: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontWeight: 590 }}>Net profit</span>
                <strong style={{ fontSize: "clamp(1.25rem, 2vw, 1.65rem)", fontVariantNumeric: "tabular-nums" }}>
                  ₹{s.netProfit.toLocaleString("en-IN")}
                </strong>
              </div>
            </div>
          </article>
        </div>

        <ProfitLossWheel summary={s} />
      </div>

      <FinancialEntryModal
        isOpen={financialModalType !== null}
        onClose={() => setFinancialModalType(null)}
        type={financialModalType || "Expense"}
        onSuccess={load}
      />
    </section>
  );
}

function StatementRow({
  label,
  value,
  icon: Icon,
  bold,
  onAdd,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  bold?: boolean;
  onAdd?: () => void;
}) {
  return (
    <div className={styles.detailRow}>
      <span className={styles.detailKey} style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: bold ? 600 : 480, color: bold ? "var(--ink)" : "var(--muted)" }}>
        <Icon size={15} aria-hidden="true" />
        {label}
      </span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
        <span className={styles.detailVal} style={{ fontWeight: bold ? 620 : 560 }}>
          ₹{value.toLocaleString("en-IN")}
        </span>
        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className={styles.iconAction}
            style={{ width: 30, height: 30 }}
            title={`Add ${label.toLowerCase()}`}
            aria-label={`Add ${label.toLowerCase()}`}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        )}
      </span>
    </div>
  );
}
