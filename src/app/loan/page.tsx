import type { Metadata } from "next";
import Loan from "@/src/components/Loan";
import { MarketingShell } from "@/src/components/home/HomeChrome";

export const metadata: Metadata = {
  title: "Loans & Credit | Solicio",
  description: "Estimate a credit score, calculate a monthly loan payment, and record the terms of an existing loan.",
};

export default function LoanPage() {
  return <MarketingShell page="loan"><Loan /></MarketingShell>;
}
