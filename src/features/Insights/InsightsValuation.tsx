"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Layers } from "lucide-react";
import { fetchInsight } from "@/src/lib/api/businessInsights";
import { formatLocalDateYMD } from "@/src/utils/dates";
import { subMoney, sumMoney } from "@/src/utils/money";
import {
  formatAmount, InsightFeedback, InsightMetrics, InsightPanel,
} from "./BusinessInsightCards";
import type { InsightResult } from "./useInsightQuery";
import styles from "./BusinessInsights.module.css";

type DateRange = { from: string; to: string };

interface ValuationRow {
  product: string;
  unit: string;
  quantity: number;
  value: number;
}

interface ValuationComparison {
  opening: ValuationRow[];
  closing: ValuationRow[];
}

function defaultDates(): DateRange {
  const today = new Date();
  const prior = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const lastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
  prior.setDate(Math.min(today.getDate(), lastDay));
  return { from: formatLocalDateYMD(prior), to: formatLocalDateYMD(today) };
}

export default function StockValuationComparison({ email, revision }: { email: string; revision: number }) {
  const [dates, setDates] = useState(defaultDates);
  const [range, setRange] = useState(dates);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([email, range.from, range.to, revision, attempt]);
  const [response, setResponse] = useState<{ key: string; result: InsightResult<ValuationComparison> }>();
  const result: InsightResult<ValuationComparison> = response?.key === key ? response.result : { status: "loading" };

  useEffect(() => {
    const request = new AbortController();
    const opening = fetchInsight<{ items: ValuationRow[] }>("/api/stock-valuation", email, request.signal, range.from);
    const closing = range.from === range.to ? opening :
      fetchInsight<{ items: ValuationRow[] }>("/api/stock-valuation", email, request.signal, range.to);

    Promise.all([opening, closing]).then(
      ([first, last]) => {
        if (!request.signal.aborted) {
          setResponse({ key, result: { status: "ready", data: { opening: first.items, closing: last.items } } });
        }
      },
      () => {
        if (!request.signal.aborted) setResponse({ key, result: { status: "error" } });
      },
    );

    return () => request.abort();
  }, [email, key, range.from, range.to]);

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dates.from || !dates.to || dates.from > dates.to) return;
    setRange(dates);
    setAttempt(value => value + 1);
  }

  return (
    <InsightPanel
      id="inventory-valuation"
      icon={Layers}
      title="Inventory valuation"
      description="Compare the value of remaining FIFO stock on two dates."
      wide
    >
      <form className={styles.dateFilters} onSubmit={compare}>
        <label htmlFor="valuation-from">
          Opening date
          <input id="valuation-from" type="date" required max={dates.to || undefined} value={dates.from}
            onChange={(event) => setDates(current => ({ ...current, from: event.target.value }))} />
        </label>
        <label htmlFor="valuation-to">
          Closing date
          <input id="valuation-to" type="date" required min={dates.from || undefined} value={dates.to}
            onChange={(event) => setDates(current => ({ ...current, to: event.target.value }))} />
        </label>
        <button className={styles.quietButton} type="submit">Compare dates</button>
      </form>

      {result.status === "loading" && <InsightFeedback loading>Loading inventory valuation…</InsightFeedback>}
      {result.status === "error" && (
        <InsightFeedback onRetry={() => setAttempt(value => value + 1)}>Inventory valuation couldn’t load.</InsightFeedback>
      )}
      {result.status === "ready" && <ValuationResults data={result.data} range={range} />}
    </InsightPanel>
  );
}

const dateLabel = new Intl.DateTimeFormat("en-IN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function ValuationResults({ data, range }: { data: ValuationComparison; range: DateRange }) {
  const keyOf = ({ product, unit }: ValuationRow) => JSON.stringify([product, unit]);
  const opening = new Map(data.opening.map(row => [keyOf(row), row]));
  const closing = new Map(data.closing.map(row => [keyOf(row), row]));
  const combined = new Map([...opening, ...closing]);
  const openingTotal = sumMoney(data.opening.map(row => row.value));
  const closingTotal = sumMoney(data.closing.map(row => row.value));
  const change = subMoney(closingTotal, openingTotal);

  if (combined.size === 0) return <InsightFeedback>No inventory valuation data for these dates.</InsightFeedback>;

  return (
    <>
      <p className={styles.note}>Comparison for {dateLabel.format(new Date(range.from))} to {dateLabel.format(new Date(range.to))}</p>
      <InsightMetrics items={[
        { label: "Opening value", value: formatAmount(openingTotal) },
        { label: "Closing value", value: formatAmount(closingTotal) },
        { label: "Change in stock value", value: formatAmount(change, true), tone: change < 0 ? "warning" : "positive" },
      ]} />
      <div className={styles.tableWrap} role="region" aria-label="Valuation by product" tabIndex={0}>
        <table className={styles.valuationTable}>
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col">Opening qty</th>
              <th scope="col">Closing qty</th>
              <th scope="col">Opening value</th>
              <th scope="col">Closing value</th>
              <th scope="col">Change</th>
            </tr>
          </thead>
          <tbody>
            {Array.from(combined, ([key, row]) => {
              const first = opening.get(key);
              const last = closing.get(key);
              const start = first?.value ?? 0;
              const end = last?.value ?? 0;
              return (
                <tr key={key}>
                  <th scope="row">{row.product}<small>{row.unit}</small></th>
                  <td>{first?.quantity ?? 0}</td>
                  <td>{last?.quantity ?? 0}</td>
                  <td>{formatAmount(start)}</td>
                  <td>{formatAmount(end)}</td>
                  <td>{formatAmount(subMoney(end, start), true)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
