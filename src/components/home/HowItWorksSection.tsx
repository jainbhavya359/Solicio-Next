import styles from "./Homepage.module.css";

const steps = [
  { title: "Create an account", description: "Sign up and set up your business profile." },
  { title: "Add your products", description: "Enter your products, prices, and opening stock." },
  { title: "Record activity", description: "Log sales, purchases, and payments as they happen." },
  { title: "Review your numbers", description: "Check reports and alerts to see what needs attention." },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className={styles.section} aria-labelledby="workflow-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="workflow-title">From setup to your first sale.</h2>
          <p>Start with the basics. As you record your day-to-day activity, Solicio builds a clearer picture of your business.</p>
        </div>
        <ol className={styles.steps}>
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <span className={styles.stepNumber} aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
