import styles from "./Homepage.module.css";

const steps = [
  {
    title: "Guided GST setup",
    description: "Complete one-time onboarding with your GSTIN, legal name, state code, and print preferences.",
  },
  {
    title: "Add products & HSN",
    description: "Save items with HSN/SAC, NIC UQC units, GST rates, and optional composite recipes.",
  },
  {
    title: "Bill, print & stamp",
    description: "Record multi-item purchases and sales, print Tally-style A4/A5/80mm bills, and generate IRN or E-Way Bills.",
  },
  {
    title: "Reconcile & act",
    description: "Export GSTR-1 JSON, match GSTR-2B across ±1 month, and review health scores and smart alerts.",
  },
];

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className={styles.section} aria-labelledby="workflow-title">
      <div className={styles.container}>
        <div className={styles.sectionIntro}>
          <h2 id="workflow-title">From setup to monthly filing prep.</h2>
          <p>Start with the basics. Every bill you save automatically keeps your inventory, books, GST registers, and alerts up to date.</p>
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
