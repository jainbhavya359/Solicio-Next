"use client";

import {
  AlertTriangle,
  CheckCircle2,
  IndianRupee,
  Minus,
  Package,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface Props {
  inventoryHealthScore?: number;
  totalStockValue?: number;
  totalSalesValue?: number;
  avgDailySales?: number;
  inventoryCoverDays?: number;
  inventoryTrend?: "building" | "reducing" | "stable";
  capitalLockedPct?: number;
  riskLevel?: "healthy" | "watch" | "critical";
}

export default function InventoryBalanceCard({
  inventoryHealthScore = 0,
  totalStockValue = 0,
  totalSalesValue = 0,
  avgDailySales = 0,
  inventoryCoverDays,
  inventoryTrend = "stable",
  capitalLockedPct = 0,
  riskLevel = "healthy",
}: Props) {
  const tone =
    riskLevel === "critical" ? "critical" : riskLevel === "watch" ? "warning" : "positive";

  const trendTone =
    inventoryTrend === "building" ? "warning" : inventoryTrend === "reducing" ? "positive" : undefined;

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.panelSubtitle}>Inventory health</p>
          <p className={styles.subCardScore}>
            {inventoryHealthScore} <small>/ 100</small>
          </p>
        </div>

        <span className={styles.pill} data-tone={tone} style={{ textTransform: "capitalize" }}>
          {riskLevel === "healthy" ? (
            <CheckCircle2 size={13} aria-hidden="true" />
          ) : (
            <AlertTriangle size={13} aria-hidden="true" />
          )}
          {riskLevel}
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span className={styles.iconTile}>
            <Package size={20} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.metricLabel}>Inventory cover</p>
            <p className={styles.metricValue}>
              {inventoryCoverDays !== undefined ? `${inventoryCoverDays} days` : "Not available"}
            </p>
          </div>
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>
              <IndianRupee size={13} aria-hidden="true" />
              Stock value
            </span>
            <span className={styles.metricValue}>₹{totalStockValue.toLocaleString("en-IN")}</span>
          </div>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>
              <RefreshCw size={13} aria-hidden="true" />
              Monthly sales
            </span>
            <span className={styles.metricValue}>₹{totalSalesValue.toLocaleString("en-IN")}</span>
          </div>
        </div>

        <div>
          <div className={styles.detailRow}>
            <span className={styles.detailKey}>Inventory trend</span>
            <span className={styles.pill} data-tone={trendTone} style={{ textTransform: "capitalize" }}>
              {inventoryTrend === "building" ? (
                <TrendingUp size={13} aria-hidden="true" />
              ) : inventoryTrend === "reducing" ? (
                <TrendingDown size={13} aria-hidden="true" />
              ) : (
                <Minus size={13} aria-hidden="true" />
              )}
              {inventoryTrend}
            </span>
          </div>
          <div className={styles.detailRow}>
            <span className={styles.detailKey}>Capital locked</span>
            <span className={styles.detailVal}>{capitalLockedPct}%</span>
          </div>
        </div>
      </div>

      <div className={styles.panelFooter}>
        <span>Avg daily sales</span>
        <strong style={{ color: "var(--ink)", fontVariantNumeric: "tabular-nums" }}>
          ₹{Math.round(avgDailySales).toLocaleString("en-IN")}
        </strong>
      </div>
    </article>
  );
}
