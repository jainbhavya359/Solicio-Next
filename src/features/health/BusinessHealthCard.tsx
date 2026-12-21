"use client";

import type { ComponentProps } from "react";
import { Activity, AlertCircle } from "lucide-react";
import StockMovementCard from "./StockMovementCard";
import SalesTrendCard from "./SalesTrendCard";
import InventoryBalanceCard from "./InventoryBalanceCard";
import ActivityRecencyCard from "./ActivityRecencyCard";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface BusinessHealthData {
  healthScore: number;
  status: string;
  breakdown: Record<string, number | string>;
  salesTrend?: ComponentProps<typeof SalesTrendCard>;
  stockMovement?: ComponentProps<typeof StockMovementCard>;
  inventoryBalance?: ComponentProps<typeof InventoryBalanceCard>;
  activityRecency?: ComponentProps<typeof ActivityRecencyCard>;
  alerts?: Array<{ type: string; message: string; suggestion: string }>;
}

function getTone(score: number): "positive" | "warning" | "critical" {
  if (score >= 70) return "positive";
  if (score >= 40) return "warning";
  return "critical";
}

function getStroke(score: number) {
  if (score >= 70) return "var(--brand)";
  if (score >= 40) return "var(--warm-ink)";
  return "var(--risk)";
}

function formatBreakdownLabel(key: string) {
  const cleaned = key.replace("Score", "").replace(/([A-Z])/g, " $1").trim();
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

export default function BusinessHealthCard({ data }: { data?: BusinessHealthData | null }) {
  if (!data) return null;

  const tone = getTone(data.healthScore);
  const strokeColor = getStroke(data.healthScore);
  const circumference = 2 * Math.PI * 66;
  const clampedScore = Math.max(0, Math.min(100, data.healthScore));

  return (
    <div className={styles.sectionStack}>
      <section className={styles.healthPanel} aria-label="Business health score">
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile}>
              <Activity size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 className={styles.panelTitle}>Business health score</h2>
              <p className={styles.panelSubtitle}>
                Diagnostic across sales momentum, stock movement, inventory balance, and activity
              </p>
            </div>
          </div>

          <span className={styles.pill} data-tone={tone}>
            {data.status}
          </span>
        </div>

        <div className={styles.panelBody}>
          <div className={styles.healthHero}>
            <div className={styles.scoreRing} role="meter" aria-label="Business health score" aria-valuemin={0} aria-valuemax={100} aria-valuenow={clampedScore}>
              <svg viewBox="0 0 160 160" width="148" height="148" style={{ transform: "rotate(-90deg)" }}>
                <circle
                  cx="80"
                  cy="80"
                  r="66"
                  stroke="var(--wash)"
                  strokeWidth="12"
                  fill="none"
                />
                <circle
                  cx="80"
                  cy="80"
                  r="66"
                  stroke={strokeColor}
                  strokeWidth="12"
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - clampedScore / 100)}
                  style={{ transition: "stroke-dashoffset 600ms ease-out" }}
                />
              </svg>
              <div className={styles.scoreRingCenter}>
                <span className={styles.scoreNumber}>{clampedScore}</span>
                <span className={styles.scoreCaption}>out of 100</span>
              </div>
            </div>

            <div style={{ width: "100%", minWidth: 0 }}>
              <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
                {Object.entries(data.breakdown).map(([key, value]) => (
                  <div key={key} className={styles.metricTileRow}>
                    <span className={styles.metricLabel}>{formatBreakdownLabel(key)}</span>
                    <span className={styles.metricValue}>{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className={styles.twoCol}>
        <SalesTrendCard {...data.salesTrend} />
        <StockMovementCard {...data.stockMovement} />
        <InventoryBalanceCard {...data.inventoryBalance} />
        <ActivityRecencyCard {...data.activityRecency} />
      </div>

      {(data.alerts?.length ?? 0) > 0 && (
        <div className={styles.sectionStack} style={{ gap: 10 }}>
          <h3 className={styles.panelTitle} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <AlertCircle size={18} aria-hidden="true" style={{ color: "var(--risk)" }} />
            Attention required
          </h3>

          {data.alerts?.map((a, i) => {
            const isDanger = a.type === "danger";
            return (
              <div
                key={i}
                className={isDanger ? styles.errorBanner : styles.degradedBanner}
                style={{ justifyContent: "flex-start", alignItems: "flex-start" }}
              >
                <AlertCircle size={17} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <p style={{ fontWeight: 600 }}>{a.message}</p>
                  <p style={{ fontSize: "0.86rem", opacity: 0.9, marginTop: 2 }}>{a.suggestion}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
