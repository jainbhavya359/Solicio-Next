"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import styles from "@/src/features/dashboard/Dashboard.module.css";

const COLORS = [
  "#26543d", // COGS
  "#b88a3d", // Expenses
  "#8b3540", // Write-downs
  "#4f7f5e", // Net profit
];

type ProfitSummary = {
  cogs: number;
  expenses: number;
  inventoryWriteDowns: number;
  netProfit: number;
  sales: number;
};

export default function ProfitLossWheel({ summary }: { summary: ProfitSummary }) {
  const data = [
    { name: "COGS", value: Math.max(summary.cogs, 0) },
    { name: "Operating expenses", value: Math.max(summary.expenses, 0) },
    { name: "Inventory write-downs", value: Math.max(summary.inventoryWriteDowns, 0) },
    { name: "Net profit", value: Math.max(summary.netProfit, 0) },
  ];

  const totalSales = Math.max(summary.sales, 0);
  const hasSlices = data.some((d) => d.value > 0);

  return (
    <section className={styles.subCard} aria-label="Profit distribution">
      <div className={styles.panelHeader}>
        <div>
          <h3 className={styles.panelTitle}>Profit distribution</h3>
          <p className={styles.panelSubtitle}>How revenue splits across costs and profit</p>
        </div>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 18 }}>
        <div style={{ position: "relative", height: 260, width: "100%" }}>
          {hasSlices ? (
            <>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="60%"
                    outerRadius="88%"
                    paddingAngle={4}
                    stroke="none"
                    cornerRadius={5}
                  >
                    {data.map((_, i) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--surface)",
                      borderRadius: 12,
                      border: "1px solid var(--line)",
                      color: "var(--ink)",
                      fontSize: 12,
                    }}
                    itemStyle={{ color: "var(--ink)" }}
                    formatter={(v: number | string | undefined) => `₹${Number(v ?? 0).toLocaleString("en-IN")}`}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Total sales</span>
                <strong
                  style={{
                    fontSize: "1.45rem",
                    fontWeight: 620,
                    color: "var(--ink)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  ₹{(totalSales / 1000).toFixed(1)}k
                </strong>
              </div>
            </>
          ) : (
            <div className={styles.emptyCard} style={{ height: "100%" }}>
              No revenue or expense activity for this period.
            </div>
          )}
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          {data.map((d, i) => {
            const pct = totalSales > 0 ? Math.min((d.value / totalSales) * 100, 100) : 0;
            return (
              <div key={d.name} className={styles.metricTile} style={{ gap: 6 }}>
                <span className={styles.metricLabel}>
                  <span
                    className={styles.legendDot}
                    style={{ background: COLORS[i], marginRight: 0 }}
                  />
                  {d.name}
                </span>
                <span className={styles.metricValue}>₹{d.value.toLocaleString("en-IN")}</span>
                <div className={styles.velocityTrack} style={{ height: 5 }}>
                  <div style={{ width: `${pct}%`, background: COLORS[i] }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
