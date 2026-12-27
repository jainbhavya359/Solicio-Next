"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useUser } from "@clerk/nextjs";
import { useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Boxes, FileText, History, Package, ReceiptText, ShoppingCart } from "lucide-react";
import { Toaster } from "react-hot-toast";
import {
  InsightFeedback, InsightPanel, LowStockDetails, type StockAlertData,
} from "../features/Insights/BusinessInsightCards";
import { useInsightQuery } from "../features/Insights/useInsightQuery";
import InventoryHistory from "../features/stock/InventoryHistory";
import InventoryProfitLoss from "../features/stock/InventoryProfitLoss";
import type { InventoryHistoryRow } from "../lib/api/inventory";
import type { SelectedStockProduct, StockReportData } from "../features/stock/StockReport";
import marketing from "./home/Homepage.module.css";
import workspace from "../features/Insights/BusinessInsights.module.css";
import styles from "../features/stock/Inventory.module.css";

const openingPanel = () => <InsightFeedback loading>Opening workspace…</InsightFeedback>;
const Purchase = dynamic(() => import("../features/stock/Purchase"), { loading: openingPanel });
const Sale = dynamic(() => import("../features/stock/Sale"), { loading: openingPanel });
const StockReport = dynamic(() => import("../features/stock/StockReport"), { loading: openingPanel });
const FinancialReport = dynamic(() => import("../features/stock/FinancialReport"), {
  loading: () => <InsightFeedback loading>Opening financial statement…</InsightFeedback>,
});

const views = {
  report: { label: "Stock report", icon: Boxes },
  purchase: { label: "Add purchase", icon: ShoppingCart },
  sale: { label: "Record sale", icon: ReceiptText },
};
type View = keyof typeof views;

export function InventoryLoading({ accountLoaded = false }: { accountLoaded?: boolean }) {
  return (
    <main id="inventory-main" className={`${marketing.container} ${workspace.workspace}`} tabIndex={-1}>
      <InventoryHeading />
      <div id="inventory-workspace">
        <InsightFeedback loading={!accountLoaded}>
          {accountLoaded ? "A signed-in account with an email address is required to view inventory." : "Loading inventory…"}
        </InsightFeedback>
      </div>
    </main>
  );
}

export default function Inventory() {
  const { user, isLoaded } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  const params = useSearchParams();
  const action = params.get("action");
  const initialView = action === "sale" || action === "purchase" ? action : "report";
  const initialProduct = params.get("product") || undefined;

  if (!email) return <InventoryLoading accountLoaded={isLoaded} />;
  return (
    <InventoryWorkspace
      key={JSON.stringify([email, initialView, initialProduct])}
      email={email}
      initialView={initialView}
      initialProduct={initialProduct}
    />
  );
}

function InventoryHeading() {
  return (
    <header className={`${workspace.heading} ${styles.heading}`}>
      <div>
        <Link href="/features" className={workspace.backLink} prefetch={false}>
          <ArrowLeft size={16} aria-hidden="true" /> All tools
        </Link>
        <h1>Inventory &amp; sales</h1>
        <p>Check what’s in stock, record purchases and sales, and review your inventory and financial activity.</p>
      </div>
    </header>
  );
}

