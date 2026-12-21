"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import toast from "react-hot-toast";
import { FileText, Search } from "lucide-react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import styles from "@/src/features/dashboard/Dashboard.module.css";

export default function SalesHistory() {
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState([]);

  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  useEffect(() => {
    if (!email) return;

    const controller = new AbortController();
    const fetchStock = async () => {
      try {
        const response = await axios.get("/api/sellStock", {
          params: { email },
          signal: controller.signal,
        });
        if (!response.data) throw new Error("Network error");
        setData(response.data);
      } catch (err) {
        if (axios.isCancel(err)) return;
        toast.error("Failed to load sales report");
        setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchStock();
    return () => controller.abort();
  }, [email]);

  return (
    <section className={styles.tableCard} aria-label="Sales report">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <FileText size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Current sales report</h2>
            <p className={styles.panelSubtitle}>Recent sales recorded across your business</p>
          </div>
        </div>
        <span className={styles.pill}>{data.length} record{data.length === 1 ? "" : "s"}</span>
      </div>

      {loading ? (
        <div className={styles.loadingBox} style={{ border: 0, borderRadius: 0 }} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Loading sales history…</span>
        </div>
      ) : error ? (
        <div className={styles.errorBanner} style={{ margin: 16 }} role="alert">
          Error loading sales data.
        </div>
      ) : data.length === 0 ? (
        <div className={styles.emptyCard} style={{ border: 0, borderRadius: 0 }}>
          <Search size={26} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>No sales history yet</p>
          <p>Start recording sales to see your report here.</p>
        </div>
      ) : (
        <div className={styles.resultsTableWrap}>
          <table className={styles.resultsTable}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Type</th>
                <th style={{ textAlign: "right" }}>Quantity</th>
                <th style={{ textAlign: "right" }}>Price</th>
                <th>Entry no</th>
              </tr>
            </thead>
            <tbody>
              {data.map((stock) => (
                <tr key={stock._id}>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {formatLocalDateYMD(new Date(stock.date))}
                  </td>
                  <td>
                    <div style={{ fontWeight: 560, textTransform: "capitalize" }}>{stock.name}</div>
                    <div className={styles.fieldHint}>{stock.unit}</div>
                  </td>
                  <td>
                    <span className={styles.pill} data-tone="positive">
                      {stock.voucher}
                    </span>
                  </td>
                  <td style={{ textAlign: "right", color: "var(--brand)", fontWeight: 580 }}>
                    {stock.quantity}
                  </td>
                  <td style={{ textAlign: "right", fontWeight: 580 }}>
                    ₹{Number(stock.price || 0).toLocaleString("en-IN")}
                  </td>
                  <td style={{ color: "var(--muted)", fontSize: "0.84rem" }}>
                    {stock.entryNo}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
