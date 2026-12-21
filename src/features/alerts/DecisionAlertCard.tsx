"use client";

import { useState } from "react";
import { AlertCircle, ChevronDown, Info, ShieldCheck, TrendingUp, Zap } from "lucide-react";
import type { AlertItem } from "./AlertCard";
import styles from "@/src/features/dashboard/Dashboard.module.css";

function getTone(type?: string): "critical" | "warning" | "positive" {
  if (type === "danger") return "critical";
  if (type === "warning") return "warning";
  return "positive";
}

export default function DecisionAlertCard({ alert }: { alert: AlertItem }) {
  const [open, setOpen] = useState(false);
  const tone = getTone(alert.type);

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTileSmall} data-tone={tone}>
            {alert.type === "danger" ? (
              <AlertCircle size={17} aria-hidden="true" />
            ) : alert.type === "warning" ? (
              <Info size={17} aria-hidden="true" />
            ) : (
              <Zap size={17} aria-hidden="true" />
            )}
          </span>
          <div>
            <h3 className={styles.panelTitle} style={{ fontSize: "1.02rem" }}>
              {alert.title}
            </h3>
            <p className={styles.panelSubtitle}>{alert.summary || alert.why}</p>
          </div>
        </div>
        {alert.priority !== undefined && (
          <span className={styles.pill} data-tone={tone}>
            Priority {alert.priority}
          </span>
        )}
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 12 }}>
        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          {alert.impact && (
            <div className={styles.metricTile}>
              <span className={styles.metricLabel}>
                <TrendingUp size={13} aria-hidden="true" />
                Impact
              </span>
              <span style={{ fontSize: "0.9rem", fontWeight: 560 }}>{alert.impact}</span>
            </div>
          )}
          {alert.action && (
            <div className={styles.metricTileStage}>
              <span className={styles.metricLabel}>Recommended step</span>
              <span style={{ fontSize: "0.9rem", fontWeight: 580 }}>{alert.action}</span>
            </div>
          )}
        </div>

        {alert.meta && (
          <>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className={styles.quietButton}
              style={{ width: "fit-content" }}
              aria-expanded={open}
            >
              {open ? "Hide supporting metrics" : "View supporting metrics"}
              <ChevronDown
                size={15}
                aria-hidden="true"
                style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform 160ms ease" }}
              />
            </button>

            {open && (
              <div className={styles.fieldGroup}>
                <div className={styles.formGrid}>
                  {alert.meta.marginPercent !== undefined && (
                    <div className={styles.metricTile}>
                      <span className={styles.metricLabel}>Margin performance</span>
                      <span className={styles.metricValue}>
                        {alert.meta.marginPercent}%{" "}
                        <small style={{ fontSize: "0.78rem", color: "var(--muted)", fontWeight: 480 }}>
                          on {alert.meta.unitsSold} units
                        </small>
                      </span>
                    </div>
                  )}
                  {alert.meta.totalPending !== undefined && (
                    <div className={styles.metricTile} data-tone="critical">
                      <span className={styles.metricLabel}>Blocked capital</span>
                      <span className={styles.metricValue}>
                        ₹{alert.meta.totalPending.toLocaleString("en-IN")}{" "}
                        <small style={{ fontSize: "0.78rem", fontWeight: 480 }}>
                          ({alert.meta.oldestDays}d)
                        </small>
                      </span>
                    </div>
                  )}
                </div>

                {alert.meta.topDefaulters && alert.meta.topDefaulters.length > 0 && (
                  <div>
                    <p className={styles.metricLabel} style={{ marginBottom: 6 }}>
                      <ShieldCheck size={13} aria-hidden="true" />
                      Top pending parties
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {alert.meta.topDefaulters.map((d, i) => (
                        <span key={i} className={styles.pill}>
                          {d.partyName}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </article>
  );
}
