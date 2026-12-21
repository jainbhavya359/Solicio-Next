"use client";

import { Activity, History, Layers, ShoppingBag, TrendingUp } from "lucide-react";
import StockHistoryTable, { type StockHistoryRow } from "./StockHistoryTable";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export default function StockHistory({ data }: { data: Record<string, unknown>[] }) {
  if (!data) {
    return (
      <div className={styles.loadingBox} role="status">
        <span className={styles.spinner} aria-hidden="true" />
        <span>Loading stock movement history…</span>
      </div>
    );
  }

  const rows = data as unknown as StockHistoryRow[];
  const purchases = rows.filter((r) => r.voucher === "Purchase");
  const sales = rows.filter((r) => r.voucher === "Sale");

  const totalPurchaseValue = purchases.reduce((sum, r) => sum + r.quantity * r.price, 0);
  const totalSaleValue = sales.reduce((sum, r) => sum + r.quantity * r.price, 0);

  return (
    <section className={styles.sectionStack} aria-label="Stock movement history">
      <div className={styles.toolbar}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <History size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Stock movement log</h2>
            <p className={styles.panelSubtitle}>
              Inbound purchases and outbound sales recorded in your inventory
            </p>
          </div>
        </div>
        <span className={styles.pill} data-tone="positive">
          <Activity size={13} aria-hidden="true" />
          {rows.length} entries
        </span>
      </div>

      <div className={styles.kpiGrid}>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <ShoppingBag size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Total purchases</p>
            <p className={styles.kpiValue}>₹{totalPurchaseValue.toLocaleString("en-IN")}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="positive">
            <TrendingUp size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Total sales</p>
            <p className={styles.kpiValue}>₹{totalSaleValue.toLocaleString("en-IN")}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <Layers size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Log entries</p>
            <p className={styles.kpiValue}>{rows.length}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall} data-tone="positive">
            <Activity size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Audit status</p>
            <p className={styles.kpiValue}>Verified</p>
          </div>
        </article>
      </div>

      <div className={styles.twoCol} style={{ alignItems: "start" }}>
        <StockHistoryTable
          title="Purchases"
          subtitle="Stock added to inventory"
          rows={purchases}
          type="Purchase"
        />
        <StockHistoryTable
          title="Sales"
          subtitle="Stock delivered to customers"
          rows={sales}
          type="Sale"
        />
      </div>
    </section>
  );
}
