"use client";

import { Activity, AlertCircle, ArrowDown, ArrowUp, CheckCircle2 } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface Props {
  salesHealthScore?: number;
  thisWeekSales?: number;
  lastWeekSales?: number;
  growthPercentage?: number;
  momentum?: "accelerating" | "slowing" | "flat";
  activeDays?: number;
  volatilityRatio?: number;
  priceTrend?: "up" | "down" | "flat" | "unknown";
  risks?: string[];
}

export default function SalesTrendCard({
  salesHealthScore = 0,
  thisWeekSales = 0,
  lastWeekSales = 0,
  growthPercentage = 0,
  momentum = "flat",
  activeDays = 0,
  volatilityRatio = 0,
  priceTrend = "unknown",
  risks = [],
}: Props) {
  const tone =
    salesHealthScore >= 70 ? "positive" : salesHealthScore >= 40 ? "warning" : "critical";
  const statusLabel =
    salesHealthScore >= 70 ? "Healthy" : salesHealthScore >= 40 ? "Watch" : "Critical";

  const growthTone =
    growthPercentage > 0 ? "positive" : growthPercentage < 0 ? "critical" : undefined;

  const momentumTone =
    momentum === "accelerating" ? "positive" : momentum === "slowing" ? "warning" : undefined;

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.panelSubtitle}>Sales health</p>
          <p className={styles.subCardScore}>
            {salesHealthScore} <small>/ 100</small>
          </p>
        </div>

        <span className={styles.pill} data-tone={tone}>
          {statusLabel}
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div>
            <p className={styles.metricLabel}>This week</p>
            <p className={styles.metricValue} style={{ fontSize: "1.45rem" }}>
              ₹{thisWeekSales.toLocaleString("en-IN")}
            </p>
          </div>
          <span className={styles.pill} data-tone={growthTone}>
            {growthPercentage > 0 ? (
              <ArrowUp size={13} aria-hidden="true" />
            ) : growthPercentage < 0 ? (
              <ArrowDown size={13} aria-hidden="true" />
            ) : (
              <Activity size={13} aria-hidden="true" />
            )}
            {Math.abs(growthPercentage)}%
          </span>
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Last week</span>
            <span className={styles.metricValue}>₹{lastWeekSales.toLocaleString("en-IN")}</span>
          </div>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Active days</span>
            <span className={styles.metricValue}>{activeDays} / 7</span>
          </div>
        </div>

        <div>
          <div className={styles.detailRow}>
            <span className={styles.detailKey}>Momentum</span>
            <span className={styles.pill} data-tone={momentumTone} style={{ textTransform: "capitalize" }}>
              {momentum}
            </span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailKey}>Volatility</span>
            <span className={styles.detailVal}>{volatilityRatio}x</span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailKey}>Price trend</span>
            <span className={styles.detailVal} style={{ textTransform: "capitalize" }}>
              {priceTrend}
            </span>
          </div>
        </div>
      </div>

      {risks.length > 0 ? (
        <div className={styles.panelFooter} data-tone="critical" style={{ display: "grid", gap: 6 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 590 }}>
            <AlertCircle size={15} aria-hidden="true" />
            Risk factors
          </span>
          <ul style={{ display: "grid", gap: 4, paddingLeft: 18, listStyle: "disc" }}>
            {risks.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className={styles.panelFooter} data-tone="positive">
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <CheckCircle2 size={15} aria-hidden="true" />
            Sales trend metrics are healthy
          </span>
        </div>
      )}
    </article>
  );
}
