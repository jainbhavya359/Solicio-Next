"use client";

import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  Package,
  ShieldCheck,
  TrendingDown,
} from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface SlowMovingItem {
  product: string;
  unit: string;
  quantity: number;
  value: number;
  daysSinceLastSale: number | null;
  category: "slow" | "dead";
}

interface Props {
  slowMovingCount: number;
  slowStockValue: number;
  slowMoving: SlowMovingItem[];
  open: boolean;
  onToggle: () => void;
}

export default function SlowMovingStockView({
  slowMovingCount,
  slowStockValue,
  slowMoving,
  open,
  onToggle,
}: Props) {
  const isHealthy = slowMovingCount === 0;
  const avgStallDays =
    slowMoving.length > 0
      ? Math.round(
          slowMoving.reduce((acc, item) => acc + (item.daysSinceLastSale || 0), 0) /
            slowMoving.length
        )
      : 0;

  return (
    <section className={styles.sectionStack} aria-label="Slow-moving stock analysis">
      <div className={styles.toolbar}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone={isHealthy ? "positive" : "warning"}>
            <Layers size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Slow-moving stock</h2>
            <p className={styles.panelSubtitle}>
              Identify stagnant inventory and free up working capital
            </p>
          </div>
        </div>

        {!isHealthy && (
          <button
            type="button"
            onClick={onToggle}
            className={styles.quietButton}
            aria-expanded={open}
          >
            {open ? "Hide breakdown" : "Review stalled stock"}
            {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>
        )}
      </div>

      <div className={styles.kpiGrid}>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="warning">
            <Package size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Stalled SKUs</p>
            <p className={styles.kpiValue}>{slowMovingCount}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="critical">
            <TrendingDown size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Value at risk</p>
            <p className={styles.kpiValue}>₹{slowStockValue.toLocaleString("en-IN")}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <ShieldCheck size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Avg stall days</p>
            <p className={styles.kpiValue}>{avgStallDays}d</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone={isHealthy ? "positive" : "warning"}>
            <CheckCircle2 size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Turnover status</p>
            <p className={styles.kpiValue}>{isHealthy ? "Healthy" : "Needs review"}</p>
          </div>
        </article>
      </div>

      {!isHealthy && open && (
        <div className={styles.sectionStack}>
          <div className={styles.tableCard}>
            <div className={styles.resultsTableWrap}>
              <table className={styles.resultsTable}>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>In stock</th>
                    <th style={{ textAlign: "right" }}>Value</th>
                    <th>Stall duration</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {slowMoving.map((item) => {
                    const isDead = item.category === "dead";
                    return (
                      <tr key={`${item.product}-${item.unit}`}>
                        <td>
                          <div style={{ fontWeight: 570, textTransform: "capitalize" }}>{item.product}</div>
                          <div className={styles.fieldHint}>{item.unit}</div>
                        </td>
                        <td>
                          {item.quantity} <span className={styles.fieldHint}>{item.unit}</span>
                        </td>
                        <td style={{ textAlign: "right", color: "var(--risk)", fontWeight: 580 }}>
                          ₹{item.value.toLocaleString("en-IN")}
                        </td>
                        <td>
                          <div style={{ display: "grid", gap: 4 }}>
                            <span style={{ fontSize: "0.86rem" }}>
                              {item.daysSinceLastSale === null ? "Never sold" : `${item.daysSinceLastSale} days`}
                            </span>
                            <div className={styles.velocityTrack} style={{ height: 5, maxWidth: 110 }}>
                              <div
                                style={{
                                  width: `${Math.min(100, ((item.daysSinceLastSale || 90) / 90) * 100)}%`,
                                  background: isDead ? "var(--risk)" : "var(--warm-ink)",
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className={styles.pill} data-tone={isDead ? "critical" : "warning"}>
                            {isDead ? "Dead stock" : "Slow moving"}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <Link
                            href={`/inventory?action=sale&product=${encodeURIComponent(item.product)}`}
                            className={styles.quietButton}
                            style={{ minHeight: 34, padding: "4px 12px" }}
                          >
                            Record sale
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={styles.noticeCard} data-tone="warning">
            <AlertTriangle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <p style={{ fontWeight: 590 }}>Working capital recommendation</p>
              <p style={{ fontSize: "0.88rem", marginTop: 2 }}>
                Consider bundling or discounting stagnant stock to free up{" "}
                <strong>₹{slowStockValue.toLocaleString("en-IN")}</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {isHealthy && (
        <div className={styles.noticeCard} data-tone="positive">
          <CheckCircle2 size={18} aria-hidden="true" style={{ flexShrink: 0 }} />
          <span>All stocked items are moving within healthy timeframes.</span>
        </div>
      )}
    </section>
  );
}
