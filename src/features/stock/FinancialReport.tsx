"use client";

import { useState, type ReactNode } from "react";
import { Printer } from "lucide-react";
import type { ProfitLossSummary } from "@/src/utils/profitLoss";
import { formatAmount, InsightFeedback, InsightMetrics } from "../Insights/BusinessInsightCards";
import { InventoryDateFilters, InventoryDialog, PeriodLabel, useInventoryPeriod } from "./InventoryReportUi";
import workspace from "../Insights/BusinessInsights.module.css";
import styles from "./Inventory.module.css";

interface Entry {
  _id: string;
  voucherNo: string;
  itemName: string;
  partyName?: string;
  creditQty?: number;
  debitQty?: number;
  unit: string;
  amount: number;
}

interface StatementResponse {
  period: { from: string; to: string };
  summary: ProfitLossSummary & { netMargin: number };
  details: {
    sales: Entry[];
    purchases: Entry[];
    inventory: { name: string; unit: string; quantity: number; rate: number; value: number }[];
  };
}

const views = { summary: "Summary", sales: "Sales", purchases: "Purchases", inventory: "Current stock" };
type View = keyof typeof views;

export default function FinancialReport({ email, revision, onClose }: {
  email: string;
  revision: number;
  onClose: () => void;
}) {
  const [active, setActive] = useState<View>("summary");
  const period = useInventoryPeriod<StatementResponse>("/api/financial-report", email, revision, true);
  const { result } = period;

  return (
    <InventoryDialog
      title="Financial statement"
      onClose={onClose}
      printable
      tools={(
        <button type="button" className={workspace.quietButton} disabled={result.status !== "ready"} onClick={() => window.print()}>
          <Printer size={17} aria-hidden="true" /> Print
        </button>
      )}
    >
      <div className={styles.noPrint}>
        <InventoryDateFilters dates={period.dates} onChange={period.setDates} onApply={period.apply} />
      </div>
      {result.status === "loading" && <InsightFeedback loading>Loading financial statement…</InsightFeedback>}
      {result.status === "error" && <InsightFeedback onRetry={period.refresh}>Couldn’t load the financial statement.</InsightFeedback>}
      {result.status === "ready" && (
        <>
          <p className={workspace.note}>Statement period <PeriodLabel {...result.data.period} /></p>
          <div className={`${styles.statementNav} ${styles.noPrint}`} role="group" aria-label="Statement views">
            {(Object.keys(views) as View[]).map(view => (
              <button key={view} type="button" className={workspace.quietButton} aria-pressed={view === active} onClick={() => setActive(view)}>
                {views[view]}
              </button>
            ))}
          </div>
          <StatementContent data={result.data} active={active} />
        </>
      )}
    </InventoryDialog>
  );
}

function StatementContent({ data, active }: { data: StatementResponse; active: View }) {
  const { summary, details } = data;

  return (
    <div className={styles.statementContent}>
      <section className={styles.statementPage} data-active={active === "summary"}>
        <h3>Financial summary</h3>
        <InsightMetrics items={[
          { label: "Sales", value: formatAmount(summary.sales) },
          { label: "Purchases", value: formatAmount(summary.purchases) },
          { label: "Closing stock", value: formatAmount(summary.closingStock) },
          { label: "Net profit", value: formatAmount(summary.netProfit), tone: summary.netProfit < 0 ? "warning" : "positive" },
        ]} />
        <dl className={styles.statementRows}>
          <div><dt>Opening stock</dt><dd>{formatAmount(summary.openingStock)}</dd></div>
          <div><dt>Cost of goods sold</dt><dd>{formatAmount(summary.cogs)}</dd></div>
          <div><dt>Gross profit</dt><dd>{formatAmount(summary.grossProfit)}</dd></div>
          <div><dt>Operating expenses</dt><dd>{formatAmount(summary.expenses)}</dd></div>
          <div><dt>Taxes paid</dt><dd>{formatAmount(summary.taxesPaid)}</dd></div>
          <div><dt>Inventory write-downs</dt><dd>{formatAmount(summary.inventoryWriteDowns)}</dd></div>
          <div><dt>Net margin</dt><dd>{summary.netMargin}%</dd></div>
        </dl>
      </section>
      <section className={styles.statementPage} data-active={active === "sales"}>
        <h3>Sales</h3>
        <StatementTable title="Sales" headers={["Voucher", "Product", "Customer", "Quantity", "Amount"]}
          rows={details.sales.map(row => ({
            id: row._id, cells: [row.voucherNo, row.itemName, row.partyName || "—", `${row.creditQty ?? 0} ${row.unit}`, formatAmount(row.amount)],
          }))} />
      </section>
      <section className={styles.statementPage} data-active={active === "purchases"}>
        <h3>Purchases</h3>
        <StatementTable title="Purchases" headers={["Voucher", "Product", "Supplier", "Quantity", "Amount"]}
          rows={details.purchases.map(row => ({
            id: row._id, cells: [row.voucherNo, row.itemName, row.partyName || "—", `${row.debitQty ?? 0} ${row.unit}`, formatAmount(row.amount)],
          }))} />
      </section>
      <section className={styles.statementPage} data-active={active === "inventory"}>
        <h3>Current stock</h3>
        <p className={workspace.note}>The latest stock snapshot, independent of the statement period.</p>
        <StatementTable title="Current stock" headers={["Product", "Unit", "On hand", "Selling price", "Stock value at cost"]}
          rows={details.inventory.map(row => ({
            id: JSON.stringify([row.name, row.unit]), cells: [row.name, row.unit, row.quantity, formatAmount(row.rate), formatAmount(row.value)],
          }))} />
      </section>
    </div>
  );
}

function StatementTable({ title, headers, rows }: {
  title: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
}) {
  if (rows.length === 0) return <InsightFeedback>No entries to display.</InsightFeedback>;

  return (
    <div className={styles.tableScroll} role="region" aria-label={title} tabIndex={0}>
      <table className={styles.dataTable}>
        <thead><tr>{headers.map(header => <th key={header} scope="col">{header}</th>)}</tr></thead>
        <tbody>{rows.map(({ id, cells }) => (
          <tr key={id}>{cells.map((cell, index) => index === 0 ? (
            <th key={headers[index]} scope="row">{cell}</th>
          ) : (
            <td key={headers[index]}>{cell}</td>
          ))}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}
