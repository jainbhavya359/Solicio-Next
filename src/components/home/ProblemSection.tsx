import { Boxes, CircleDollarSign, ListChecks } from "lucide-react";
import styles from "./Homepage.module.css";

const problems = [
  {
    icon: Boxes,
    title: "Stock surprises",
    description: "When stock counts live in different places, it’s hard to know what to reorder before you run out.",
  },
  {
    icon: CircleDollarSign,
    title: "Money tied up",
    description: "Unpaid invoices and slow-moving inventory can tie up cash you need for your next purchase.",
  },
  {
    icon: ListChecks,
    title: "Too much reconciliation",
    description: "Matching sales, purchases, and payments by hand takes time away from running the business.",
  },
];

export function ProblemsSection() {
  return (
    <section className={styles.section} aria-labelledby="problems-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="problems-title">When the numbers live apart.</h2>
          <p>Stock, sales, and payments affect each other. Keeping them in separate records makes it harder to see what needs attention.</p>
        </div>
        <div className={styles.editorialGrid}>
          {problems.map(({ icon: Icon, title, description }) => (
            <article key={title}>
              <Icon size={24} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
