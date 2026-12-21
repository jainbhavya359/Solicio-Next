"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useUser } from "@clerk/nextjs";
import { ArrowUpRight, ReceiptText } from "lucide-react";
import { calculateEMI } from "@/src/utils/emiCal";
import { formatAmount, InsightFeedback } from "../Insights/BusinessInsightCards";
import marketing from "@/src/components/home/Homepage.module.css";
import styles from "./Loan.module.css";

const emptyLoan = {
  purpose: "",
  lender: "",
  principal: "",
  rate: "",
  term: "",
  unit: "months",
  startDate: "",
};
type LoanDraft = typeof emptyLoan;

function previewLoan({ principal, rate, term, unit }: LoanDraft) {
  const principalAmount = Number(principal.replaceAll(",", ""));
  const annualRate = Number(rate);
  const tenure = Number(term);
  const tenureMonths = tenure * (unit === "years" ? 12 : 1);
  if (
    !Number.isFinite(principalAmount) || principalAmount <= 0 ||
    !rate || !Number.isFinite(annualRate) || annualRate < 0 ||
    !Number.isSafeInteger(tenure) || tenure <= 0 || !Number.isSafeInteger(tenureMonths)
  ) return null;

  try {
    return calculateEMI({ principal: principalAmount, annualRate, tenureMonths });
  } catch {
    return null;
  }
}

export default function LoanEntryForm() {
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  if (!email) {
    return (
      <InsightFeedback loading={!isLoaded}>
        {isLoaded ? "A signed-in account with an email address is required to save a loan." : "Loading your account…"}
      </InsightFeedback>
    );
  }
  return <LoanForm key={email} email={email} name={user?.fullName} />;
}

function LoanForm({ email, name }: { email: string; name?: string | null }) {
  const [draft, setDraft] = useState(emptyLoan);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>();
  const inFlight = useRef(false);
  const estimate = previewLoan(draft);

  function update(key: keyof LoanDraft, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }));
    setFeedback(undefined);
  }

  async function saveLoan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    const loanType = draft.purpose.trim();
    const lender = draft.lender.trim();
    if (!loanType || !lender || !draft.startDate || !estimate) {
      setFeedback({ message: "Enter a lender, purpose, start date, and valid loan terms.", error: true });
      return;
    }

    inFlight.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email, name, loanType, lender,
          principalAmount: Number(draft.principal.replaceAll(",", "")),
          interestRate: Number(draft.rate),
          tenure: Number(draft.term),
          tenureUnit: draft.unit,
          repaymentFrequency: "monthly",
          loanStartDate: draft.startDate,
          firstEmIDate: draft.startDate,
        }),
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(typeof data?.error === "string" ? data.error : "Couldn’t save the loan.");
      }
      setDraft(emptyLoan);
      setFeedback({ message: "Loan saved. You can find it under Loans in your dashboard." });
    } catch (error) {
      setFeedback({ message: error instanceof Error ? error.message : "Couldn’t save the loan.", error: true });
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return (
    <div className={styles.split}>
      <form className={styles.loanForm} onSubmit={saveLoan} aria-busy={pending}>
        <fieldset disabled={pending} className={styles.fields}>
          <label>
            Loan purpose
            <input required maxLength={20} placeholder="Working capital" value={draft.purpose} onChange={event => update("purpose", event.target.value)} />
          </label>
          <label>
            Lender
            <input required maxLength={30} placeholder="Bank or lender name" value={draft.lender} onChange={event => update("lender", event.target.value)} />
          </label>
          <label>
            Principal amount (₹)
            <input required type="text" inputMode="decimal" placeholder="100000" value={draft.principal}
              onChange={event => {
                if (/^[\d,]*\.?\d*$/.test(event.target.value)) update("principal", event.target.value);
              }} />
          </label>
          <label>
            Annual interest rate (%)
            <input required type="number" min={0} step="any" inputMode="decimal" placeholder="12" value={draft.rate}
              onChange={event => update("rate", event.target.value)} />
          </label>
          <label>
            Loan term
            <input required type="number" min={1} step={1} inputMode="numeric" placeholder="12" value={draft.term}
              onChange={event => update("term", event.target.value)} />
          </label>
          <label>
            Term unit
            <select value={draft.unit} onChange={event => update("unit", event.target.value)}>
              <option value="months">Months</option>
              <option value="years">Years</option>
            </select>
          </label>
          <label className={styles.startDate}>
            Loan start date
            <input required type="date" value={draft.startDate} onChange={event => update("startDate", event.target.value)} aria-describedby="loan-first-payment" />
            <span id="loan-first-payment">This date is also recorded as the first payment date.</span>
          </label>
          <button type="submit" className={marketing.primaryButton}>
            {pending ? "Saving loan…" : "Save loan"}
          </button>
        </fieldset>
        {feedback && (
          <div className={styles.formMessage} role={feedback.error ? "alert" : "status"}>
            <p>{feedback.message}</p>
            {!feedback.error && (
              <Link href="/dashboard" prefetch={false}>
                Open dashboard <ArrowUpRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        )}
      </form>
      <PaymentPreview estimate={estimate} />
    </div>
  );
}

function PaymentPreview({ estimate }: { estimate: ReturnType<typeof previewLoan> }) {
  return (
    <aside className={styles.payment} aria-labelledby="loan-payment-title">
      <div className={styles.paymentHeading}>
        <ReceiptText size={20} aria-hidden="true" /> <h3 id="loan-payment-title">Payment estimate</h3>
      </div>
      {estimate ? (
        <>
          <p className={styles.paymentLabel}>Estimated monthly payment</p>
          <strong className={styles.paymentAmount}>{formatAmount(estimate.emi)}</strong>
          <dl className={styles.paymentDetails}>
            <div><dt>Total interest</dt><dd>{formatAmount(estimate.totalInterest)}</dd></div>
            <div><dt>Total repayment</dt><dd>{formatAmount(estimate.totalPayable)}</dd></div>
          </dl>
          <p className={styles.paymentNote}>Based on a fixed annual rate and monthly repayments.</p>
        </>
      ) : (
        <p className={styles.paymentNote}>Enter the principal, annual interest rate, and loan term to estimate repayments.</p>
      )}
    </aside>
  );
}
