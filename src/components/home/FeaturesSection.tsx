import Link from "next/link";
import { ArrowUpRight, Bell, ChartNoAxesColumn, FileText, Package, Users, Wallet } from "lucide-react";
import styles from "./Homepage.module.css";

const features = [
  {
    id: "feature-inventory", icon: Package, title: "Inventory",
    description: "Track quantities, stock value, and item movement as you buy and sell.",
  },
  {
    id: "feature-sales", icon: ChartNoAxesColumn, title: "Sales & purchases",
    description: "Record transactions and see how sales and purchases change over time.",
  },
  {
    id: "feature-cash", icon: Wallet, title: "Cash flow",
    description: "See what customers owe, what you owe suppliers, and what cash is coming in or going out.",
  },
  {
    id: "feature-reports", icon: FileText, title: "Reports",
    description: "Review profit and loss, margins, stock valuation, and sales trends.",
  },
  {
    id: "feature-contacts", icon: Users, title: "Customers & suppliers",
    description: "Keep customer and supplier records alongside their transactions and balances.",
  },
  {
    id: "feature-alerts", icon: Bell, title: "Business alerts",
    description: "Spot low stock, slow-moving products, and outstanding receivables.",
  },
];

export function FeaturesSection() {
  return (
    <section id="features" className={`${styles.section} ${styles.tintedSection}`} aria-labelledby="features-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="features-title">The tools behind your day.</h2>
          <p>From the first sale to the next stock order, keep the details together and see how they add up.</p>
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
