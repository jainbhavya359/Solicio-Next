"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUpRight, CheckCircle2, ChevronDown, ChevronUp, Package } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

type Severity = "CRITICAL" | "MEDIUM" | "LOW";

interface StockAlert {
  product: string;
  unit: string;
  quantity: number;
  avgDailySales: number;
  daysLeft: number | null;
  severity: Severity;
  reason: string;
  status: string;
}

interface NoAlertExplanation {
  product: string;
  unit: string;
  message: string;
}

function severityTone(severity: Severity): "critical" | "warning" {
  return severity === "CRITICAL" ? "critical" : "warning";
}

export default function StockAlertSmart({
  data,
}: {
  data: {
    alerts: { count: number; products: StockAlert[] };
    noAlerts: NoAlertExplanation[];
  } | null;
}) {
  const [open, setOpen] = useState(false);

  if (!data) return null;

  const hasAlerts = data.alerts.count > 0;

  return (
    <section className={styles.tableCard} aria-label="Inventory stock alerts">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={styles.disclosureHeader}
        aria-expanded={open}
      >
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone={hasAlerts ? "warning" : "positive"}>
            {hasAlerts ? (
              <AlertTriangle size={19} aria-hidden="true" />
            ) : (
              <CheckCircle2 size={19} aria-hidden="true" />
            )}
          </span>
          <div>
            <h3 className={styles.panelTitle}>Inventory signals</h3>
            <p className={styles.panelSubtitle}>
              {hasAlerts
                ? `${data.alerts.count} product${data.alerts.count > 1 ? "s" : ""} requiring attention`
                : "All stock levels are healthy"}
            </p>
          </div>
        </div>

        <span className={styles.pill} data-tone={hasAlerts ? "warning" : "positive"}>
          {open ? "Hide" : "Details"}
          {open ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </span>
      </button>

      {open && (
        <div className={styles.panelBody} style={{ borderTop: "1px solid var(--line)", display: "grid", gap: 12 }}>
          {hasAlerts ? (
            <>
              <div style={{ display: "grid", gap: 10 }}>
                {data.alerts.products.map((p) => {
                  const tone = severityTone(p.severity);
                  const percent =
                    p.daysLeft === null ? 0 : Math.max(5, Math.min(100, (1 - p.daysLeft / 30) * 100));
                  return (
                    <article key={`${p.product}-${p.unit}`} className={styles.fieldGroup}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                          <span className={styles.iconTileSmall} data-tone={tone}>
                            <Package size={16} aria-hidden="true" />
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <h4 style={{ fontWeight: 590, textTransform: "capitalize" }}>{p.product}</h4>
                            <p className={styles.fieldHint}>{p.unit}</p>
                          </div>
                        </div>
                        <span className={styles.pill} data-tone={tone}>
                          {p.severity.toLowerCase()}
                        </span>
                      </div>

                      <div className={styles.kpiGrid}>
                        <div className={styles.metricTile} data-tone={tone}>
                          <span className={styles.metricLabel}>Days left</span>
                          <span className={styles.metricValue}>{p.daysLeft ?? "—"}</span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>In stock</span>
                          <span className={styles.metricValue}>{p.quantity}</span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Daily velocity</span>
                          <span className={styles.metricValue}>{p.avgDailySales.toFixed(1)}/d</span>
                        </div>
                        <div className={styles.metricTile}>
                          <span className={styles.metricLabel}>Status</span>
                          <span style={{ fontSize: "0.88rem", fontWeight: 560 }}>{p.status}</span>
                        </div>
                      </div>

                      <div className={styles.velocityTrack} style={{ height: 6 }}>
                        <div
                          style={{
                            width: `${percent}%`,
                            background: tone === "critical" ? "var(--risk)" : "var(--warm-ink)",
                          }}
                        />
                      </div>

                      <p className={styles.fieldHint} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <AlertTriangle size={13} aria-hidden="true" style={{ color: "var(--warm-ink)", flexShrink: 0 }} />
                        {p.reason}
                      </p>
                    </article>
                  );
                })}
              </div>

              {data.noAlerts.length > 0 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, paddingTop: 6 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.86rem", color: "var(--brand)", fontWeight: 550 }}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    {data.noAlerts.length} product{data.noAlerts.length === 1 ? "" : "s"} healthy
                  </span>
                  <Link href="/inventory" className={styles.quietButton} style={{ minHeight: 34, padding: "4px 12px" }}>
                    Manage inventory
                    <ArrowUpRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className={styles.noticeCard} data-tone="positive">
              <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>All stocked products have healthy coverage.</span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
