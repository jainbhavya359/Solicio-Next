"use client";

import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Minus,
  TrendingDown,
  TrendingUp,
  Zap,
} from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface Props {
  activityHealthScore?: number;
  daysInactive?: number | null;
  lastActivityDate?: string | null;
  trend?: "up" | "down" | "flat";
  riskLevel?: "normal" | "warning" | "critical";
  activeDays?: number;
  avgGapDays?: number;
  activityMix?: Record<string, number>;
}

export default function ActivityRecencyCard({
  activityHealthScore = 0,
  daysInactive = null,
  lastActivityDate = null,
  trend = "flat",
  riskLevel = "normal",
  activeDays,
  avgGapDays,
  activityMix = {},
}: Props) {
  const tone =
    riskLevel === "critical" ? "critical" : riskLevel === "warning" ? "warning" : "positive";

  const trendTone = trend === "up" ? "positive" : trend === "down" ? "critical" : undefined;

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.panelSubtitle}>Activity health</p>
          <p className={styles.subCardScore}>
            {activityHealthScore} <small>/ 100</small>
          </p>
        </div>

        <span className={styles.pill} data-tone={tone} style={{ textTransform: "capitalize" }}>
          {riskLevel === "normal" ? (
            <CheckCircle2 size={13} aria-hidden="true" />
          ) : (
            <AlertTriangle size={13} aria-hidden="true" />
          )}
          {riskLevel}
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14, flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <span
            className={styles.iconTile}
            data-tone={daysInactive && daysInactive > 7 ? "critical" : undefined}
          >
            <Clock size={20} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.metricLabel}>Last active</p>
            {lastActivityDate ? (
              <p className={styles.metricValue}>
                {new Date(lastActivityDate).toLocaleDateString("en-IN", {
                  month: "short",
                  day: "numeric",
                })}{" "}
                <span style={{ fontSize: "0.86rem", fontWeight: 450, color: "var(--muted)" }}>
                  ({daysInactive} days ago)
                </span>
              </p>
            ) : (
              <p className={styles.panelSubtitle}>No activity yet</p>
            )}
          </div>
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>
              <Calendar size={13} aria-hidden="true" />
              Active days
            </span>
            <span className={styles.metricValue}>{activeDays ?? 0}</span>
          </div>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>
              <Zap size={13} aria-hidden="true" />
              Avg gap
            </span>
            <span className={styles.metricValue}>{avgGapDays ?? 0} days</span>
          </div>
        </div>

        <div className={styles.detailRow}>
          <span className={styles.detailKey}>Activity trend</span>
          <span className={styles.pill} data-tone={trendTone} style={{ textTransform: "capitalize" }}>
            {trend === "up" ? (
              <TrendingUp size={13} aria-hidden="true" />
            ) : trend === "down" ? (
              <TrendingDown size={13} aria-hidden="true" />
            ) : (
              <Minus size={13} aria-hidden="true" />
            )}
            {trend}
          </span>
        </div>
      </div>

      {Object.keys(activityMix).length > 0 && (
        <div className={styles.panelFooter} style={{ display: "grid", gap: 8 }}>
          <span style={{ fontSize: "0.8rem", fontWeight: 560 }}>Activity mix</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
            {Object.entries(activityMix).map(([k, v]) => (
              <div key={k} style={{ minWidth: 80, flex: 1 }}>
                <div className={styles.velocityTrack} style={{ height: 6, marginBottom: 4 }}>
                  <div
                    style={{
                      width: `${Math.min(Number(v), 100)}%`,
                      background: "var(--brand)",
                    }}
                  />
                </div>
                <span style={{ fontSize: "0.8rem", textTransform: "capitalize" }}>
                  {k} <strong style={{ color: "var(--ink)" }}>{v}%</strong>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </article>
  );
}
