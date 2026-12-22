import styles from "./Homepage.module.css";

const rows = [
  ["Books of accounts", "Purchase, Sales, Cash & Bank, Day Book, and GST summary auto-updated", "Maintain separate Excel sheets and copy entries twice"],
  ["GSTR-2B matching", "Drag-and-drop JSON/CSV/Excel paste, fuzzy matching, CRN & saved decisions", "VLOOKUP formulas and manual invoice checking every month"],
  ["GSTR-1 export", "One-click JSON with B2B IRNs, B2CS buckets, and HSN summary", "Re-key invoice totals into the portal offline tool"],
  ["Tax invoices & print", "Rule 46 bills, Tally-style A4/A5/80mm layouts, IRN/QR & E-Way Bill", "Static Word/Excel templates prone to tax math mistakes"],
  ["Stock & costing", "Real-time FIFO cost layers, composite recipes & valuation", "Reconcile stock counts and cost of goods by hand"],
  ["Alerts & insights", "Health Score (0–100), low stock, dead stock & ITC-at-risk alerts", "Spot shortages or overdue bills only when it’s too late"],
  ["Error handling", "Persistent plain-English explanations with exact suggested fixes", "Cryptic portal error codes that disappear after refresh"],
];

export function ComparisonSection() {
  return (
    <section id="comparison" className={styles.section} aria-labelledby="comparison-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="comparison-title">One connected workspace or five spreadsheets?</h2>
          <p>See how everyday accounting, GST reconciliation, and inventory tasks compare.</p>
        </div>
        <table className={styles.comparison} aria-labelledby="comparison-title">
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">With Solicio</th>
              <th scope="col">With separate records</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([task, solicio, manual]) => (
              <tr key={task}>
                <th scope="row">{task}</th>
                <td>{solicio}</td>
                <td>{manual}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
