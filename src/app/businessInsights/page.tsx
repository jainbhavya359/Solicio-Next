import type { Metadata } from "next";
import BusinessInsights from "@/src/components/BusinessInsights";

export const metadata: Metadata = {
  title: "Business Insights | Solicio",
  description: "Review stock alerts, recorded sales and purchases, slow-moving products, and inventory valuation.",
};

export default function BusinessInsightsPage() {
  return <BusinessInsights />;
}
