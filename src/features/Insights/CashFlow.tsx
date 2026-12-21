import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2 } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface CashFlowData {
  purchases: number;
  sales: number;
  period: string;
}

export default function CashFlowWatch({ data }: { data?: CashFlowData | null }) {
  if (!data) return null;

  const isHealthy = data.sales >= data.purchases;
  const net = data.sales - data.purchases;

  return (
    <section className={styles.subCard} aria-label="Cash flow summary">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone={isHealthy ? "positive" : "warning"}>
            {isHealthy ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <AlertTriangle size={20} aria-hidden="true" />
            )}
          </span>
          <div>
            <h3 className={styles.panelTitle}>Cash flow</h3>
            <p className={styles.panelSubtitle}>
              Net {isHealthy ? "positive" : "negative"} for {data.period.toLowerCase()}
            </p>
          </div>
        </div>

        <Link href="/transactions" className={styles.quietButton}>
          Details
          <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 12, flex: 1 }}>
        <div className={styles.metricTileStage}>
          <span className={styles.metricLabel}>Net cash flow</span>
          <span
            className={styles.metricValue}
            style={{ fontSize: "clamp(1.45rem, 2.6vw, 2.15rem)" }}
          >
            {net >= 0 ? "+" : "-"}₹{Math.abs(net).toLocaleString("en-IN")}
          </span>
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Inflow (sales)</span>
            <span className={styles.metricValue} style={{ color: "var(--brand)" }}>
              ₹{data.sales.toLocaleString("en-IN")}
            </span>
          </div>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Outflow (purchases)</span>
            <span className={styles.metricValue} style={{ color: "var(--risk)" }}>
              ₹{data.purchases.toLocaleString("en-IN")}
            </span>
          </div>
        </div>
      </div>

      <div className={styles.panelFooter} data-tone={isHealthy ? "positive" : "warning"}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          {isHealthy ? (
            <>
              <CheckCircle2 size={16} aria-hidden="true" />
              Healthy cash flow. Spending is within inflow.
            </>
          ) : (
            <>
              <AlertTriangle size={16} aria-hidden="true" />
              Outflow exceeds inflow for this period.
            </>
          )}
        </span>
      </div>
    </section>
  );
}
