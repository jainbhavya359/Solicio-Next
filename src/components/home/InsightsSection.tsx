import {
  ArrowDownRight,
  Bell,
  Boxes,
  FileWarning,
  PackageOpen,
  ReceiptText,
  Truck,
} from "lucide-react";
import styles from "./Homepage.module.css";

const alerts = [
  {
    icon: FileWarning,
    title: "GSTR-2B ITC at risk",
    message: "1 supplier invoice has a ₹500 tax mismatch; 1 bill is missing in 2B.",
    detail: "Review 2B",
    tone: "attention",
  },
  {
    icon: PackageOpen,
    title: "Low stock",
    message: "Only 15 units of Basmati Rice remain based on recent sales pace.",
    detail: "15 units",
    tone: "attention",
  },
  {
    icon: ReceiptText,
    title: "Outstanding receivables",
    message: "Three customer invoices are awaiting settlement.",
    detail: "₹15,200",
    tone: "positive",
  },
  {
    icon: Truck,
    title: "E-Way Bill reminder",
    message: "Invoice SAL-2026-004 exceeds ₹50,000 for goods movement.",
    detail: "> ₹50k",
    tone: "positive",
  },
  {
    icon: Boxes,
    title: "Slow-moving stock",
    message: "Premium Tea has had no sales in 45 days—capital tied up.",
    detail: "45 days",
    tone: "neutral",
  },
];

export function InsightsSection() {
  return (
    <section id="insights" className={`${styles.container} ${styles.insightsSection}`} aria-labelledby="insights-title">
      <div className={styles.insightsPanel}>
        <div className={styles.insightsCopy}>
          <h2 id="insights-title">Know what needs a closer look.</h2>
          <p>
            Solicio watches your stock movement, sales trends, receivables, and GST compliance continuously—turning raw ledger entries into clear next actions.
          </p>

          <div className={styles.healthStrip} aria-label="Sample Business Health Score">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span className={styles.healthScoreNum}>78</span>
              <div className={styles.healthMeta}>
                <strong>Business Health Score</strong>
                <span>Scored out of 100 in real time</span>
              </div>
            </div>
            <div className={styles.healthPills}>
              <span>Sales trend</span>
              <span>Stock movement</span>
              <span>Inventory cover</span>
              <span>Activity</span>
            </div>
          </div>

          <a href="#comparison" className={styles.insightsLink}>
            Compare workflows <ArrowDownRight size={17} aria-hidden="true" />
          </a>
        </div>

        <div className={styles.alertPanel}>
          <div className={styles.alertHeader}>
            <h3><Bell size={17} aria-hidden="true" /> Alerts & insights</h3>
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
