"use client";

import { ArrowDownRight, ArrowUpRight, Package } from "lucide-react";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export interface StockHistoryRow {
  _id: string;
  name: string;
  voucher: "Purchase" | "Sale";
  quantity: number;
  unit: string;
  price: number;
  entryNo: string;
  date: string;
}

interface Props {
  title: string;
  subtitle: string;
  rows: StockHistoryRow[];
  type: "Purchase" | "Sale";
}

export default function StockHistoryTable({ title, subtitle, rows, type }: Props) {
  const isPurchase = type === "Purchase";
  const Icon = isPurchase ? ArrowUpRight : ArrowDownRight;

  return (
    <article className={styles.tableCard}>
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTileSmall} data-tone={isPurchase ? "positive" : "warning"}>
            <Icon size={16} aria-hidden="true" />
          </span>
          <div>
            <h3 className={styles.panelTitle} style={{ fontSize: "1.05rem" }}>{title}</h3>
            <p className={styles.panelSubtitle}>{subtitle}</p>
          </div>
        </div>
        <span className={styles.pill}>{rows.length}</span>
      </div>

      {rows.length === 0 ? (
        <div className={styles.emptyCard} style={{ border: 0, borderRadius: 0 }}>
          <Package size={24} aria-hidden="true" />
          <p>No {type.toLowerCase()} records yet.</p>
        </div>
      ) : (
        <div className={styles.resultsTableWrap} style={{ maxHeight: 420, overflowY: "auto" }}>
          <table className={styles.resultsTable} style={{ minWidth: 420 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th style={{ textAlign: "right" }}>Qty</th>
                <th style={{ textAlign: "right" }}>Value</th>
                <th>Entry</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {new Date(row.date).toLocaleDateString("en-IN", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td>
                    <div style={{ fontWeight: 560, textTransform: "capitalize" }}>{row.name}</div>
                    <div className={styles.fieldHint}>{row.unit}</div>
                  </td>
                  <td style={{ textAlign: "right", fontWeight: 560 }}>{row.quantity}</td>
                  <td
                    style={{
                      textAlign: "right",
                      fontWeight: 590,
                      color: isPurchase ? "var(--brand)" : "var(--ink)",
                    }}
                  >
                    ₹{(row.quantity * row.price).toLocaleString("en-IN")}
                    <div className={styles.fieldHint}>@{row.price}</div>
                  </td>
                  <td style={{ color: "var(--muted)", fontSize: "0.82rem" }}>{row.entryNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}
