"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { AlertTriangle, Bell, CheckCircle2, ShieldCheck, Target, Zap } from "lucide-react";
import AlertCard, { type AlertItem } from "./AlertCard";
import TodaysDecisions from "./TodaysDecision";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface HealthSignal {
  summary?: string;
  confidence?: string;
}

export default function AlertsFeed({ email }: { email: string }) {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [health, setHealth] = useState<HealthSignal[]>([]);
  const [loadedEmail, setLoadedEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loading = Boolean(email) && loadedEmail !== email;

  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();

    axios
      .get("/api/alerts", { params: { email }, signal: controller.signal })
      .then((res) => {
        setAlerts(res.data.alerts || []);
        setHealth(res.data.healthSignals || []);
        setError(null);
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        setError("Unable to load alerts right now.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadedEmail(email);
      });

    return () => controller.abort();
  }, [email]);

  if (loading) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Analyzing business signals…</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.errorBanner} role="alert">
        <span>{error}</span>
      </div>
    );
  }

  const criticalCount = alerts.filter((a) => a.type === "danger").length;

  if (alerts.length === 0) {
    return (
      <section className={styles.healthPanel} aria-label="Alerts status">
        <div className={styles.panelHeader}>
          <div className={styles.panelHeaderLeft}>
            <span className={styles.iconTile} data-tone="positive">
              <ShieldCheck size={20} aria-hidden="true" />
            </span>
            <div>
              <h3 className={styles.panelTitle}>Operations look clear</h3>
              <p className={styles.panelSubtitle}>No actionable alerts flagged today</p>
            </div>
          </div>
          <span className={styles.pill} data-tone="positive">
            All clear
          </span>
        </div>

        {health.length > 0 && (
          <div className={styles.panelBody}>
            <div className={styles.twoCol}>
              {health.map((h, i) => (
                <div key={i} className={styles.metricTileRow} style={{ justifyContent: "flex-start" }}>
                  <CheckCircle2 size={16} aria-hidden="true" style={{ color: "var(--brand)", flexShrink: 0 }} />
                  <div>
                    <p style={{ fontSize: "0.9rem", fontWeight: 540 }}>{h.summary}</p>
                    {h.confidence && <p className={styles.fieldHint}>{h.confidence} confidence</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className={styles.sectionStack}>
      <div className={styles.toolbar}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <Bell size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Prioritized alerts feed</h2>
            <p className={styles.panelSubtitle}>
              Operational signals and recommended actions for your business
            </p>
          </div>
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <article className={styles.kpiTile}>
          <div className={styles.kpiTop}>
            <span className={styles.iconTileSmall} data-tone="warning">
              <Zap size={16} aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className={styles.kpiLabel}>Pending actions</p>
            <p className={styles.kpiValue}>{alerts.length}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <div className={styles.kpiTop}>
            <span className={styles.iconTileSmall} data-tone="critical">
              <AlertTriangle size={16} aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className={styles.kpiLabel}>Critical issues</p>
            <p className={styles.kpiValue}>{criticalCount}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <div className={styles.kpiTop}>
            <span className={styles.iconTileSmall} data-tone="positive">
              <ShieldCheck size={16} aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className={styles.kpiLabel}>Healthy signals</p>
            <p className={styles.kpiValue}>{health.length}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <div className={styles.kpiTop}>
            <span className={styles.iconTileSmall}>
              <Target size={16} aria-hidden="true" />
            </span>
          </div>
          <div>
            <p className={styles.kpiLabel}>Monitoring</p>
            <p className={styles.kpiValue}>Active</p>
          </div>
        </article>
      </div>

      <div className={styles.sectionStack}>
        {alerts.map((alert, i) => (
          <AlertCard key={i} alert={alert} />
        ))}
      </div>

      {health.length > 0 && (
        <section className={styles.healthPanel}>
          <div className={styles.panelHeader}>
            <div className={styles.panelHeaderLeft}>
              <span className={styles.iconTile} data-tone="positive">
                <ShieldCheck size={19} aria-hidden="true" />
              </span>
              <div>
                <h3 className={styles.panelTitle}>Healthy signals</h3>
                <p className={styles.panelSubtitle}>Areas performing within target thresholds</p>
              </div>
            </div>
          </div>
          <div className={styles.panelBody}>
            <div className={styles.threeCol}>
              {health.map((h, i) => (
                <div key={i} className={styles.metricTileRow} style={{ justifyContent: "flex-start" }}>
                  <CheckCircle2 size={15} aria-hidden="true" style={{ color: "var(--brand)", flexShrink: 0 }} />
                  <span style={{ fontSize: "0.88rem" }}>{h.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <TodaysDecisions alerts={alerts} />
    </div>
  );
}
