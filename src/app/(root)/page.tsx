import type { Metadata } from "next";
import Homepage from "@/src/components/home/Homepage";

export const metadata: Metadata = {
  title: "Solicio | Stock, sales and cash flow in one place",
  description: "Track inventory, record sales and purchases, and understand your cash flow with Solicio, a business dashboard for small businesses.",
};

export default function Home() {
  return <Homepage />;
}
