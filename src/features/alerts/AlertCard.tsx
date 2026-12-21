"use client";

import { AlertTriangle, ArrowRight, Lightbulb, TrendingUp, Wallet, Zap, type LucideIcon } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface AlertItem {
  type?: "danger" | "warning" | "info" | string;
  title?: string;
  summary?: string;
  why?: string;
  impact?: string;
  action?: string;
  confidence?: string;
  priority?: number;
  meta?: {
    marginPercent?: number;
    unitsSold?: number;
    totalPending?: number;
    oldestDays?: number;
    topDefaulters?: Array<{ partyName: string }>;
  };
}

const ICONS: Record<string, LucideIcon> = {
  danger: Wallet,
  warning: AlertTriangle,
  info: Lightbulb,
};

function getTone(type?: string): "critical" | "warning" | "positive" {
  if (type === "danger") return "critical";
  if (type === "warning") return "warning";
  return "positive";
}

export default function AlertCard({ alert }: { alert: AlertItem }) {
  const Icon = ICONS[alert.type || "info"] || Lightbulb;
  const tone = getTone(alert.type);

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone={tone}>
            <Icon size={19} aria-hidden="true" />
          </span>
          <div style={{ minWidth: 0 }}>
            <h4 className={styles.panelTitle}>{alert.title}</h4>
            <p className={styles.panelSubtitle}>{alert.summary || alert.why}</p>
          </div>
        </div>
        {alert.confidence && (
          <span className={styles.pill} data-tone={tone}>
            {alert.confidence} confidence
          </span>
        )}
      </div>

      {(alert.impact || alert.meta) && (
        <div className={styles.panelBody} style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {alert.impact && (
            <span className={styles.pill}>
              <TrendingUp size={13} aria-hidden="true" />
              {alert.impact}
            </span>
          )}
          {alert.meta?.marginPercent !== undefined && (
            <span className={styles.pill} data-tone="positive">
              Margin {alert.meta.marginPercent}% · {alert.meta.unitsSold} units
            </span>
          )}
          {alert.meta?.totalPending !== undefined && (
            <span className={styles.pill} data-tone="critical">
              ₹{alert.meta.totalPending.toLocaleString("en-IN")} · {alert.meta.oldestDays}d overdue
            </span>
          )}
        </div>
      )}

      {alert.action && (
        <div className={styles.panelFooter} data-tone={tone}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 560 }}>
            <Zap size={14} aria-hidden="true" />
            {alert.action}
          </span>
          <ArrowRight size={15} aria-hidden="true" style={{ flexShrink: 0 }} />
        </div>
      )}
    </article>
  );
}
