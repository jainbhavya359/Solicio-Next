import { formatAmount } from "../Insights/BusinessInsightCards";
import styles from "./Inventory.module.css";

type ProfitSummary = { cogs: number; expenses: number; inventoryWriteDowns: number; netProfit: number };

export default function InventoryProfitBreakdown({ summary }: { summary: ProfitSummary }) {
  const rows = [
    { label: "Cost of goods sold", value: summary.cogs, tone: "stock" },
    { label: "Operating expenses", value: summary.expenses, tone: "expenses" },
    { label: "Inventory write-downs", value: summary.inventoryWriteDowns, tone: "loss" },
    { label: summary.netProfit < 0 ? "Net loss" : "Net profit", value: summary.netProfit, tone: summary.netProfit < 0 ? "loss" : "profit" },
  ];
  const maximum = Math.max(1, ...rows.map(row => Math.abs(row.value)));

  return (
    <section className={styles.breakdown}>
      <h3>Profit breakdown</h3>
      <dl className={styles.breakdownRows}>
        {rows.map(({ label, value, tone }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{formatAmount(value)}</dd>
            <dd className={styles.track} aria-hidden="true">
              <span data-tone={tone} style={{ width: `${Math.abs(value) / maximum * 100}%` }} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
