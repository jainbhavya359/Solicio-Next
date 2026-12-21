"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { formatLocalDateYMD } from "@/src/utils/dates";
import { formatAmount, InsightFeedback } from "../Insights/BusinessInsightCards";
import { useInsightQuery } from "../Insights/useInsightQuery";
import { InventoryDialog } from "./InventoryReportUi";
import marketing from "@/src/components/home/Homepage.module.css";
import workspace from "../Insights/BusinessInsights.module.css";
import styles from "./Inventory.module.css";

export type FinancialEntryType = "Expense" | "TaxPayment" | "StockWriteOff";

const titles = {
  Expense: "Record expense",
  TaxPayment: "Record tax payment",
  StockWriteOff: "Record write-down",
};

interface Entry {
  _id: string;
  narration?: string;
  voucherNo: string;
  date: string;
  amount: number;
}

export default function InventoryFinancialEntry({ email, onClose, type, onSuccess }: {
  email: string;
  onClose: () => void;
  type: FinancialEntryType;
  onSuccess: () => void;
}) {
  const [date, setDate] = useState(() => formatLocalDateYMD(new Date()));
  const [amount, setAmount] = useState("");
  const [narration, setNarration] = useState("");
  const [pending, setPending] = useState(false);
  const pendingEntry = useRef(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [revision, setRevision] = useState(0);
  const history = useInsightQuery<Entry[]>(`/api/financial-entry?type=${type}`, email, revision);

  function refresh() {
    setRevision(value => value + 1);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingEntry.current) return;
    const value = Number(amount.replaceAll(",", ""));
    if (!date || !Number.isFinite(value) || value <= 0) {
      setMessage({ text: "Enter a date and a valid amount.", error: true });
      return;
    }

    pendingEntry.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const response = await fetch("/api/financial-entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, date, voucherType: type, amount: value, narration }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || "Couldn’t record the entry.");
      }

      setAmount("");
      setNarration("");
      setMessage({ text: "Entry recorded." });
      refresh();
      onSuccess();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Couldn’t record the entry.", error: true });
    } finally {
      pendingEntry.current = false;
      setPending(false);
    }
  }

  return (
    <InventoryDialog title={titles[type]} onClose={onClose} closeDisabled={pending}>
      <form className={styles.entryForm} onSubmit={save}>
        <label>
          Date
          <input type="date" required value={date} onChange={event => setDate(event.target.value)} />
        </label>
        <label>
          Amount (₹)
          <input type="text" inputMode="decimal" required value={amount} placeholder="0.00"
            onChange={event => {
              if (/^[\d,]*\.?\d*$/.test(event.target.value)) setAmount(event.target.value);
            }} />
        </label>
        <label className={styles.wideField}>
          Description
          <input type="text" value={narration} onChange={event => setNarration(event.target.value)} />
        </label>
        <button type="submit" className={marketing.primaryButton} disabled={pending}>
          {pending ? "Saving…" : titles[type]}
        </button>
      </form>
      {message && <p role={message.error ? "alert" : "status"} className={styles.entryMessage}>{message.text}</p>}

      <section className={styles.entryHistory} aria-label="Recent entries">
        <h3>Recent entries</h3>
        {history.status === "loading" && <InsightFeedback loading>Loading recent entries…</InsightFeedback>}
        {history.status === "error" && <InsightFeedback onRetry={refresh}>Couldn’t load recent entries.</InsightFeedback>}
        {history.status === "ready" && (history.data.length ? (
          <>
            <ul className={styles.entryList}>{history.data.map(entry => (
              <li key={entry._id}>
                <div>
                  <strong>{entry.narration || entry.voucherNo}</strong>
                  <p>{new Date(entry.date).toLocaleDateString("en-IN")} · {entry.voucherNo}</p>
                </div>
                <strong>{formatAmount(entry.amount)}</strong>
              </li>
            ))}</ul>
            <p className={workspace.note}>
              Reverse a posted entry from the ledger in <Link className={styles.inlineLink} href="/dashboard" prefetch={false}>Dashboard</Link>.
            </p>
          </>
        ) : (
          <InsightFeedback>No recent entries.</InsightFeedback>
        ))}
      </section>
    </InventoryDialog>
  );
}
