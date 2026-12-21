import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { HomePrimaryLink } from "./HomeControls";
import styles from "./Homepage.module.css";

const plans = [
  {
    name: "Free",
    price: "₹0",
    description: "For businesses setting up their first inventory.",
    features: ["Up to 100 products", "Basic stock tracking", "Daily sales reports", "Mobile access", "Email support"],
  },
  {
    name: "Pro",
    price: "₹499",
    description: "For growing teams that need alerts and deeper reporting.",
    features: ["Unlimited products", "Real-time stock tracking", "Business insights and alerts", "Profit and loss analytics", "Trend analysis", "Priority support", "Multi-user access"],
  },
  {
    name: "Business",
    price: "₹999",
    description: "For established businesses with multiple locations.",
    features: ["Everything in Pro", "Multiple store locations", "Advanced reporting", "API access", "Custom integrations", "Dedicated account manager", "White-label option"],
  },
];

export function PricingSection() {
  return (
    <section id="pricing" className={`${styles.section} ${styles.tintedSection}`} aria-labelledby="pricing-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="pricing-title">A plan for each stage.</h2>
          <p>Start with inventory and sales, then choose more reporting and support as your business grows.</p>
        </div>
        <div className={styles.planGrid}>
          {plans.map(({ name, price, description, features }) => (
            <article key={name} className={styles.plan} data-plan={name.toLowerCase()}>
              <h3>{name}</h3>
              <p>{description}</p>
              <div className={styles.price}><strong>{price}</strong><span> / month</span></div>
              {name === "Free" ? (
                <HomePrimaryLink className={styles.secondaryButton} label="Start free" />
              ) : (
                <Link
                  href="/contact"
                  prefetch={false}
                  className={name === "Pro" ? styles.primaryButton : styles.secondaryButton}
                >
                  {name === "Pro" ? "Ask about Pro" : "Contact sales"}
                  <ArrowUpRight size={17} aria-hidden="true" />
                </Link>
              )}
              <ul>
                {features.map((feature) => (
                  <li key={feature}><Check size={17} aria-hidden="true" /> {feature}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
