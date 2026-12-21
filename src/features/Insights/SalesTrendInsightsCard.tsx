"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Lightbulb,
  Package,
  TrendingUp,
} from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface TimelinePoint {
  date: string;
  sales: number;
  profit?: number;
}

interface ForecastDailyPoint {
  date: string;
  predictedSales: number;
}

interface ProductSignal {
  _id: string;
  sales: number;
}

export interface SalesInsightData {
  score?: number;
  summary?: {
    totalSales?: number;
    avgDailySales?: number;
  };
  growth?: {
    percentage?: number;
  };
  profitability?: {
    grossMargin?: number;
    profitPerUnit?: number;
  };
  inventoryImpact?: {
    inventoryToSalesDays?: number;
    stockValue?: number;
  };
  consistency?: {
    volatilityRatio?: number;
  };
  forecast?: {
    horizonDays?: number;
    confidence?: string;
    daily?: ForecastDailyPoint[];
    summary?: {
      expectedTotalSales?: number;
      expectedAvgDailySales?: number;
    };
  };
  timeline?: TimelinePoint[];
  productSignals?: ProductSignal[];
  risks?: string[];
}

function useCountUp(value: number, duration = 600) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    let start = 0;
    const stepTime = 16;
    const steps = Math.max(1, duration / stepTime);
    const inc = value / steps;

    const t = setInterval(() => {
      start += inc;
      if ((inc >= 0 && start >= value) || (inc < 0 && start <= value)) {
        setDisplay(value);
        clearInterval(t);
      } else {
        setDisplay(Math.round(start));
      }
    }, stepTime);

    return () => clearInterval(t);
  }, [value, duration]);

  return display;
}

const TOOLTIP_STYLE = {
  backgroundColor: "var(--surface)",
  borderRadius: "12px",
  border: "1px solid var(--line)",
  color: "var(--ink)",
  fontSize: "12px",
  padding: "8px 12px",
};

const DONUT_COLORS = ["#26543d", "#4f7f5e", "#7ea27c", "#b8cca0", "#b88a3d"];

type ChartMode = "curve" | "bar";

interface SalesChartPoint {
  date: string;
  sales?: number;
  previousSales?: number;
  prevDate?: string;
  forecast?: number;
}

interface MarginChartPoint {
  date: string;
  margin: number;
  previousMargin?: number;
  prevDate?: string;
}

interface TooltipEntry<T> {
  payload?: T;
}

function ChartTypeToggle({
  mode,
  onChange,
  label,
}: {
  mode: ChartMode;
  onChange: (next: ChartMode) => void;
  label: string;
}) {
  return (
    <div className={styles.tabGroup} role="group" aria-label={`${label} chart type`}>
      <button
        type="button"
        className={styles.tabButton}
        data-active={mode === "curve"}
        aria-pressed={mode === "curve"}
        onClick={() => onChange("curve")}
        style={{ minHeight: 32, padding: "4px 11px", fontSize: "0.78rem" }}
      >
        <TrendingUp size={14} aria-hidden="true" />
        Curve
      </button>
      <button
        type="button"
        className={styles.tabButton}
        data-active={mode === "bar"}
        aria-pressed={mode === "bar"}
        onClick={() => onChange("bar")}
        style={{ minHeight: 32, padding: "4px 11px", fontSize: "0.78rem" }}
      >
        <BarChart3 size={14} aria-hidden="true" />
        Bar
      </button>
    </div>
  );
}

function SalesTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipEntry<SalesChartPoint>[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ color: "var(--muted)", marginBottom: 6, fontWeight: 560 }}>{point.date}</p>
      <div style={{ display: "grid", gap: 4, fontVariantNumeric: "tabular-nums" }}>
        {point.sales !== undefined && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--ink)" }}>
              <span className={styles.legendDot} style={{ marginRight: 0, background: "var(--brand)" }} />
              Actual
            </span>
            <strong style={{ color: "var(--ink)" }}>₹{point.sales.toLocaleString("en-IN")}</strong>
          </div>
        )}
        {point.previousSales !== undefined && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted)" }}>
              <span className={styles.legendDot} style={{ marginRight: 0, background: "var(--warm-ink)" }} />
              Previous{point.prevDate ? ` (${point.prevDate})` : ""}
            </span>
            <strong style={{ color: "var(--warm-ink)" }}>
              ₹{point.previousSales.toLocaleString("en-IN")}
            </strong>
          </div>
        )}
        {point.forecast !== undefined && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted)" }}>
              <span className={styles.legendDot} style={{ marginRight: 0, background: "var(--muted)", opacity: 0.65 }} />
              Forecast
            </span>
            <strong style={{ color: "var(--ink)" }}>₹{point.forecast.toLocaleString("en-IN")}</strong>
          </div>
        )}
      </div>
    </div>
  );
}

function MarginTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipEntry<MarginChartPoint>[];
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;

  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ color: "var(--muted)", marginBottom: 6, fontWeight: 560 }}>{point.date}</p>
      <div style={{ display: "grid", gap: 4, fontVariantNumeric: "tabular-nums" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--ink)" }}>
            <span className={styles.legendDot} style={{ marginRight: 0, background: "var(--brand)" }} />
            Current
          </span>
          <strong style={{ color: "var(--ink)" }}>{point.margin.toFixed(1)}%</strong>
        </div>
        {point.previousMargin !== undefined && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--muted)" }}>
              <span className={styles.legendDot} style={{ marginRight: 0, background: "var(--warm-ink)" }} />
              Previous{point.prevDate ? ` (${point.prevDate})` : ""}
            </span>
            <strong style={{ color: "var(--warm-ink)" }}>{point.previousMargin.toFixed(1)}%</strong>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------ SALES HEALTH CARDS ------------------ */
export function SalesHealthCards({ data }: { data: SalesInsightData }) {
  const totalSales = useCountUp(data.summary?.totalSales ?? 0);
  const avgDaily = useCountUp(data.summary?.avgDailySales ?? 0);
  const score = useCountUp(data.score ?? 0);
  const growth = data.growth?.percentage ?? 0;

  const formattedAvg = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(avgDaily);

  return (
    <div className={styles.kpiGrid}>
      <article className={styles.kpiTile}>
        <p className={styles.kpiLabel}>Total sales</p>
        <p className={styles.kpiValue}>₹{totalSales.toLocaleString("en-IN")}</p>
        <p className={styles.panelSubtitle}>Avg/day {formattedAvg}</p>
      </article>

      <article className={styles.kpiTile}>
        <p className={styles.kpiLabel}>Growth</p>
        <p
          className={styles.kpiValue}
          style={{ color: growth >= 0 ? "var(--brand)" : "var(--risk)" }}
        >
          {growth}%
        </p>
        <p className={styles.panelSubtitle}>Period momentum</p>
      </article>

      <article className={styles.kpiTile}>
        <p className={styles.kpiLabel}>Gross margin</p>
        <p className={styles.kpiValue}>{data.profitability?.grossMargin ?? 0}%</p>
        <p className={styles.panelSubtitle}>
          ₹{(data.profitability?.profitPerUnit ?? 0).toFixed(2)} / unit
        </p>
      </article>

      <article className={styles.kpiTile}>
        <p className={styles.kpiLabel}>Inventory cover</p>
        <p className={styles.kpiValue}>{data.inventoryImpact?.inventoryToSalesDays ?? 0} days</p>
        <p className={styles.panelSubtitle}>
          Stock ₹{(data.inventoryImpact?.stockValue ?? 0).toLocaleString("en-IN")}
        </p>
      </article>

      <article className={styles.kpiTile}>
        <p className={styles.kpiLabel}>Sales volatility</p>
        <p className={styles.kpiValue}>{data.consistency?.volatilityRatio ?? 0}</p>
        <p className={styles.panelSubtitle}>Lower is steadier</p>
      </article>

      <article className={styles.kpiTile}>
        <span className={styles.pill} data-tone={score >= 75 ? "positive" : score >= 50 ? "warning" : "critical"}>
          Business health
        </span>
        <p className={styles.kpiValue}>{score}/100</p>
        <p className={styles.panelSubtitle}>Overall score</p>
      </article>

      {(data.risks?.length ?? 0) > 0 && (
        <div className={styles.errorBanner} style={{ gridColumn: "1 / -1", display: "grid", gap: 6 }}>
          <p style={{ fontWeight: 600 }}>Risks</p>
          <ul style={{ paddingLeft: 18, listStyle: "disc", fontSize: "0.88rem" }}>
            {data.risks?.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ------------------ SALES TREND ------------------ */
export function SalesTrendGraphCard({
  data,
  previousData,
}: {
  data: SalesInsightData;
  previousData?: SalesInsightData | null;
}) {
  const [chartMode, setChartMode] = useState<ChartMode>("curve");

  const prevTimeline = previousData?.timeline ?? [];
  const hasPrevious = prevTimeline.length > 0;

  const actualPoints: SalesChartPoint[] = (data.timeline ?? []).map((d, i) => {
    const prev = prevTimeline[i];
    return {
      date: d.date.slice(5),
      sales: d.sales,
      ...(prev ? { previousSales: prev.sales, prevDate: prev.date.slice(5) } : {}),
    };
  });

  const forecastPoints: SalesChartPoint[] = (data.forecast?.daily ?? []).map((d) => ({
    date: d.date.slice(5),
    forecast: d.predictedSales,
  }));

  const combinedData = [...actualPoints, ...forecastPoints];
  const totalForecast = data.forecast?.summary?.expectedTotalSales ?? 0;
  const horizonDays = data.forecast?.horizonDays ?? 0;

  return (
    <section className={styles.subCard} aria-label="Sales trend chart">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <TrendingUp size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle}>Sales trend</h3>
            <p className={styles.panelSubtitle}>
              Forecast: <strong style={{ color: "var(--ink)" }}>₹{totalForecast.toLocaleString("en-IN")}</strong>{" "}
              next {horizonDays} days
              {hasPrevious ? " · compared with previous period" : ""}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
          <div className={styles.legendRow}>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--brand)" }} />
              Actual
            </span>
            {hasPrevious && (
              <span>
                <span className={styles.legendDot} style={{ background: "var(--warm-ink)" }} />
                Previous
              </span>
            )}
            <span>
              <span className={styles.legendDot} style={{ background: "var(--muted)", opacity: 0.65 }} />
              Forecast
            </span>
          </div>

          <ChartTypeToggle mode={chartMode} onChange={setChartMode} label="Sales trend" />
        </div>
      </div>

      <div className={styles.panelBody}>
        <div style={{ height: 300, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === "curve" ? (
              <ComposedChart data={combinedData} margin={{ top: 8, right: 16, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="solicioPrevSalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--warm-ink)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--warm-ink)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--line)" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  tickFormatter={(value: number) => `₹${value >= 1000 ? `${(value / 1000).toFixed(0)}k` : value}`}
                />
                <Tooltip
                  content={<SalesTooltip />}
                  cursor={{ stroke: "var(--line)", strokeWidth: 1, strokeDasharray: "4 4" }}
                />
                {hasPrevious && (
                  <Area
                    type="monotone"
                    dataKey="previousSales"
                    name="Previous"
                    stroke="var(--warm-ink)"
                    strokeWidth={1.75}
                    strokeOpacity={0.8}
                    strokeDasharray="4 3"
                    fill="url(#solicioPrevSalesFill)"
                    fillOpacity={1}
                    dot={{ r: 2.5, fill: "var(--warm-ink)", fillOpacity: 0.7, strokeWidth: 0 }}
                    activeDot={{ r: 4.5, fill: "var(--warm-ink)", strokeWidth: 0 }}
                  />
                )}
                <Line
                  type="monotone"
                  dataKey="sales"
                  name="Actual"
                  stroke="var(--brand)"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: "var(--brand)", strokeWidth: 0 }}
                  activeDot={{ r: 5.5, fill: "var(--brand)", strokeWidth: 0 }}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="Forecast"
                  stroke="var(--muted)"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
              </ComposedChart>
            ) : (
              <BarChart
                data={combinedData}
                margin={{ top: 8, right: 16, bottom: 4, left: 0 }}
                barCategoryGap="24%"
                barGap={2}
              >
                <CartesianGrid stroke="var(--line)" strokeDasharray="4 4" vertical={false} />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  dy={8}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 12, fill: "var(--muted)" }}
                  tickFormatter={(value: number) => `₹${value >= 1000 ? `${(value / 1000).toFixed(0)}k` : value}`}
                />
                <Tooltip
                  content={<SalesTooltip />}
                  cursor={{ fill: "var(--wash)", fillOpacity: 0.55 }}
                />
                {hasPrevious && (
                  <Bar
                    dataKey="previousSales"
                    name="Previous"
                    fill="var(--warm-ink)"
                    fillOpacity={0.55}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                )}
                <Bar
                  dataKey="sales"
                  name="Actual"
                  stackId="current"
                  fill="var(--brand)"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="forecast"
                  name="Forecast"
                  stackId="current"
                  fill="var(--muted)"
                  fillOpacity={0.45}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}

/* ------------------ FORECAST SUMMARY ------------------ */
export function ForecastSummaryCard({ data }: { data: SalesInsightData }) {
  const total = useCountUp(data.forecast?.summary?.expectedTotalSales ?? 0);
  const avg = useCountUp(data.forecast?.summary?.expectedAvgDailySales ?? 0);
  const confidence = data.forecast?.confidence || "Medium";
  const growthPct = data.growth?.percentage ?? 0;

  const tone =
    confidence === "High" ? "positive" : confidence === "Medium" ? "warning" : "critical";

  return (
    <section className={styles.subCard} aria-label="Forecast summary">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <BarChart3 size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle}>Forecast</h3>
            <p className={styles.panelSubtitle}>Next {data.forecast?.horizonDays ?? 0} days</p>
          </div>
        </div>

        <span className={styles.pill} data-tone={tone}>
          {confidence} confidence
        </span>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 14, flex: 1 }}>
        <div className={styles.metricTileStage}>
          <span className={styles.metricLabel}>Expected revenue</span>
          <span
            className={styles.metricValue}
            style={{ fontSize: "clamp(1.65rem, 2.8vw, 2.35rem)" }}
          >
            ₹{total.toLocaleString("en-IN")}
          </span>
        </div>

        <div className={styles.healthBreakdownGrid} style={{ marginTop: 0 }}>
          <div className={styles.metricTile}>
            <span className={styles.metricLabel}>Daily average</span>
            <span className={styles.metricValue}>₹{avg.toLocaleString("en-IN")}</span>
          </div>
          <div className={styles.metricTile} data-tone={growthPct >= 0 ? "positive" : "critical"}>
            <span className={styles.metricLabel}>Period growth</span>
            <span className={styles.metricValue}>
              {growthPct >= 0 ? "+" : ""}
              {growthPct}%
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------ TOP PRODUCT DONUT ------------------ */
export function TopProductDonut({
  data,
  onViewInventory,
}: {
  data: SalesInsightData;
  onViewInventory?: () => void;
}) {
  const signals = data.productSignals ?? [];
  const hasData = signals.length > 0;
  const totalSales = hasData ? signals.reduce((acc, curr) => acc + curr.sales, 0) : 0;

  return (
    <section className={styles.subCard} aria-label="Top products">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <Package size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle}>Top products</h3>
            <p className={styles.panelSubtitle}>Contribution to total sales</p>
          </div>
        </div>

        {onViewInventory && (
          <button type="button" onClick={onViewInventory} className={styles.quietButton}>
            View inventory
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={styles.panelBody} style={{ flex: 1, display: "grid", alignItems: "center" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
            alignItems: "center",
            gap: 20,
          }}
        >
          <div style={{ position: "relative", height: 200, width: "100%" }}>
            {hasData ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={signals}
                      dataKey="sales"
                      nameKey="_id"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={4}
                      stroke="none"
                    >
                      {signals.map((_, i) => (
                        <Cell key={i} fill={DONUT_COLORS[i % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: "var(--ink)" }}
                      formatter={(value: number | string | undefined) => [
                        `₹${Number(value ?? 0).toLocaleString("en-IN")}`,
                        "Sales",
                      ]}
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
                  <span style={{ fontSize: "0.78rem", color: "var(--muted)" }}>Total</span>
                  <strong
                    style={{
                      fontSize: "1.18rem",
                      fontWeight: 610,
                      color: "var(--ink)",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    ₹{(totalSales / 1000).toFixed(1)}k
                  </strong>
                </div>
              </>
            ) : (
              <div
                style={{
                  height: "100%",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: "50%",
                  border: "2px dashed var(--line)",
                  color: "var(--muted)",
                  gap: 6,
                }}
              >
                <Package size={24} aria-hidden="true" />
                <span style={{ fontSize: "0.82rem" }}>No data</span>
              </div>
            )}
          </div>

          <div>
            {hasData ? (
              <ul style={{ display: "grid", gap: 10 }}>
                {signals.slice(0, 5).map((p, i) => {
                  const pct = totalSales > 0 ? ((p.sales / totalSales) * 100).toFixed(1) : "0.0";
                  return (
                    <li key={i} className={styles.detailRow}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                        <span
                          className={styles.legendDot}
                          style={{
                            marginRight: 0,
                            flexShrink: 0,
                            background: DONUT_COLORS[i % DONUT_COLORS.length],
                          }}
                        />
                        <span
                          style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            color: "var(--ink)",
                            fontWeight: 520,
                          }}
                        >
                          {p._id}
                        </span>
                      </span>
                      <span className={styles.detailVal}>{pct}%</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className={styles.panelSubtitle}>No sales recorded for this period.</p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------ ACTION SUGGESTIONS ------------------ */
export function ActionSuggestionCard({ data }: { data: SalesInsightData }) {
  const actions: { message: string; type: "warning" | "success" }[] = [];

  if ((data.consistency?.volatilityRatio ?? 0) > 0.9)
    actions.push({ message: "Sales are volatile. Plan upcoming purchases cautiously.", type: "warning" });

  if ((data.inventoryImpact?.inventoryToSalesDays ?? 0) > 60)
    actions.push({ message: "Inventory cover exceeds 60 days. Consider freeing working capital.", type: "warning" });

  if ((data.profitability?.grossMargin ?? 100) < 8)
    actions.push({ message: "Gross margin is below 8%. Review pricing or supplier costs.", type: "warning" });

  if ((data.inventoryImpact?.stockValue ?? 0) > 500000)
    actions.push({ message: "High stock value locked in inventory. Review slow-moving items.", type: "warning" });

  const isHealthy = actions.length === 0;
  if (isHealthy) {
    actions.push({
      message: "Sales, margins, and inventory balance are within healthy ranges.",
      type: "success",
    });
  }

  return (
    <section className={styles.subCard} aria-label="Recommended actions">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile} data-tone={isHealthy ? "positive" : "warning"}>
            {isHealthy ? (
              <CheckCircle2 size={20} aria-hidden="true" />
            ) : (
              <Lightbulb size={20} aria-hidden="true" />
            )}
          </span>
          <div>
            <h3 className={styles.panelTitle}>
              {isHealthy ? "Looking steady" : "Recommended actions"}
            </h3>
            <p className={styles.panelSubtitle}>
              {isHealthy ? "No immediate interventions flagged" : "Based on this period’s signals"}
            </p>
          </div>
        </div>
      </div>

      <div className={styles.panelBody} style={{ display: "grid", gap: 10, flex: 1, alignContent: "start" }}>
        {actions.map((a, i) => (
          <div
            key={i}
            className={styles.metricTileRow}
            data-tone={a.type === "success" ? "positive" : "warning"}
            style={{ justifyContent: "flex-start" }}
          >
            {a.type === "success" ? (
              <CheckCircle2 size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
            ) : (
              <AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0 }} />
            )}
            <span style={{ fontSize: "0.9rem", lineHeight: 1.4 }}>{a.message}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------ MARGIN TREND ------------------ */
export function MarginTrendGraph({
  data,
  previousData,
}: {
  data: SalesInsightData;
  previousData?: SalesInsightData | null;
}) {
  const [chartMode, setChartMode] = useState<ChartMode>("curve");

  const prevTimeline = previousData?.timeline ?? [];
  const hasPrevious = prevTimeline.length > 0;

  const chartData: MarginChartPoint[] = (data.timeline ?? []).map((d, i) => {
    const prev = prevTimeline[i];
    const margin = d.sales > 0 ? ((d.profit ?? 0) / d.sales) * 100 : 0;
    const previousMargin = prev
      ? prev.sales > 0
        ? ((prev.profit ?? 0) / prev.sales) * 100
        : 0
      : undefined;

    return {
      date: d.date.slice(5),
      margin,
      ...(prev ? { previousMargin, prevDate: prev.date.slice(5) } : {}),
    };
  });

  const currentMargin = data.profitability?.grossMargin ?? 0;

  return (
    <section className={styles.subCard} aria-label="Profit margin trend">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <TrendingUp size={20} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle}>Profit margin</h3>
            <p className={styles.panelSubtitle}>
              Average across selected period
              {hasPrevious ? " · vs previous" : ""}
            </p>
          </div>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14 }}>
          <ChartTypeToggle mode={chartMode} onChange={setChartMode} label="Profit margin" />
          <strong className={styles.subCardScore} style={{ fontSize: "1.6rem" }}>
            {currentMargin}%
          </strong>
        </div>
      </div>

      <div className={styles.panelBody} style={{ flex: 1, display: "grid", gap: 10 }}>
        {hasPrevious && (
          <div className={styles.legendRow} style={{ justifyContent: "flex-end" }}>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--brand)" }} />
              Current
            </span>
            <span>
              <span className={styles.legendDot} style={{ background: "var(--warm-ink)" }} />
              Previous
            </span>
          </div>
        )}

        <div style={{ height: 220, width: "100%" }}>
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === "curve" ? (
              <AreaChart data={chartData} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="solicioMarginFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart)" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="var(--chart)" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="solicioPrevMarginFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--warm-ink)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--warm-ink)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--line)" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <Tooltip
                  content={<MarginTooltip />}
                  cursor={{ stroke: "var(--line)", strokeWidth: 1, strokeDasharray: "4 4" }}
                />
                {hasPrevious && (
                  <Area
                    type="monotone"
                    dataKey="previousMargin"
                    name="Previous"
                    stroke="var(--warm-ink)"
                    strokeWidth={1.75}
                    strokeOpacity={0.8}
                    strokeDasharray="4 3"
                    fillOpacity={1}
                    fill="url(#solicioPrevMarginFill)"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="margin"
                  name="Current"
                  stroke="var(--brand)"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#solicioMarginFill)"
                />
              </AreaChart>
            ) : (
              <BarChart
                data={chartData}
                margin={{ top: 8, right: 12, bottom: 4, left: 0 }}
                barCategoryGap="24%"
                barGap={2}
              >
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--line)" />
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                  dy={8}
                />
                <YAxis
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 12 }}
                />
                <Tooltip
                  content={<MarginTooltip />}
                  cursor={{ fill: "var(--wash)", fillOpacity: 0.55 }}
                />
                {hasPrevious && (
                  <Bar
                    dataKey="previousMargin"
                    name="Previous"
                    fill="var(--warm-ink)"
                    fillOpacity={0.55}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                )}
                <Bar
                  dataKey="margin"
                  name="Current"
                  fill="var(--brand)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={24}
                />
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  );
}
