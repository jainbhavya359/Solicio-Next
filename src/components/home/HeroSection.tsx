import { ArrowDown, ArrowDownRight, ArrowUpRight, ChartNoAxesColumn, Package, TrendingUp, Wallet } from "lucide-react";
import { HomePrimaryLink } from "./HomeControls";
import styles from "./Homepage.module.css";

const sales = [
  { day: "Mon", height: 32 },
  { day: "Tue", height: 50 },
  { day: "Wed", height: 42 },
  { day: "Thu", height: 64 },
  { day: "Fri", height: 54 },
  { day: "Sat", height: 79 },
  { day: "Sun", height: 94 },
];

const areas = [
  { icon: Package, label: "Books & GST", description: "Registers, GSTR-1 & GSTR-2B", href: "#gst-books" },
  { icon: ChartNoAxesColumn, label: "Sales & FIFO stock", description: "Margins, trends & Rule 46 bills", href: "#feature-sales" },
  { icon: Wallet, label: "Alerts & health", description: "Catch low stock & ITC risk early", href: "#insights" },
];

function DashboardPreview() {
  return (
    <figure className={styles.previewStage} aria-label="Solicio dashboard preview with sample data">
      <div className={styles.previewLines} aria-hidden="true" />
      <div className={styles.preview}>
        <div className={styles.previewHeader}>
          <div className={styles.previewTitle}>
            <span className={styles.previewMark}><TrendingUp size={16} aria-hidden="true" /></span>
            <span>Business overview</span>
          </div>
          <span className={styles.sampleLabel}>Sample data</span>
        </div>

        <div className={styles.previewBody}>
          <div className={styles.salesCard}>
            <div className={styles.salesHead}>
              <div>
                <p>Sales this week</p>
                <p className={styles.salesValue}>₹84,250</p>
              </div>
              <span className={styles.salesDelta}><ArrowUpRight size={14} aria-hidden="true" /> 12.4%</span>
            </div>
            <div className={styles.chart} role="img" aria-label="Sample daily sales trend, rising over the week from Monday to Sunday">
              {sales.map(({ day, height }) => (
                <div key={day} className={styles.chartColumn} aria-hidden="true">
                  <div className={styles.chartBar} style={{ height: `${height}%` }} />
                  <span>{day}</span>
                </div>
              ))}
            </div>
          </div>
          <dl className={styles.previewMetrics}>
            <div>
              <dt><Package size={14} aria-hidden="true" /> Stock value</dt>
              <dd>₹3,28,500</dd>
            </div>
            <div>
              <dt><Wallet size={14} aria-hidden="true" /> GSTR-2B matched</dt>
              <dd>96.4% ITC</dd>
            </div>
          </dl>
        </div>
      </div>
      <figcaption className={styles.previewCaption}>
        <span>Solicio dashboard</span>
        <span>Weekly snapshot</span>
      </figcaption>
    </figure>
  );
}

export default function HeroSection() {
  return (
    <section className={`${styles.container} ${styles.hero}`} aria-labelledby="home-title">
      <div className={styles.heroGrid}>
        <div className={styles.heroCopy}>
          <p className={styles.heroLabel}>Inventory, books & GST workspace for Indian SMBs</p>
          <h1 id="home-title">A clearer view<br className={styles.heroBreak} /> of your business.</h1>
          <p className={styles.heroDescription}>
            Maintain clean books, export GSTR-1, reconcile GSTR-2B, print Tally-style tax invoices, and catch low stock or ITC risks early—all inside one fast workspace.
          </p>
          <div className={styles.buttonRow}>
            <HomePrimaryLink className={styles.primaryButton} label="Get started free" />
            <a className={styles.secondaryButton} href="#how-it-works">
              See how it works <ArrowDown size={17} aria-hidden="true" />
            </a>
          </div>
        </div>
        <DashboardPreview />
      </div>

      <ul className={styles.heroIndex}>
        {areas.map(({ icon: Icon, label, description, href }) => (
          <li key={label}>
            <a href={href}>
              <span className={styles.indexIcon}><Icon size={20} aria-hidden="true" /></span>
              <span><strong>{label}</strong><span>{description}</span></span>
              <ArrowDownRight size={17} className={styles.indexArrow} aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
