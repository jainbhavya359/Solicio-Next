"use client";

import Link from "next/link";
import { useId, useState } from "react";
import type { SlowMovingItem } from "./SlowMovingStockView";
import { ArrowUpRight } from "lucide-react";
import { formatAmount, InsightDisclosure, InsightFeedback, InsightMetrics } from "./BusinessInsightCards";
import styles from "./BusinessInsights.module.css";

export interface SlowMovingStockData {
  slowMovingCount: number;
  slowStockValue: number;
  slowMoving: SlowMovingItem[];
}

export default function InsightsSlowMoving({
  slowMovingCount,
  slowStockValue,
  slowMoving,
}: SlowMovingStockData) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const knownSaleDays = slowMoving.flatMap(({ daysSinceLastSale }) =>
    daysSinceLastSale === null ? [] : [daysSinceLastSale],
  );
  const averageDays = knownSaleDays.length
    ? Math.round(knownSaleDays.reduce((sum, days) => sum + days, 0) / knownSaleDays.length)
    : null;

  return (
    <>
      <InsightMetrics items={[
        { label: "Products flagged", value: slowMovingCount },
        { label: "Stock value", value: formatAmount(slowStockValue) },
        { label: "Average days since last sale", value: averageDays ?? "—" },
      ]} />
      {slowMovingCount === 0 ? (
        <InsightFeedback>No slow-moving products were flagged.</InsightFeedback>
      ) : (
        <InsightDisclosure id={id} open={open} onToggle={() => setOpen(value => !value)} label="Review products">
          <ul className={styles.detailList}>
            {slowMoving.map((item) => (
              <li key={JSON.stringify([item.product, item.unit])}>
                <div className={styles.detailHeader}>
                  <h3>{item.product}</h3>
                  <span className={styles.pill} data-tone={item.category === "dead" ? "critical" : "warning"}>
                    {item.category === "dead" ? "Dead stock" : "Slow moving"}
                  </span>
                </div>
                <InsightMetrics items={[
                  { label: "In stock", value: `${item.quantity} ${item.unit}` },
                  { label: "Stock value", value: formatAmount(item.value) },
                  { label: "Days since last sale", value: item.daysSinceLastSale ?? "No sale recorded" },
                ]} />
                <Link
                  href={{ pathname: "/inventory", query: { action: "sale", product: item.product } }}
                  prefetch={false}
                  className={styles.textLink}
                >
                  Record sale <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </InsightDisclosure>
      )}
    </>
  );
}
