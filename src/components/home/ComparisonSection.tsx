import styles from "./Homepage.module.css";

const rows = [
  ["Stock counts", "Update stock as you record sales and purchases", "Reconcile stock and sales entries by hand"],
  ["Balances", "Review receivables, payables, and cash flow together", "Cross-check invoices and payments"],
  ["Reporting", "See sales trends and profit and loss in one dashboard", "Combine exports or build reports yourself"],
  ["Follow-up", "Review low-stock and slow-moving inventory alerts", "Check stock reports for items that need attention"],
];

export function ComparisonSection() {
  return (
    <section id="comparison" className={styles.section} aria-labelledby="comparison-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="comparison-title">One workspace or separate records?</h2>
          <p>Compare how common tasks work in Solicio and when you track each part of the business by hand.</p>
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
