import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { HomePrimaryLink } from "./HomeControls";
import styles from "./Homepage.module.css";

export function CTASection() {
  return (
    <section className={styles.cta} aria-labelledby="cta-title">
      <span className={styles.ctaWatermark} aria-hidden="true">Solicio</span>
      <div className={`${styles.container} ${styles.ctaInner}`}>
        <div>
          <h2 id="cta-title">Start with today’s numbers.</h2>
          <p>Bring your first products and sales into Solicio and see how they connect.</p>
        </div>
        <div className={styles.buttonRow}>
          <HomePrimaryLink className={styles.primaryButton} label="Get started free" />
          <Link href="/contact" prefetch={false} className={styles.secondaryButton}>
            Talk to us <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
