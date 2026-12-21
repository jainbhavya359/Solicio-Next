"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { ChartNoAxesColumn, Plus } from "lucide-react";
import type { ProfitLossSummary } from "@/src/utils/profitLoss";
import { formatAmount, InsightFeedback, InsightMetrics, InsightPanel } from "../Insights/BusinessInsightCards";
import { InventoryDateFilters, PeriodLabel, useInventoryPeriod } from "./InventoryReportUi";
import type { FinancialEntryType } from "./InventoryFinancialEntry";
import InventoryProfitBreakdown from "./InventoryProfitBreakdown";
import workspace from "../Insights/BusinessInsights.module.css";
import styles from "./Inventory.module.css";

const InventoryFinancialEntry = dynamic(() => import("./InventoryFinancialEntry"), {
  loading: () => <InsightFeedback loading>Opening financial entry…</InsightFeedback>,
});

interface ProfitLossResponse {
  period: { from: string; to: string };
  summary: ProfitLossSummary;
}

export default function InventoryProfitLoss({ email, revision }: { email: string; revision: number }) {
  const period = useInventoryPeriod<ProfitLossResponse>("/api/profit-loss", email, revision);
  const [entryType, setEntryType] = useState<FinancialEntryType | null>(null);
  const { result } = period;

  return (
    <InsightPanel id="inventory-profit-loss" title="Profit & loss" description="Review sales, costs, expenses, and net profit for a period." icon={ChartNoAxesColumn}>
      <InventoryDateFilters dates={period.dates} onChange={period.setDates} onApply={period.apply} />
      {result.status === "loading" && <InsightFeedback loading>Loading profit and loss…</InsightFeedback>}
      {result.status === "error" && <InsightFeedback onRetry={period.refresh}>Couldn’t load profit and loss.</InsightFeedback>}
      {result.status === "ready" && (
        <>
          <p className={workspace.note}><PeriodLabel {...result.data.period} /></p>
          <ProfitLossDetails summary={result.data.summary} onAdd={setEntryType} />
        </>
      )}
      {entryType && (
        <InventoryFinancialEntry
          email={email}
          type={entryType}
          onClose={() => setEntryType(null)}
          onSuccess={period.refresh}
        />
      )}
    </InsightPanel>
  );
}

function ProfitLossDetails({ summary, onAdd }: {
  summary: ProfitLossSummary;
  onAdd: (type: FinancialEntryType) => void;
}) {
  return (
    <>
      <InsightMetrics items={[
        { label: "Sales", value: formatAmount(summary.sales) },
        { label: "Gross profit", value: formatAmount(summary.grossProfit) },
        { label: "Net profit", value: formatAmount(summary.netProfit), tone: summary.netProfit < 0 ? "warning" : "positive" },
      ]} />
      <div className={styles.profitLayout}>
        <div className={styles.profitRows}>
          <section>
            <h3>Trading account</h3>
            <dl className={styles.statementRows}>
              <StatementRow label="Opening stock" value={formatAmount(summary.openingStock)} />
              <StatementRow label="Purchases" value={formatAmount(summary.purchases)} />
              <StatementRow label="Closing stock" value={formatAmount(summary.closingStock)} />
              <StatementRow label="Cost of goods sold" value={formatAmount(summary.cogs)} />
              <StatementRow label="Gross margin" value={`${summary.grossMarginPct}%`} />
            </dl>
          </section>
          <section>
            <h3>Expenses and adjustments</h3>
            <dl className={styles.statementRows}>
              <StatementRow label="Operating expenses" value={formatAmount(summary.expenses)} action="Record expense" onAdd={() => onAdd("Expense")} />
              <StatementRow label="Taxes paid" value={formatAmount(summary.taxesPaid)} action="Record tax payment" onAdd={() => onAdd("TaxPayment")} />
              <StatementRow label="Inventory write-downs" value={formatAmount(summary.inventoryWriteDowns)} action="Record write-down" onAdd={() => onAdd("StockWriteOff")} />
            </dl>
          </section>
        </div>
        <InventoryProfitBreakdown summary={summary} />
      </div>
    </>
  );
}

function StatementRow({ label, value, action, onAdd }: {
  label: string;
  value: ReactNode;
  action?: string;
  onAdd?: () => void;
}) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value}
        {onAdd && (
          <button type="button" className={styles.smallButton} aria-label={action} title={action} onClick={onAdd}>
            <Plus size={17} aria-hidden="true" />
          </button>
        )}
      </dd>
    </div>
  );
}
