"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import {
  ArrowDownRight,
  ArrowUpRight,
  Box,
  Calendar,
  Layers,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

interface ValuationRow {
  product: string;
  unit: string;
  quantity: number;
  rate: number;
  value: number;
}

interface RowDelta {
  product: string;
  unit: string;
  openQty: number;
  closeQty: number;
  openValue: number;
  closeValue: number;
  deltaValue: number;
}

export default function StockValuationComparison() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [fromDate, setFromDate] = useState(() => {
    const prior = new Date();
    prior.setMonth(prior.getMonth() - 1);
    return formatLocalDateYMD(prior);
  });
  const [toDate, setToDate] = useState(() => formatLocalDateYMD(new Date()));

  const [rows, setRows] = useState<RowDelta[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!email || !fromDate || !toDate) return;

    const controller = new AbortController();
    const buildComparison = async () => {
      setLoading(true);
      try {
        const [openingRes, closingRes] = await Promise.all([
          axios.get("/api/stock-valuation", {
            params: { email, date: fromDate },
            signal: controller.signal,
          }),
          axios.get("/api/stock-valuation", {
            params: { email, date: toDate },
            signal: controller.signal,
          }),
        ]);

        const opening = (openingRes.data.items || []) as ValuationRow[];
        const closing = (closingRes.data.items || []) as ValuationRow[];

        const map = new Map<string, RowDelta>();
        for (const r of opening) {
          map.set(`${r.product}|${r.unit}`, {
            product: r.product,
            unit: r.unit,
            openQty: r.quantity,
            closeQty: 0,
            openValue: r.value,
            closeValue: 0,
            deltaValue: -r.value,
          });
        }

        for (const r of closing) {
          const key = `${r.product}|${r.unit}`;
          const prev = map.get(key);
          if (!prev) {
            map.set(key, {
              product: r.product,
              unit: r.unit,
              openQty: 0,
              closeQty: r.quantity,
              openValue: 0,
              closeValue: r.value,
              deltaValue: r.value,
            });
          } else {
            prev.closeQty = r.quantity;
            prev.closeValue = r.value;
            prev.deltaValue = r.value - prev.openValue;
          }
        }

        setRows(Array.from(map.values()));
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error("Valuation fetch failed", err);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    buildComparison();
    return () => controller.abort();
  }, [email, fromDate, toDate]);

  const openingTotal = rows.reduce((s, r) => s + r.openValue, 0);
  const closingTotal = rows.reduce((s, r) => s + r.closeValue, 0);
  const deltaTotal = closingTotal - openingTotal;
  const deltaPositive = deltaTotal >= 0;

  return (
    <section className={styles.sectionStack} aria-label="Stock valuation comparison">
      <div className={styles.filterBar}>
        <div className={styles.filterTitle}>
          <span className={styles.iconTile}>
            <TrendingUp size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Stock valuation change</h2>
            <p className={styles.panelSubtitle}>FIFO inventory value between two dates</p>
          </div>
        </div>

        <div className={styles.filterFields}>
          <label className={styles.filterLabel}>
            <Calendar size={14} aria-hidden="true" />
            <span>Opening</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={styles.filterInput}
            />
          </label>
          <label className={styles.filterLabel}>
            <span>Closing</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className={styles.filterInput}
            />
          </label>
        </div>
      </div>

      <div className={styles.threeCol}>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <Layers size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Opening value</p>
            <p className={styles.kpiValue}>₹{openingTotal.toLocaleString("en-IN")}</p>
          </div>
        </article>
        <article className={styles.kpiTile}>
          <span className={styles.iconTileSmall}>
            <Box size={16} aria-hidden="true" />
          </span>
          <div>
            <p className={styles.kpiLabel}>Closing value</p>
            <p className={styles.kpiValue}>₹{closingTotal.toLocaleString("en-IN")}</p>
          </div>
        </article>
        <article
          className={styles.kpiTile}
          style={{
            background: deltaPositive ? "var(--accent)" : "var(--risk-bg)",
            borderColor: deltaPositive ? "var(--chart)" : "var(--risk)",
            color: deltaPositive ? "var(--accent-ink)" : "var(--risk)",
          }}
        >
          <span className={styles.iconTileSmall} style={{ background: "var(--surface)" }} data-tone={deltaPositive ? "positive" : "critical"}>
            {deltaPositive ? <TrendingUp size={16} aria-hidden="true" /> : <TrendingDown size={16} aria-hidden="true" />}
          </span>
          <div>
            <p className={styles.kpiLabel} style={{ color: "inherit", opacity: 0.85 }}>Net change</p>
            <p className={styles.kpiValue} style={{ color: "inherit" }}>
              {deltaPositive ? "+" : "-"}₹{Math.abs(deltaTotal).toLocaleString("en-IN")}
            </p>
          </div>
        </article>
      </div>

      <div className={styles.tableCard}>
        {loading ? (
          <div className={styles.loadingBox} style={{ border: 0 }} role="status">
            <span className={styles.spinner} aria-hidden="true" />
            <span>Running FIFO valuation…</span>
          </div>
        ) : rows.length === 0 ? (
          <div className={styles.emptyCard} style={{ border: 0 }}>
            <Search size={24} aria-hidden="true" />
            <p style={{ fontWeight: 560, color: "var(--ink)" }}>No valuation data available</p>
            <p>Select dates with recorded inventory layers to compare value.</p>
          </div>
        ) : (
          <div className={styles.resultsTableWrap}>
            <table className={styles.resultsTable}>
              <thead>
                <tr>
                  <th>Product</th>
                  <th style={{ textAlign: "right" }}>Opening qty</th>
                  <th style={{ textAlign: "right" }}>Closing qty</th>
                  <th style={{ textAlign: "right" }}>Opening value</th>
                  <th style={{ textAlign: "right" }}>Value change</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const pos = r.deltaValue >= 0;
                  return (
                    <tr key={`${r.product}-${r.unit}`}>
                      <td>
                        <div style={{ fontWeight: 570, textTransform: "capitalize" }}>{r.product}</div>
                        <div className={styles.fieldHint}>{r.unit}</div>
                      </td>
                      <td style={{ textAlign: "right", color: "var(--muted)" }}>{r.openQty}</td>
                      <td style={{ textAlign: "right", fontWeight: 570 }}>{r.closeQty}</td>
                      <td style={{ textAlign: "right", color: "var(--muted)" }}>
                        ₹{r.openValue.toLocaleString("en-IN")}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <span className={styles.pill} data-tone={pos ? "positive" : "critical"}>
                          {pos ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />}
                          ₹{Math.abs(r.deltaValue).toLocaleString("en-IN")}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
