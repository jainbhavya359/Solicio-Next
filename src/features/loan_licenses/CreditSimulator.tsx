"use client";

import { useState, type FormEvent } from "react";
import { Calculator } from "lucide-react";
import { useCreditStore } from "@/src/store/useCreditStore";
import marketing from "@/src/components/home/Homepage.module.css";
import CreditGauge, { creditTier } from "./CreditGauge";
import styles from "./Loan.module.css";

const defaults = { onTime: 95, utilization: 30, history: 5, inquiries: 2 };
const fields = [
  { key: "onTime", label: "Payments made on time", max: 100, unit: "%" },
  { key: "utilization", label: "Credit utilization", max: 100, unit: "%" },
  { key: "history", label: "Length of credit history", max: 30, unit: " years" },
  { key: "inquiries", label: "Hard credit inquiries", max: 20, unit: "" },
] as const;

export default function CreditSimulator() {
  const [values, setValues] = useState(defaults);
  const [calculatedFor, setCalculatedFor] = useState<typeof defaults>();
  const score = useCreditStore(state => state.show ? state.score : 0);
  const current = calculatedFor && fields.every(({ key }) => calculatedFor[key] === values[key]);

  function estimate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const paymentFactor = (values.onTime / 100) * 35;
    const utilizationFactor = (1 - values.utilization / 100) * 30;
    const historyFactor = Math.min(values.history / 20, 1) * 15;
    const inquiryFactor = Math.max(1 - values.inquiries / 10, 0) * 20;
    const simulated = Math.round(300 + (paymentFactor + utilizationFactor + historyFactor + inquiryFactor) * 5.5);
    useCreditStore.setState({ index: creditTier(simulated), score: Math.min(Math.max(simulated, 300), 850), show: true });
    setCalculatedFor(values);
  }

  return (
    <div className={styles.split}>
      <form className={styles.sliders} onSubmit={estimate}>
        {fields.map(({ key, label, max, unit }) => (
          <div key={key} className={styles.sliderField}>
            <div>
              <label htmlFor={`credit-${key}`}>{label}</label>
              <output htmlFor={`credit-${key}`}>{values[key]}{unit}</output>
            </div>
            <input
              id={`credit-${key}`}
              type="range"
              min={0}
              max={max}
              value={values[key]}
              aria-valuetext={`${values[key]}${unit}`}
              onChange={event => {
                const value = Number(event.target.value);
                setValues(previous => ({ ...previous, [key]: value }));
              }}
            />
          </div>
        ))}
        <button type="submit" className={marketing.primaryButton}>
          <Calculator size={17} aria-hidden="true" /> {score ? "Update estimate" : "Calculate estimate"}
        </button>
      </form>
      <CreditGauge score={score} current={current} />
    </div>
  );
}
