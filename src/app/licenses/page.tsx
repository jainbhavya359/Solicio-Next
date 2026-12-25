import type { Metadata } from "next";
import Licenses from "@/src/features/loan_licenses/Licenses";
import { MarketingShell } from "@/src/components/home/HomeChrome";

export const metadata: Metadata = {
  title: "Licenses & Compliance | Solicio",
  description:
    "Record business licenses, track Active, Expiring, and Expired status, and review official Indian registration portals.",
};

export default function LicensesPage() {
  return (
    <MarketingShell page="licenses">
      <Licenses />
    </MarketingShell>
  );
}
