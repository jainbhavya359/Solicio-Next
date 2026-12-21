import { InsightFeedback, InsightMetrics, formatAmount } from "../Insights/BusinessInsightCards";
import { mulMoney, sumMoney } from "@/src/utils/money";
import type { InventoryHistoryRow } from "@/src/lib/api/inventory";
import styles from "./Inventory.module.css";

const dateFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });
const rowValue = ({ quantity, price }: InventoryHistoryRow) => mulMoney(quantity, price);

export default function InventoryHistory({ rows }: { rows: InventoryHistoryRow[] }) {
  const purchases = rows.filter(row => row.voucher === "Purchase");
  const sales = rows.filter(row => row.voucher === "Sale");

  if (rows.length === 0) return <InsightFeedback>No stock transactions recorded yet.</InsightFeedback>;

  return (
    <>
      <InsightMetrics items={[
        { label: "Recorded purchase value", value: formatAmount(sumMoney(purchases.map(rowValue))) },
        { label: "Recorded sale value", value: formatAmount(sumMoney(sales.map(rowValue))) },
        { label: "Stock records", value: rows.length },
      ]} />
      <div className={styles.historyLists}>
        <HistoryTable label="Purchases" rows={purchases} />
        <HistoryTable label="Sales" rows={sales} />
      </div>
    </>
  );
}

function HistoryTable({ label, rows }: { label: string; rows: InventoryHistoryRow[] }) {
  return (
    <section className={styles.historySection}>
      <h3>{label} <small>{rows.length}</small></h3>
      {rows.length === 0 ? (
        <InsightFeedback>No {label.toLowerCase()} recorded.</InsightFeedback>
      ) : (
        <div className={styles.tableScroll} role="region" aria-label={`${label} history`} tabIndex={0}>
          <table className={styles.dataTable}>
            <thead><tr>
              <th scope="col">Product</th>
              <th scope="col">Date / voucher</th>
              <th scope="col">Quantity</th>
              <th scope="col">Value</th>
            </tr></thead>
            <tbody>{rows.map(row => (
              <tr key={row._id}>
                <th scope="row">{row.name}</th>
                <td>{dateFormat.format(new Date(row.date))}<small>{row.entryNo}</small></td>
                <td>{row.quantity} {row.unit}</td>
                <td>{formatAmount(rowValue(row))}<small>{formatAmount(row.price)} / {row.unit}</small></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
