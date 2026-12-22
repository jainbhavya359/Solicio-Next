import Link from "next/link";
import {
  ArrowUpRight,
  Bell,
  BookOpen,
  ChartNoAxesColumn,
  FileJson,
  Landmark,
  Package,
  Printer,
  ShieldCheck,
  Users,
} from "lucide-react";
import styles from "./Homepage.module.css";

const features = [
  {
    id: "feature-books",
    icon: Landmark,
    title: "Books of accounts",
    description: "Purchase & Sales Registers, Cash & Bank Book, Day Book, and GST Summary updated automatically on every transaction.",
  },
  {
    id: "feature-gst",
    icon: FileJson,
    title: "GSTR-1 & GSTR-2B",
    description: "Export GSTR-1 JSON in one click and reconcile GSTR-2B via drag-and-drop JSON/CSV, Excel paste, fuzzy matching, and saved decisions.",
  },
  {
    id: "feature-invoices",
    icon: Printer,
    title: "Rule 46 bills & e-Invoice",
    description: "Multi-item GST invoices, Tally-style A4/A5/80mm printing, NIC Schema v1.1 sandbox IRN + QR codes, and E-Way Bills (> ₹50k).",
  },
  {
    id: "feature-inventory",
    icon: Package,
    title: "Inventory & FIFO costing",
    description: "Real-time stock quantities, FIFO cost layers, composite product recipes, valuation reports, and zero-stock catalog visibility.",
  },
  {
    id: "feature-ledger",
    icon: BookOpen,
    title: "Immutable double-entry ledger",
    description: "Idempotent voucher posting, reversal-based corrections, and active-IRN guards that protect audit history.",
  },
  {
    id: "feature-alerts",
    icon: Bell,
    title: "Alerts & health score",
    description: "0–100 Business Health Score alongside smart alerts for low stock, dead/slow-moving inventory, and overdue receivables.",
  },
  {
    id: "feature-sales",
    icon: ChartNoAxesColumn,
    title: "Trends & forecasts",
    description: "Compare current vs previous periods with curve/bar toggles, profit margin tracking, top products, and sales forecasts.",
  },
  {
    id: "feature-contacts",
    icon: Users,
    title: "Parties, loans & cash flow",
    description: "Track customer and supplier GSTINs, payment terms, receivables, payables, active loans, and business licenses together.",
  },
  {
    id: "feature-reliability",
    icon: ShieldCheck,
    title: "Fast cache & clear errors",
    description: "SSR-prefetched overview backed by Upstash Redis caching, plus persistent plain-English error explanations with fixes.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className={`${styles.section} ${styles.tintedSection}`} aria-labelledby="features-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="features-title">Everything behind your daily books.</h2>
          <p>From the first purchase order to monthly GSTR-1 export and GSTR-2B matching, every module stays in sync.</p>
        </div>
        <div className={styles.featureGrid}>
          {features.map(({ id, icon: Icon, title, description }) => (
            <article id={id} key={id} className={styles.feature}>
              <span className={styles.featureIcon}><Icon size={24} aria-hidden="true" /></span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
        <Link href="/features" prefetch={false} className={styles.textLink}>
          Explore all features <ArrowUpRight size={17} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
