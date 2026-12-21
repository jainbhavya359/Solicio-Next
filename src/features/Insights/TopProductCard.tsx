"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import { ArrowDownRight, ArrowUpRight, Calendar, Package, Search } from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

type ProductSignal = {
  _id: string;
  sales: number;
  qty: number;
};

export default function TopProductsCard() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return formatLocalDateYMD(d);
  });
  const [toDate, setToDate] = useState(() => formatLocalDateYMD(new Date()));
  const [products, setProducts] = useState<ProductSignal[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!email) return;

    const controller = new AbortController();
    const fetchTopProducts = async () => {
      setLoading(true);
      try {
        const res = await axios.get("/api/insights/sales-trend", {
          params: { email, from: fromDate, to: toDate },
          signal: controller.signal,
        });
        setProducts(res.data.productSignals || []);
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error("Failed to fetch top products", err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchTopProducts();
    return () => controller.abort();
  }, [email, fromDate, toDate]);

  const avgSales =
    products.length > 0
      ? products.reduce((s, p) => s + p.sales, 0) / products.length
      : 0;

  return (
    <section className={styles.subCard} aria-label="Top products by sales">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <Package size={19} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle}>Top products</h3>
            <p className={styles.panelSubtitle}>Sales performance by SKU</p>
          </div>
        </div>

        <div className={styles.filterFields}>
          <label className={styles.filterLabel}>
            <Calendar size={14} aria-hidden="true" />
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={styles.filterInput}
              aria-label="From date"
            />
          </label>
          <label className={styles.filterLabel}>
            <span>to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={styles.filterInput}
              aria-label="To date"
            />
          </label>
        </div>
      </div>

      <div className={styles.panelBody}>
        {loading ? (
          <div className={styles.loadingBox} style={{ border: 0 }} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            <span>Loading top products…</span>
          </div>
        ) : products.length === 0 ? (
          <div className={styles.emptyCard} style={{ border: 0 }}>
            <Search size={24} aria-hidden="true" />
            <p style={{ fontWeight: 560, color: "var(--ink)" }}>No sales data found</p>
            <p>Adjust the date range to inspect product performance.</p>
          </div>
        ) : (
          <ul style={{ display: "grid", gap: 8 }}>
            {products.map((p) => {
              const trending = p.sales >= avgSales;
              return (
                <li key={p._id} className={styles.metricTileRow}>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                    <span className={styles.iconTileSmall}>
                      <Package size={15} aria-hidden="true" />
                    </span>
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontWeight: 570, textTransform: "capitalize", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {p._id}
                      </p>
                      <p className={styles.fieldHint}>
                        {p.qty.toLocaleString("en-IN")} units sold
                      </p>
                    </div>
                  </div>

                  <div style={{ textAlign: "right", flexShrink: 0 }}>
                    <p className={styles.metricValue}>₹{p.sales.toLocaleString("en-IN")}</p>
                    <span className={styles.pill} data-tone={trending ? "positive" : "critical"} style={{ marginTop: 4 }}>
                      {trending ? (
                        <ArrowUpRight size={12} aria-hidden="true" />
                      ) : (
                        <ArrowDownRight size={12} aria-hidden="true" />
                      )}
                      {trending ? "Above avg" : "Below avg"}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
