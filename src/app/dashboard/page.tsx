import type { Metadata } from "next";
import Dashboard from "@/src/features/dashboard/DashBoard";
import { resolveAuthenticatedEmail } from "@/src/lib/auth/session";
import { getOverviewCriticalData } from "@/src/lib/services/overview";
import { getHealthSummary } from "@/src/lib/services/health";
import { formatBusinessDateYMD } from "@/src/utils/dates";
import type { OverviewCriticalPayload } from "@/src/lib/services/overview";
import type { BusinessHealthData } from "@/src/features/health/BusinessHealthCard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Dashboard | Solicio",
  description:
    "Track revenue, profit, inventory health, cash flow, ledger activity, loans, and business alerts in one workspace.",
};

export default async function DashboardPage() {
  const now = new Date();
  const defaultStart = new Date(now.getTime() - 7 * 86_400_000);
  const initialFromDate = formatBusinessDateYMD(defaultStart);
  const initialToDate = formatBusinessDateYMD(now);

  let initialOverview: OverviewCriticalPayload | null = null;
  let initialHealth: BusinessHealthData | null = null;

  try {
    const auth = await resolveAuthenticatedEmail();
    if (auth?.email) {
      const [overviewRes, healthRes] = await Promise.allSettled([
        getOverviewCriticalData(auth.email, initialFromDate, initialToDate),
        getHealthSummary(auth.email),
      ]);

      if (overviewRes.status === "fulfilled") {
        initialOverview = overviewRes.value.data;
      } else {
        console.error("SSR overview prefetch failed:", overviewRes.reason);
      }

      if (healthRes.status === "fulfilled") {
        initialHealth = healthRes.value.data;
      } else {
        console.error("SSR health prefetch failed:", healthRes.reason);
      }
    }
  } catch (err) {
    // Graceful fallback: client Dashboard will fetch normally if SSR auth/prefetch throws.
    console.error("Dashboard SSR init error:", err);
  }

  return (
    <Dashboard
      initialFromDate={initialFromDate}
      initialToDate={initialToDate}
      initialOverview={initialOverview}
      initialHealth={initialHealth}
    />
  );
}
