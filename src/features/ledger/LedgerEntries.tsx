"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import { useUser } from "@clerk/nextjs";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  History,
  RotateCcw,
  Search,
} from "lucide-react";
import ConfirmReversalModal from "./ConfirmReversal";
import styles from "@/src/features/dashboard/Dashboard.module.css";

type LedgerRow = {
  _id: string;
  date: string;
  voucherType: string;
  partyName: string;
  partyType: string;
  voucherNo: string;
  itemName: string;
  unit: string;
  debitQty: number;
  creditQty: number;
  balance: number;
  isReversal: boolean;
  reversedEntryId?: string | null;
};

export default function StockLedger() {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  const [rows, setRows] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const limit = 10;
  const [hasMore, setHasMore] = useState(false);

  const [reverseTarget, setReverseTarget] = useState<LedgerRow | null>(null);
  const [reversing, setReversing] = useState(false);
  const [reversalError, setReversalError] = useState<string | null>(null);

  const fetchLedger = useCallback(async () => {
    if (!email) return;
    try {
      setLoading(true);
      const res = await axios.get("/api/ledger", {
        params: { email, page, limit },
      });
      setRows(res.data.rows || []);
      setHasMore(Boolean(res.data.hasMore));
    } catch {
      toast.error("Failed to load ledger");
    } finally {
      setLoading(false);
    }
  }, [email, page]);

  useEffect(() => {
    fetchLedger();
  }, [fetchLedger]);

  const reversedMap = useMemo(() => {
    const s = new Set<string>();
    rows.forEach((r) => r.reversedEntryId && s.add(r.reversedEntryId));
    return s;
  }, [rows]);

  const confirmReversal = async () => {
    if (!reverseTarget) return;
    try {
      setReversing(true);
      setReversalError(null);

      await axios.post("/api/ledger/reverse", {
        ledgerId: reverseTarget._id,
        reason: "Manual reversal",
      });

      toast.success("Ledger entry reversed");
      setReverseTarget(null);
      await fetchLedger();
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      const finalMsg = msg || "This entry cannot be reversed";
      setReversalError(finalMsg);
      toast.error(finalMsg);
    } finally {
      setReversing(false);
    }
  };

  return (
    <section className={styles.tableCard} aria-label="Stock ledger">
      <div className={styles.panelHeader}>
        <div className={styles.panelHeaderLeft}>
          <span className={styles.iconTile}>
            <History size={19} aria-hidden="true" />
          </span>
          <div>
            <h2 className={styles.panelTitle}>Stock ledger</h2>
            <p className={styles.panelSubtitle}>Transaction history with running debit, credit, and balance</p>
          </div>
        </div>
        <span className={styles.pill}>Page {page}</span>
      </div>

      {loading ? (
        <div className={styles.loadingBox} style={{ border: 0, borderRadius: 0 }} role="status">
          <span className={styles.spinner} aria-hidden="true" />
          <span>Loading ledger…</span>
        </div>
      ) : rows.length === 0 ? (
        <div className={styles.emptyCard} style={{ border: 0, borderRadius: 0 }}>
          <Search size={26} aria-hidden="true" />
          <p style={{ fontWeight: 570, color: "var(--ink)" }}>No transactions yet</p>
          <p>Start recording purchases or sales to populate your ledger.</p>
        </div>
      ) : (
        <div className={styles.resultsTableWrap}>
          <table className={styles.resultsTable}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Product</th>
                <th>Party</th>
                <th>Type</th>
                <th style={{ textAlign: "right" }}>Debit</th>
                <th style={{ textAlign: "right" }}>Credit</th>
                <th style={{ textAlign: "right" }}>Balance</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const inactive = row.isReversal || reversedMap.has(row._id);
                const isPurchase = row.voucherType === "Purchase";
                return (
                  <tr key={row._id} data-inactive={inactive}>
                    <td style={{ whiteSpace: "nowrap" }}>{row.date.slice(0, 10)}</td>
                    <td>
                      <div style={{ fontWeight: 570, textTransform: "capitalize" }}>{row.itemName}</div>
                      <div className={styles.fieldHint}>{row.unit}</div>
                    </td>
                    <td>
                      <div>{row.partyName || "—"}</div>
                      <div className={styles.fieldHint}>{row.partyType}</div>
                    </td>
                    <td>
                      <span className={styles.pill} data-tone={isPurchase ? "positive" : "warning"}>
                        {row.voucherType}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", color: row.debitQty ? "var(--brand)" : "var(--muted)", fontWeight: row.debitQty ? 590 : 400 }}>
                      {row.debitQty ? `+${row.debitQty}` : "—"}
                    </td>
                    <td style={{ textAlign: "right", color: row.creditQty ? "var(--risk)" : "var(--muted)", fontWeight: row.creditQty ? 590 : 400 }}>
                      {row.creditQty ? `-${row.creditQty}` : "—"}
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{row.balance}</td>
                    <td style={{ textAlign: "right" }}>
                      <div className={styles.resultsActions}>
                        <Link
                          href={row.voucherType === "Sale" ? `/invoice/${row.voucherNo}` : `/bill/${row.voucherNo}`}
                          className={styles.iconAction}
                          title={row.voucherType === "Sale" ? "View invoice" : "View bill"}
                          aria-label={`View document ${row.voucherNo}`}
                        >
                          <Eye size={15} aria-hidden="true" />
                        </Link>
                        {!inactive ? (
                          <button
                            type="button"
                            onClick={() => setReverseTarget(row)}
                            className={styles.iconAction}
                            data-tone="danger"
                            title="Reverse entry"
                            aria-label={`Reverse ${row.voucherNo}`}
                          >
                            <RotateCcw size={15} aria-hidden="true" />
                          </button>
                        ) : (
                          <span className={styles.fieldHint} style={{ paddingInline: 4 }}>
                            Rev
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className={styles.paginationBar}>
        <button
          type="button"
          disabled={page === 1}
          onClick={() => setPage((p) => p - 1)}
          className={styles.quietButton}
        >
          <ChevronLeft size={15} aria-hidden="true" />
          Previous
        </button>

        <span style={{ fontSize: "0.86rem", color: "var(--muted)" }}>
          Page <strong style={{ color: "var(--ink)" }}>{page}</strong>
        </span>

        <button
          type="button"
          disabled={!hasMore}
          onClick={() => setPage((p) => p + 1)}
          className={styles.quietButton}
        >
          Next
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      </div>

      {reverseTarget && (
        <ConfirmReversalModal
          open
          voucherNo={reverseTarget.voucherNo}
          itemName={reverseTarget.itemName}
          loading={reversing}
          error={reversalError}
          onClose={() => {
            setReverseTarget(null);
            setReversalError(null);
          }}
          onConfirm={confirmReversal}
        />
      )}
    </section>
  );
}
