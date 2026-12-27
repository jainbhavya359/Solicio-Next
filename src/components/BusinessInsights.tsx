"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Boxes, Package, ReceiptText, ShoppingCart, TrendingDown, Wallet, X } from "lucide-react";
import { Toaster } from "react-hot-toast";
import {
  CashFlowDetails, InsightFeedback, InsightPanel, LowStockDetails, type StockAlertData,
} from "../features/Insights/BusinessInsightCards";
import type { CashFlowData } from "../features/Insights/CashFlow";
import InsightsSlowMoving, { type SlowMovingStockData } from "../features/Insights/InsightsSlowMoving";
import InsightsValuation from "../features/Insights/InsightsValuation";
import { useInsightQuery, type InsightResult } from "../features/Insights/useInsightQuery";
import type { StockReportData, SelectedStockProduct } from "../features/stock/StockReport";
import marketing from "./home/Homepage.module.css";
import styles from "../features/Insights/BusinessInsights.module.css";

const loadingPanel = () => <InsightFeedback loading>Opening workspace…</InsightFeedback>;
const Purchase = dynamic(() => import("../features/stock/Purchase"), { loading: loadingPanel });
const Sale = dynamic(() => import("../features/stock/Sale"), { loading: loadingPanel });
const StockReport = dynamic(() => import("../features/stock/StockReport"), { loading: loadingPanel });

const actions = {
  purchase: { label: "Add purchase", icon: ShoppingCart },
  sale: { label: "Record sale", icon: ReceiptText },
  inventory: { label: "View inventory", icon: Boxes },
};
type Action = keyof typeof actions;

export default function BusinessInsights() {
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <main id="insights-main" className={`${marketing.container} ${styles.workspace}`} tabIndex={-1}>
      <Toaster toastOptions={{ style: { background: "var(--surface)", color: "var(--ink)" } }} />
      {email ? <InsightsWorkspace key={email} email={email} /> : (
        <>
          <InsightsHeading />
          <InsightFeedback loading={!isLoaded}>
            {!isLoaded ? "Loading your business…" : "A signed-in account with an email address is required to view business insights."}
          </InsightFeedback>
        </>
      )}
    </main>
  );
}

function InsightsHeading({ children }: { children?: ReactNode }) {
  return (
    <header className={styles.heading}>
      <div>
        <Link className={styles.backLink} href="/features" prefetch={false}>
          <ArrowLeft size={16} aria-hidden="true" /> All tools
        </Link>
        <h1>Business insights</h1>
        <p>See which products need attention, review sales and purchases, and compare inventory value.</p>
      </div>
      {children}
    </header>
  );
}

