import type { ReactNode } from "react";
import { MarketingShell } from "@/src/components/home/HomeChrome";

export default function Layout({ children }: { children: ReactNode }) {
  return <MarketingShell page="contact">{children}</MarketingShell>;
}
