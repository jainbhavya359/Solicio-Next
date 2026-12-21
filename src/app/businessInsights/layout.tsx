import { MarketingShell } from "@/src/components/home/HomeChrome";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <MarketingShell page="insights">{children}</MarketingShell>;
}
