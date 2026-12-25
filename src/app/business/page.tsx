import type { Metadata } from "next";
import Business from "@/src/components/Business";
import { MarketingShell } from "@/src/components/home/HomeChrome";

export const metadata: Metadata = {
    title: "Business Knowledge | Solicio",
    description:
        "Practical guides to double-entry books, GST billing, GSTR-1 & GSTR-2B reconciliation, FIFO inventory costing, cash flow, and compliance.",
};

export default function BusinessPage() {
    return (
        <MarketingShell page="business">
            <Business />
        </MarketingShell>
    );
}