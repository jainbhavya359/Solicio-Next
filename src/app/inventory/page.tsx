import type { Metadata } from "next";
import { Suspense } from "react";
import Inventory, { InventoryLoading } from "@/src/components/Inventory";

export const metadata: Metadata = {
  title: "Inventory & Sales | Solicio",
  description: "Check stock levels, record purchases and sales, and review stock history and financial reports.",
};

export default function InventoryPage() {
  return (
    <Suspense fallback={<InventoryLoading />}>
      <Inventory />
    </Suspense>
  );
}
