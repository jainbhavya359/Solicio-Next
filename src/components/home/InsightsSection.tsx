import { ArrowDownRight, Bell, Boxes, PackageOpen, ReceiptText } from "lucide-react";
import styles from "./Homepage.module.css";

const alerts = [
  { icon: PackageOpen, title: "Low stock", message: "Only 15 units of Basmati Rice remain.", detail: "15 units", tone: "attention" },
  { icon: ReceiptText, title: "Outstanding receivables", message: "Three customer invoices are awaiting payment.", detail: "₹15,200", tone: "positive" },
  { icon: Boxes, title: "Slow-moving stock", message: "Premium Tea has had no sales in 45 days.", detail: "45 days", tone: "neutral" },
];

export function InsightsSection() {
  return (
    <section id="insights" className={`${styles.container} ${styles.insightsSection}`} aria-labelledby="insights-title">
      <div className={styles.insightsPanel}>
        <div className={styles.insightsCopy}>
          <h2 id="insights-title">Know what needs a closer look.</h2>
          <p>Spot stock shortages and unpaid balances while there’s still time to act.</p>
          <a href="#comparison" className={styles.insightsLink}>
            Compare workflows <ArrowDownRight size={17} aria-hidden="true" />
          </a>
        </div>
        <div className={styles.alertPanel}>
          <div className={styles.alertHeader}>
            <h3><Bell size={17} aria-hidden="true" /> Business alerts</h3>
            <span className={styles.sampleLabel}>Sample data</span>
          </div>
          <ul className={styles.alerts}>
            {alerts.map(({ icon: Icon, title, message, detail, tone }) => (
              <li key={title}>
                <span className={styles.alertIcon} data-tone={tone}><Icon size={19} aria-hidden="true" /></span>
                <div><h4>{title}</h4><p>{message}</p></div>
                <span className={styles.alertDetail}>{detail}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
