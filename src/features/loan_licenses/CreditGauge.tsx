import { Activity, Gauge } from "lucide-react";
import styles from "./Loan.module.css";

const ratings = ["Poor", "Fair", "Good", "Very good", "Excellent"];

export function creditTier(score: number) {
  if (score >= 750) return 4;
  if (score >= 700) return 3;
  if (score >= 650) return 2;
  if (score >= 600) return 1;
  return 0;
}

export default function CreditGauge({ score = 0, current = false }: { score: number; current?: boolean }) {
  const hasScore = Number.isFinite(score) && score >= 300 && score <= 850;
  const tier = creditTier(score);

  return (
    <div className={styles.gauge} aria-live="polite">
      <div className={styles.gaugeHeading}>
        <Gauge size={21} aria-hidden="true" />
        <div>
          <h3>Estimated credit score</h3>
          {hasScore && <p>{current ? "Based on these inputs" : "Last simulation"}</p>}
        </div>
      </div>
      {hasScore ? (
        <>
          <strong className={styles.score}>{score} <small>/ 850</small></strong>
          <div className={styles.meter} role="meter" aria-label="Estimated credit score" aria-valuemin={300} aria-valuemax={850} aria-valuenow={score}>
            <span style={{ width: `${(score - 300) / 5.5}%` }} />
          </div>
          <div className={styles.scale} aria-hidden="true"><span>300</span><span>850</span></div>
          <dl className={styles.gaugeMetrics}>
            <div><dt>Simulated rating</dt><dd>{ratings[tier]}</dd></div>
            <div><dt>Relative risk in this model</dt><dd>{tier <= 1 ? "Higher" : tier === 2 ? "Moderate" : "Lower"}</dd></div>
          </dl>
        </>
      ) : (
        <div className={styles.gaugeEmpty}>
          <Activity size={28} aria-hidden="true" />
          <p>Calculate an estimate to see your score and rating.</p>
        </div>
      )}
      <p className={styles.gaugeNote}>This illustration uses the values you enter. Lenders use their own credit checks and eligibility criteria.</p>
    </div>
  );
}
