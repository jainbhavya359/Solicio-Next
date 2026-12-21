"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import axios from "axios";
import toast from "react-hot-toast";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  Search,
} from "lucide-react";
import UniversalSearchBox from "./SearchBox";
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
  isReversal: boolean;
  reversedEntryId?: string | null;
};

const PAGE_SIZE = 10;

export default function LedgerSearchBox({ email }: { email: string }) {
  const [allResults, setAllResults] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reverseTarget, setReverseTarget] = useState<LedgerRow | null>(null);
  const [reversing, setReversing] = useState(false);

  const reversedMap = useMemo(() => {
    const s = new Set<string>();
    allResults.forEach((r) => r.reversedEntryId && s.add(r.reversedEntryId));
    return s;
  }, [allResults]);

  const handleSearch = async (q: string) => {
    if (!q) {
      setAllResults([]);
      setQuery("");
      setPage(1);
      return;
    }

    setQuery(q);
    setLoading(true);
    setPage(1);

    try {
      const { data } = await axios.post("/api/search", { email, query: q });
      setAllResults(data.results || []);
    } catch {
      toast.error("Search failed");
      setAllResults([]);
    } finally {
      setLoading(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(allResults.length / PAGE_SIZE));

  const visibleResults = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return allResults.slice(start, start + PAGE_SIZE);
  }, [allResults, page]);

  const confirmReversal = async () => {
    if (!reverseTarget) return;

    try {
      setReversing(true);
      await axios.post("/api/ledger/reverse", {
        ledgerId: reverseTarget._id,
        reason: "Manual reversal",
      });

      toast.success("Ledger entry reversed");
      setReverseTarget(null);
      handleSearch(query);
    } catch (err: unknown) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      toast.error(message || "Failed to reverse entry");
    } finally {
      setReversing(false);
    }
  };

  return (
    <div>
      <UniversalSearchBox
        placeholder="Search items, parties, or voucher numbers…"
        onSubmit={handleSearch}
        autoFocus={false}
      />

      {loading && (
        <div className={styles.resultsPanel} style={{ padding: 28, textAlign: "center", color: "var(--muted)" }} role="status">
          Searching ledger…
        </div>
      )}

      {!loading && query && visibleResults.length === 0 && (
        <div className={styles.resultsPanel} style={{ padding: 28, textAlign: "center", color: "var(--muted)" }}>
          <Search size={22} aria-hidden="true" style={{ margin: "0 auto 8px", color: "var(--muted)" }} />
          <p style={{ fontWeight: 560, color: "var(--ink)" }}>No records found</p>
          <p style={{ fontSize: "0.86rem", marginTop: 4 }}>
            No ledger entries matched “{query}”.
          </p>
        </div>
      )}

      {!loading && visibleResults.length > 0 && (
        <div className={styles.resultsPanel}>
          <div className={styles.resultsHeader}>
            <span>
              Showing <strong style={{ color: "var(--ink)" }}>{allResults.length}</strong>{" "}
              match{allResults.length === 1 ? "" : "es"} for{" "}
              <strong style={{ color: "var(--brand)" }}>“{query}”</strong>
            </span>
            <button
              type="button"
              onClick={() => handleSearch("")}
              className={styles.quietButton}
              style={{ minHeight: 32, padding: "4px 12px" }}
            >
              Clear
            </button>
          </div>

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
                  <th>Voucher</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleResults.map((row) => {
                  const inactive = row.isReversal || reversedMap.has(row._id);
                  const isPurchase = row.voucherType === "Purchase";
                  return (
                    <tr key={row._id} data-inactive={inactive}>
                      <td style={{ whiteSpace: "nowrap" }}>{row.date.slice(0, 10)}</td>
                      <td>
                        <div style={{ fontWeight: 570 }}>{row.itemName}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{row.unit}</div>
                      </td>
                      <td>
                        <div>{row.partyName || "General"}</div>
                        <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>
                          {row.partyType || "Customer"}
                        </div>
                      </td>
                      <td>
                        <span className={styles.pill} data-tone={isPurchase ? "positive" : "warning"}>
                          {row.voucherType}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", color: "var(--brand)", fontWeight: 570 }}>
                        {row.debitQty ? `+${row.debitQty}` : "—"}
                      </td>
                      <td style={{ textAlign: "right", color: "var(--risk)", fontWeight: 570 }}>
                        {row.creditQty ? `-${row.creditQty}` : "—"}
                      </td>
                      <td style={{ fontVariantNumeric: "tabular-nums", color: "var(--muted)" }}>
                        {row.voucherNo}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div className={styles.resultsActions}>
                          <Link
                            href={row.voucherType === "Sale" ? `/invoice/${row.voucherNo}` : `/bill/${row.voucherNo}`}
                            className={styles.iconAction}
                            title="View document"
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
                            <span style={{ fontSize: "0.74rem", color: "var(--muted)", paddingInline: 4 }}>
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

          {totalPages > 1 && (
            <div className={styles.paginationBar}>
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
                className={styles.quietButton}
              >
                <ChevronLeft size={14} aria-hidden="true" />
                Prev
              </button>
              <span style={{ fontSize: "0.84rem", color: "var(--muted)" }}>
                Page <strong style={{ color: "var(--ink)" }}>{page}</strong> of{" "}
                <strong style={{ color: "var(--ink)" }}>{totalPages}</strong>
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className={styles.quietButton}
              >
                Next
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}

      {reverseTarget && (
        <ConfirmReversalModal
          open
          voucherNo={reverseTarget.voucherNo}
          itemName={reverseTarget.itemName}
          loading={reversing}
          onClose={() => setReverseTarget(null)}
          onConfirm={confirmReversal}
        />
      )}
    </div>
  );
}
