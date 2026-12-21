import Link from "next/link";
import { ArrowUpRight, ChevronDown, CircleCheck, TriangleAlert } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { subMoney } from "@/src/utils/money";
import type { CashFlowData } from "./CashFlow";
import styles from "./BusinessInsights.module.css";

export { InsightPanel } from "./InsightPanel";

type Tone = "positive" | "warning" | "critical";

export interface StockAlertData {
  alerts: {
    count: number;
    products: {
      product: string;
      unit: string;
      quantity: number;
      avgDailySales: number;
      daysLeft: number | null;
      severity: "CRITICAL" | "MEDIUM" | "LOW";
      reason: string;
      status: string;
    }[];
  };
  noAlerts: unknown[];
}

const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const signedMoney = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});

export function formatAmount(value: number, showSign = false) {
  return (showSign ? signedMoney : money).format(value);
}

export function InsightFeedback({
  children,
  onRetry,
  loading = false,
}: {
  children: ReactNode;
  onRetry?: () => void;
  loading?: boolean;
}) {
  return (
    <div className={styles.feedback} role={onRetry ? "alert" : "status"}>
      {loading && <span className={styles.spinner} aria-hidden="true" />}
      <span>{children}</span>
      {onRetry && <button type="button" className={styles.quietButton} onClick={onRetry}>Retry</button>}
    </div>
  );
}

export function InsightMetrics({
  items,
}: {
  items: { label: string; value: ReactNode; tone?: Tone }[];
}) {
  return (
    <dl className={styles.metrics}>
      {items.map(({ label, value, tone }) => (
        <div key={label} data-tone={tone}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function InsightDisclosure({
  id,
  open,
  onToggle,
  label,
  children,
}: {
  id: string;
  open: boolean;
  onToggle: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className={styles.disclosure}>
      <button
        type="button"
        className={styles.quietButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={onToggle}
      >
        {open ? "Hide details" : label}
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div id={id} hidden={!open}>
        {open && children}
      </div>
    </div>
  );
}

export function LowStockDetails({ data, showInventoryLink = true }: { data: StockAlertData; showInventoryLink?: boolean }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const hasAlerts = data.alerts.count > 0;
  const withoutAlerts = data.noAlerts.length;

  return (
    <>
      <div className={styles.stockStatus} data-tone={hasAlerts ? "warning" : "positive"}>
        {hasAlerts ? <TriangleAlert size={20} aria-hidden="true" /> : <CircleCheck size={20} aria-hidden="true" />}
        <div>
          <strong>{hasAlerts ? `${data.alerts.count} ${data.alerts.count === 1 ? "product needs" : "products need"} attention` : "No low-stock alerts"}</strong>
          {withoutAlerts > 0 && <p>{withoutAlerts} {withoutAlerts === 1 ? "product" : "products"} without alerts</p>}
        </div>
      </div>
      {hasAlerts && (
        <InsightDisclosure id={id} open={open} onToggle={() => setOpen(value => !value)} label="Review alerts">
          <ul className={styles.detailList}>
            {data.alerts.products.map((product) => (
              <li key={JSON.stringify([product.product, product.unit])}>
                <div className={styles.detailHeader}>
                  <div>
                    <h3>{product.product}</h3>
                    <p>{product.status}</p>
                  </div>
                  <span className={styles.pill} data-tone={product.severity === "CRITICAL" ? "critical" : "warning"}>
                    {product.severity.toLowerCase()}
                  </span>
                </div>
                <InsightMetrics items={[
                  { label: "In stock", value: `${product.quantity} ${product.unit}` },
                  { label: "Days left", value: product.daysLeft ?? "—" },
                  { label: "Daily sales", value: product.avgDailySales.toLocaleString("en-IN", { maximumFractionDigits: 2 }) },
                ]} />
                <p className={styles.note}>{product.reason}</p>
              </li>
            ))}
          </ul>
        </InsightDisclosure>
      )}
      {showInventoryLink && <Link className={styles.textLink} href="/inventory" prefetch={false}>
        Inventory <ArrowUpRight size={16} aria-hidden="true" />
      </Link>}
    </>
  );
}

export function CashFlowDetails({ data }: { data: CashFlowData }) {
  const difference = subMoney(data.sales, data.purchases);

  return (
    <>
      <div className={styles.cashSummary}>
        <div>
          <p>Sales less purchases</p>
          <strong>{formatAmount(difference, true)}</strong>
        </div>
        <span className={styles.pill}>{data.period}</span>
      </div>
      <InsightMetrics items={[
        { label: "Recorded sales", value: formatAmount(data.sales) },
        { label: "Recorded purchases", value: formatAmount(data.purchases) },
      ]} />
      <Link href="/transactions" prefetch={false} className={styles.textLink}>
        View transactions <ArrowUpRight size={16} aria-hidden="true" />
      </Link>
    </>
  );
}

