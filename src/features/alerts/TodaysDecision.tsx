"use client";

import { Target, Zap } from "lucide-react";
import DecisionAlertCard from "./DecisionAlertCard";
import type { AlertItem } from "./AlertCard";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export default function TodaysDecisions({ alerts }: { alerts: AlertItem[] }) {
  return (
    <section className={styles.healthPanel} aria-label="Today's priority decisions">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone="positive">
            <Target size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Today’s priority decisions</h2>
            <p className={styles.panelSubtitle}>
              Review these {alerts.length} prioritized signal{alerts.length === 1 ? "" : "s"} to improve operational performance.
            </p>
          </div>
        </div>
        <span className={styles.pill} data-tone="positive">
          <Zap size={13} aria-hidden="true" />
          Priority ranked
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14 }}>
        {alerts.map((alert, index) => (
          <DecisionAlertCard key={alert.title || index} alert={alert} />
        ))}
      </div>
    </section>
  );
}