function InsightsWorkspace({ email }: { email: string }) {
  const [action, setAction] = useState<Action | null>(null);
  const [product, setProduct] = useState<SelectedStockProduct>();
  const [revision, setRevision] = useState(0);
  const [alertRetry, setAlertRetry] = useState(0);
  const [cashRetry, setCashRetry] = useState(0);
  const [slowRetry, setSlowRetry] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const lowStock = useInsightQuery<StockAlertData>("/api/low-stock?view=alerts", email, revision + alertRetry);
  const cashFlow = useInsightQuery<CashFlowData>("/api/cash-flow", email, revision + cashRetry);
  const slowMoving = useInsightQuery<SlowMovingStockData>("/api/health/stock-movement?view=slow", email, revision + slowRetry);

  useLayoutEffect(() => {
    if (action) panel.current?.focus();
  }, [action]);

  function closeAction() {
    setAction(null);
    setProduct(undefined);
    trigger.current?.focus();
  }

  function refresh() {
    setRevision(value => value + 1);
  }

  return (
    <>
      <InsightsHeading>
        <div className={styles.actionBar} aria-label="Inventory actions" role="group">
          {(Object.keys(actions) as Action[]).map((key) => {
            const { label, icon: Icon } = actions[key];
            return (
              <button
                key={key}
                type="button"
                className={key === "purchase" ? marketing.primaryButton : marketing.secondaryButton}
                aria-expanded={action === key}
                aria-controls="insight-action-panel"
                onClick={(event) => {
                  if (action === key) {
                    closeAction();
                    return;
                  }
                  trigger.current = event.currentTarget;
                  setProduct(undefined);
                  setAction(key);
                }}
              >
                <Icon size={17} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>
      </InsightsHeading>

      <section
        id="insight-action-panel"
        className={`${styles.panel} ${styles.actionPanel}`}
        aria-labelledby={action ? "insight-action-title" : undefined}
        hidden={!action}
        tabIndex={-1}
        ref={panel}
      >
        {action && (
          <>
            <div className={styles.panelHeading}>
              <h2 id="insight-action-title">{actions[action].label}</h2>
              <button type="button" className={styles.closeButton} aria-label="Close action panel" onClick={closeAction}>
                <X size={21} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.actionContent}>
              {action === "purchase" && (
                <Purchase visible embedded preSelectedProduct={product} reload={revision} reloadSetter={refresh} />
              )}
              {action === "sale" && (
                <Sale visible embedded preSelectedProduct={product} reload={revision} reloadSetter={refresh} />
              )}
              {action === "inventory" && (
                <InventoryAction
                  email={email}
                  revision={revision}
                  onRefresh={refresh}
                  onSelect={setProduct}
                  onAction={setAction}
                />
              )}
            </div>
          </>
        )}
      </section>

      <div id="insights-overview" className={styles.insightsGrid}>
        <InsightPanel id="low-stock" title="Stock alerts" description="Products that may need reordering." icon={Package}>
          <InsightContent result={lowStock} label="stock alerts" retry={() => setAlertRetry(value => value + 1)}>
            {(data) => <LowStockDetails data={data} />}
          </InsightContent>
        </InsightPanel>

        <InsightPanel id="cash-flow" title="Cash flow watch" description="A comparison of recorded sales and purchases." icon={Wallet}>
          <InsightContent result={cashFlow} label="sales and purchase totals" retry={() => setCashRetry(value => value + 1)}>
            {(data) => <CashFlowDetails data={data} />}
          </InsightContent>
        </InsightPanel>

        <InsightPanel id="slow-moving-stock" title="Slow-moving stock" description="Products with longer gaps between sales." icon={TrendingDown} wide>
          <InsightContent result={slowMoving} label="slow-moving stock" retry={() => setSlowRetry(value => value + 1)}>
            {(data) => <InsightsSlowMoving {...data} />}
          </InsightContent>
        </InsightPanel>

        <InsightsValuation email={email} revision={revision} />
      </div>
    </>
  );
}

function InsightContent<T>({
  result, label, retry, children,
}: {
  result: InsightResult<T>;
  label: string;
  retry: () => void;
  children: (data: T) => ReactNode;
}) {
  if (result.status === "loading") return <InsightFeedback loading>Loading {label}…</InsightFeedback>;
  if (result.status === "error") return <InsightFeedback onRetry={retry}>Couldn’t load {label}.</InsightFeedback>;
  return children(result.data);
}

function InventoryAction({
  email, revision, onRefresh, onSelect, onAction,
}: {
  email: string;
  revision: number;
  onRefresh: () => void;
  onSelect: (product: SelectedStockProduct) => void;
  onAction: (action: Action) => void;
}) {
  const [retry, setRetry] = useState(0);
  const result = useInsightQuery<StockReportData>("/api/inventory", email, revision + retry);

  if (result.status === "error") {
    return <InsightFeedback onRetry={() => setRetry(value => value + 1)}>Couldn’t load the stock report.</InsightFeedback>;
  }

  return (
    <StockReport
      visible
      embedded
      data={result.status === "ready" ? result.data : undefined}
      productSetter={onSelect}
      purchaseSetter={(open) => { if (open) onAction("purchase"); }}
      saleSetter={(open) => { if (open) onAction("sale"); }}
      reloadKey={revision}
      reloadSetter={onRefresh}
    />
  );
}
