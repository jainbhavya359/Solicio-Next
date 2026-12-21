import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowUpRight, Calculator, Landmark, Plus, ShieldCheck } from "lucide-react";
import CreditSimulator from "../features/loan_licenses/CreditSimulator";
import LoanEntryForm from "../features/loan_licenses/LoanEntryForm";
import { InsightPanel } from "../features/Insights/InsightPanel";
import workspace from "../features/Insights/BusinessInsights.module.css";
import marketing from "./home/Homepage.module.css";
import styles from "../features/loan_licenses/Loan.module.css";

export { default as CreditGauge } from "../features/loan_licenses/CreditGauge";

const resources = [
  {
    name: "Pradhan Mantri MUDRA Yojana",
    description: "A lending scheme for micro enterprises with term loan and working capital options.",
    href: "https://www.financialservices.gov.in/pradhan-mantri-mudra-yojana-pmmy",
    icon: Landmark,
  },
  {
    name: "CGTMSE Credit Guarantee Scheme",
    description: "Credit guarantees for eligible micro and small enterprises through participating lenders.",
    href: "https://www.cgtmse.in/Default/ViewFile/?id=1749476328671_Credit+Guarantee+Coverage+Process+for+MSEs.pdf&path=Page#page=1",
    icon: ShieldCheck,
  },
  {
    name: "SIDBI MSME loans",
    description: "Explore direct financing options for machinery, business projects, and working capital.",
    href: "https://www.sidbi.in/en/home-product",
    icon: Landmark,
  },
];

export default function Loan() {
  return (
    <main id="loan-main" className={`${marketing.container} ${workspace.workspace}`} tabIndex={-1}>
      <header className={workspace.heading}>
        <div>
          <Link href="/features" className={workspace.backLink} prefetch={false}>
            <ArrowLeft size={16} aria-hidden="true" /> All tools
          </Link>
          <h1>Loans &amp; credit</h1>
          <p>Explore how credit factors affect an estimate, calculate monthly payments, and record loans for your business.</p>
        </div>
        <div className={workspace.actionBar}>
          <a className={marketing.primaryButton} href="#record-loan">
            <Plus size={17} aria-hidden="true" /> Record a loan
          </a>
          <a className={marketing.secondaryButton} href="#funding-resources">
            Funding resources <ArrowDown size={17} aria-hidden="true" />
          </a>
        </div>
      </header>

      <div className={styles.sections}>
        <InsightPanel
          id="credit-simulator"
          title="Credit score simulator"
          description="Adjust the four inputs to see how they affect an illustrative score."
          icon={Calculator}
        >
          <CreditSimulator />
        </InsightPanel>

        <InsightPanel
          id="record-loan"
          title="Record a loan"
          description="Estimate your monthly payment and save an existing loan to your business records."
          icon={Landmark}
        >
          <LoanEntryForm />
        </InsightPanel>

        <InsightPanel id="funding-resources" title="Funding resources" description="Review current terms and eligibility on each provider’s official site." icon={Landmark}>
          <ul className={styles.resources}>
            {resources.map(({ name, description, href, icon: Icon }) => (
              <li key={name}>
                <a href={href} target="_blank" rel="noopener noreferrer" className={styles.resource}>
                  <span className={workspace.iconTile}><Icon size={20} aria-hidden="true" /></span>
                  <span>
                    <strong>{name}</strong>
                    <span className={styles.resourceDescription}>{description}</span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        </InsightPanel>
      </div>
    </main>
  );
}