function InventoryWorkspace({ email, initialView, initialProduct }: {
  email: string;
  initialView: View;
  initialProduct?: string;
}) {
  const [view, setView] = useState<View>(initialView);
  const [openedReport, setOpenedReport] = useState(initialView === "report");
  const [product, setProduct] = useState<string | SelectedStockProduct | undefined>(initialProduct);
  const [revision, setRevision] = useState(0);
  const [showStatement, setShowStatement] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const focusOnChange = useRef(false);

  useLayoutEffect(() => {
    if (focusOnChange.current) {
      panel.current?.focus();
      focusOnChange.current = false;
    }
  }, [view]);

  function changeView(next: View) {
    if (next === view) return;
    focusOnChange.current = true;
    if (next === "report") setOpenedReport(true);
    setView(next);
  }

  function refresh() {
    setRevision(value => value + 1);
  }

  return (
    <main id="inventory-main" className={`${marketing.container} ${workspace.workspace}`} tabIndex={-1}>
      <Toaster toastOptions={{ style: { background: "var(--surface)", color: "var(--ink)" } }} />
      <InventoryHeading />

      <div className={styles.toolbar}>
        <div className={workspace.actionBar} role="group" aria-label="Inventory views">
          {(Object.keys(views) as View[]).map(key => {
            const { label, icon: Icon } = views[key];
            return (
              <button
                key={key}
                type="button"
                className={view === key ? marketing.primaryButton : marketing.secondaryButton}
                aria-pressed={view === key}
                aria-controls="inventory-workspace"
                onClick={() => {
                  if (view !== key) setProduct(initialProduct);
                  changeView(key);
                }}
              >
                <Icon size={17} aria-hidden="true" /> {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          className={marketing.secondaryButton}
          aria-haspopup="dialog"
          onClick={() => setShowStatement(true)}
        >
          <FileText size={17} aria-hidden="true" /> Financial statement
        </button>
      </div>

      <section
        id="inventory-workspace"
        className={styles.content}
        ref={panel}
        tabIndex={-1}
        aria-label={views[view].label}
      >
        {openedReport && (
          <div hidden={view !== "report"}>
            <InventoryOverview
              email={email}
              revision={revision}
              visible={view === "report"}
              onRefresh={refresh}
              onSelect={setProduct}
              onAction={changeView}
            />
          </div>
        )}
        {view === "purchase" && (
          <InsightPanel id="inventory-purchase" title="Add purchase" description="Record stock received from a supplier." icon={ShoppingCart}>
            <div className={styles.embeddedPanel}>
              <Purchase visible embedded preSelectedProduct={product} reload={revision} reloadSetter={refresh} />
            </div>
          </InsightPanel>
        )}
        {view === "sale" && (
          <InsightPanel id="inventory-sale" title="Record sale" description="Record stock sold to a customer." icon={ReceiptText}>
            <div className={styles.embeddedPanel}>
              <Sale visible embedded preSelectedProduct={product} reload={revision} reloadSetter={refresh} />
            </div>
          </InsightPanel>
        )}
      </section>

      {showStatement && <FinancialReport email={email} revision={revision} onClose={() => setShowStatement(false)} />}
    </main>
  );
}

function InventoryOverview({ email, revision, visible, onRefresh, onSelect, onAction }: {
  email: string;
  revision: number;
  visible: boolean;
  onRefresh: () => void;
  onSelect: (product: SelectedStockProduct) => void;
  onAction: (view: View) => void;
}) {
  const [stockRetry, setStockRetry] = useState(0);
  const [alertRetry, setAlertRetry] = useState(0);
  const [historyRetry, setHistoryRetry] = useState(0);
  const stock = useInsightQuery<StockReportData>("/api/inventory", email, revision + stockRetry);
  const alerts = useInsightQuery<StockAlertData>("/api/low-stock?view=alerts", email, revision + alertRetry);
  const history = useInsightQuery<InventoryHistoryRow[]>("/api/stock", email, revision + historyRetry);

  return (
    <div className={styles.stack}>
      <InsightPanel id="inventory-stock" title="Stock on hand" description="Review stock levels and manage products." icon={Boxes}>
        {stock.status === "error" ? (
          <InsightFeedback onRetry={() => setStockRetry(value => value + 1)}>Couldn’t load the stock report.</InsightFeedback>
        ) : (
          <div className={styles.embeddedPanel}>
            <StockReport
              visible={visible}
              embedded
              data={stock.status === "ready" ? stock.data : undefined}
              productSetter={onSelect}
              purchaseSetter={(open) => { if (open) onAction("purchase"); }}
              saleSetter={(open) => { if (open) onAction("sale"); }}
              reloadKey={revision}
              reloadSetter={onRefresh}
            />
          </div>
        )}
      </InsightPanel>

      <InsightPanel id="inventory-alerts" title="Stock alerts" description="Products that may need reordering." icon={Package}>
        {alerts.status === "loading" && <InsightFeedback loading>Loading stock alerts…</InsightFeedback>}
        {alerts.status === "error" && <InsightFeedback onRetry={() => setAlertRetry(value => value + 1)}>Couldn’t load stock alerts.</InsightFeedback>}
        {alerts.status === "ready" && <LowStockDetails data={alerts.data} showInventoryLink={false} />}
      </InsightPanel>

      <InsightPanel id="inventory-history" title="Stock history" description="Review recorded purchases and sales by product." icon={History}>
        {history.status === "loading" && <InsightFeedback loading>Loading stock history…</InsightFeedback>}
        {history.status === "error" && <InsightFeedback onRetry={() => setHistoryRetry(value => value + 1)}>Couldn’t load stock history.</InsightFeedback>}
        {history.status === "ready" && <InventoryHistory rows={history.data} />}
      </InsightPanel>

      <InventoryProfitLoss email={email} revision={revision} />
    </div>
  );
}
