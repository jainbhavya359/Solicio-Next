import type { Metadata } from "next";
import Services from "@/src/components/Services";

export const metadata: Metadata = {
  title: "Features | Solicio",
  description: "Explore Solicio’s tools for inventory, sales, business insights, loans, licenses, and marketing.",
};

export default function FeaturesPage() {
  return <Services />;
}
