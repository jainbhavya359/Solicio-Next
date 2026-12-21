import type { Metadata } from "next";
import Dashboard from "@/src/features/dashboard/DashBoard";

export const metadata: Metadata = {
  title: "Dashboard | Solicio",
  description: "Track revenue, profit, inventory health, cash flow, ledger activity, loans, and business alerts in one workspace.",
};

export default function DashboardPage() {
  return <Dashboard />;
}
