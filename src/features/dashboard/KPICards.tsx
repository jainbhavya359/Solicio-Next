"use client";

import {
  ArrowDownRight,
  ArrowUpRight,
  IndianRupee,
  Package,
  ShoppingCart,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import type { DashboardKPIs } from "@/src/lib/api/dashboard";
import styles from "./Dashboard.module.css";

function KPITile({
  icon: Icon,
  title,
  value,
  pct,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
  pct: number;
}) {
  const up = pct >= 0;

  return (
    <article className={styles.kpiTile}>
      <div className={styles.kpiTop}>
        <span className={styles.iconTile}>
          <Icon size={20} aria-hidden="true" />
        </span>
        <span className={styles.pill} data-tone={up ? "positive" : "critical"}>
          {up ? (
            <ArrowUpRight size={13} aria-hidden="true" />
          ) : (
            <ArrowDownRight size={13} aria-hidden="true" />
          )}
          {Math.abs(pct)}%
        </span>
      </div>

      <div>
        <p className={styles.kpiLabel}>{title}</p>
        <p className={styles.kpiValue}>{value}</p>
      </div>
    </article>
  );
}

export default function KPICards({ data }: { data?: DashboardKPIs | null }) {
  if (!data) return null;

  return (
    <div className={styles.kpiGrid} aria-label="Key metrics">
      <KPITile
        icon={IndianRupee}
        title="Total revenue"
        value={`₹${data.revenue.value.toLocaleString("en-IN")}`}
        pct={data.revenue.pct}
      />
      <KPITile
        icon={TrendingUp}
        title="Net profit"
        value={`₹${data.profit.value.toLocaleString("en-IN")}`}
        pct={data.profit.pct}
      />
      <KPITile
        icon={Package}
        title="Total inventory"
        value={data.inventory.value.toLocaleString("en-IN")}
        pct={data.inventory.pct}
      />
      <KPITile
        icon={ShoppingCart}
        title="Total orders"
        value={data.orders.value.toLocaleString("en-IN")}
        pct={data.orders.pct}
      />
    </div>
  );
}
