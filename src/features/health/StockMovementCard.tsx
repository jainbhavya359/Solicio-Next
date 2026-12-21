"use client";

import { AlertTriangle, CheckCircle2, Clock, TrendingUp } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface StockMovementItem {
  product: string;
  unit: string;
  daysSinceLastSale: number | null;
  score: number;
  category?: "fast" | "warming" | "slow" | "dead" | "never-sold";
}

interface Props {
  stockMovementScore?: number;
  productCount?: number;
  slowStockPct?: number;
  slowMovingCount?: number;
  deadStockCount?: number;
  breakdown?: StockMovementItem[];
}

export default function StockMovementCard({
  stockMovementScore = 0,
  productCount = 0,
  slowStockPct = 0,
  slowMovingCount = 0,
  deadStockCount = 0,
  breakdown = [],
}: Props) {
  const tone =
    stockMovementScore >= 20 ? "positive" : stockMovementScore >= 10 ? "warning" : "critical";
  const healthLabel =
    stockMovementScore >= 20 ? "Healthy" : stockMovementScore >= 10 ? "Slowing" : "Stagnant";

  const fast = breakdown.filter((b) => b.category === "fast");
  const warming = breakdown.filter((b) => b.category === "warming");
  const slow = breakdown.filter((b) => b.category === "slow" || b.category === "dead");
  const totalTracked = fast.length + warming.length + slow.length || 1;

  return (
    <article className={styles.subCard}>
      <div className={styles.panelHeader}>
        <div>
          <p className={styles.panelSubtitle}>Stock movement</p>
          <p className={styles.subCardScore}>
            {stockMovementScore} <small>/ 30</small>
          </p>
        </div>

        <span className={styles.pill} data-tone={tone}>
          {stockMovementScore >= 20 ? (
            <CheckCircle2 size={13} aria-hidden="true" />
          ) : (
            <AlertTriangle size={13} aria-hidden="true" />
          )}
          {healthLabel}
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14, flex: 1 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
            gap: 8,
          }}
        >
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Products</span>
            <span className={styles.metricValue}>{productCount}</span>
          </div>
          <div className={styles.metricTile} data-tone={slowMovingCount > 0 ? "warning" : undefined}>
            <span className={styles.metricLabel}>Slow</span>
            <span className={styles.metricValue}>{slowMovingCount}</span>
          </div>
          <div className={styles.metricTile} data-tone={deadStockCount > 0 ? "critical" : undefined}>
            <span className={styles.metricLabel}>Dead</span>
            <span className={styles.metricValue}>{deadStockCount}</span>
          </div>
        </div>

        <div style={{ display: "grid", gap: 8 }}>
          <p className={styles.metricLabel}>Velocity mix</p>
          <div className={styles.velocityTrack}>
            <div
              style={{
                width: `${(fast.length / totalTracked) * 100}%`,
                background: "var(--brand)",
              }}
            />
            <div
              style={{
                width: `${(warming.length / totalTracked) * 100}%`,
                background: "var(--warm-ink)",
              }}
            />
            <div
              style={{
                width: `${(slow.length / totalTracked) * 100}%`,
                background: "var(--risk)",
              }}
            />
          </div>
          <div className={styles.legendRow}>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--brand)" }} />
              Fast ({fast.length})
            </span>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--warm-ink)" }} />
              Warming ({warming.length})
            </span>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--risk)" }} />
              Slow ({slow.length})
            </span>
          </div>
        </div>

        <div
          className={styles.metricTileRow}
          data-tone={slowStockPct > 0 ? "warning" : "positive"}
          style={{ justifyContent: "flex-start" }}
        >
          {slowStockPct > 0 ? (
            <AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
          ) : (
            <CheckCircle2 size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
          )}
          <span style={{ fontSize: "0.87rem", lineHeight: 1.4 }}>
            {slowStockPct > 0
              ? `${slowStockPct}% of inventory value is tied up in slow-moving items.`
              : "All stocked products are moving within healthy timeframes."}
          </span>
        </div>
      </div>

      {fast.length > 0 && (
        <div className={styles.panelFooter}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, minWidth: 0 }}>
            <TrendingUp size={15} aria-hidden="true" style={{ color: "var(--brand)", flexShrink: 0 }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              Top mover: <strong style={{ color: "var(--ink)" }}>{fast[0].product}</strong>
            </span>
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
            <Clock size={13} aria-hidden="true" />
            {fast[0].daysSinceLastSale}d ago
          </span>
        </div>
      )}
    </article>
  );
}
