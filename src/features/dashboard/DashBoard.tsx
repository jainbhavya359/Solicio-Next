"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import axios from "axios";
import { motion, AnimatePresence } from "framer-motion";
import { useUser, SignOutButton, UserProfile } from "@clerk/nextjs";
import { toast, ToastBar, Toaster } from "react-hot-toast";
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  ChevronRight,
  CreditCard,
  Home,
  Keyboard,
  Landmark,
  LayoutGrid,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  Settings,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from "lucide-react";

import { CreditGauge } from "../../components/Loan";
import { ThemeToggle } from "../../components/home/HomeControls";
import { useCreditStore } from "../../store/useCreditStore";
import LedgerSearchBox from "../ledger/LedgerSearchBox";
import StockAlertSmart from "../Insights/StockAlert";
import CashFlowWatch from "../Insights/CashFlow";
import BusinessHealthCard from "../health/BusinessHealthCard";
import {
  ActionSuggestionCard,
  ForecastSummaryCard,
  MarginTrendGraph,
  SalesTrendGraphCard,
  TopProductDonut,
} from "../Insights/SalesTrendInsightsCard";
import KPICards from "./KPICards";
import {
  fetchHealthSummaryData,
  fetchInventoryTabData,
  fetchLedgerTabData,
  fetchLoansTabData,
  fetchOverviewCriticalData,
  InventorySummaryPayload,
  LowStockDataPayload,
} from "@/src/lib/api/dashboard";
import type { OverviewCriticalPayload } from "@/src/lib/services/overview";
import type { BusinessHealthData } from "../health/BusinessHealthCard";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { Loan } from "../loan_licenses/ActiveLoans";
import type { SelectedStockProduct } from "../stock/StockReport";
import OnboardingModal, { type CompanyProfileData } from "./OnboardingModal";
import PrintSettingsPanel from "../documents/PrintSettingsPanel";
import { DEFAULT_PRINT_SETTINGS, normalizePrintSettings, type PrintSettings } from "@/src/utils/printSettings";
import marketing from "@/src/components/home/Homepage.module.css";
import styles from "./Dashboard.module.css";
import { useDashboardShortcuts } from "./KeyboardShortcuts";
import type { Command } from "./shortcuts";

const StockReport = dynamic(() => import("../stock/StockReport"));
const LedgerEntries = dynamic(() => import("../ledger/LedgerEntries"));
const ProfitLossReport = dynamic(() => import("../stock/ProfitLossReport"));
const StockValuation = dynamic(() => import("../stock/StockValuation"));
const AlertsFeed = dynamic(() => import("../alerts/AlertsFeed"));
const License_Report = dynamic(() => import("../loan_licenses/License_Report"));
const TopProductsCard = dynamic(() => import("../Insights/TopProductCard"));
const Purchase = dynamic(() => import("../stock/Purchase"));
const Sale = dynamic(() => import("../stock/Sale"));
const PartiesDirectory = dynamic(() => import("../parties/PartiesDirectory"));
const CompanyProfileForm = dynamic(() => import("./CompanyProfileForm"));
const StockHistory = dynamic(() => import("../stock/StockHistory"));
const SalesReport = dynamic(() => import("../stock/SalesReport"));
const ActiveLoans = dynamic(() => import("../loan_licenses/ActiveLoans"));
const BooksWorkspace = dynamic(() => import("../books/BooksWorkspace"));

// Apply saved theme before paint so direct visits match (root), features, inventory, loan, and businessInsights.
const restoreTheme = `
  try {
    const theme = localStorage.getItem("solicio-home-theme");
    if (theme === "light" || theme === "dark") {
      document.currentScript.parentElement.dataset.theme = theme;
    }
  } catch {}
`;

const navItems = [
  { id: "overview", label: "Overview", icon: LayoutGrid },
  { id: "inventory", label: "Inventory", icon: Package },
  { id: "finance", label: "Finance", icon: TrendingUp },
  { id: "books", label: "Books", icon: Landmark },
  { id: "ledger", label: "Ledger", icon: BookOpen },
  { id: "loans", label: "Loans & licenses", icon: CreditCard },
  { id: "parties", label: "Parties", icon: Users },
  { id: "alerts", label: "Alerts", icon: Bell },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

const sectionInfo: Record<string, { title: string; subtitle: string }> = {
  overview: {
    title: "Business overview",
    subtitle: "Revenue, profit, stock health, cash flow, and sales momentum for your selected period.",
  },
  inventory: {
    title: "Inventory",
    subtitle: "Review stock levels, record purchases or sales, and monitor valuation alerts.",
  },
  finance: {
    title: "Finance",
    subtitle: "Profitability statements and net cash movement.",
  },
  books: {
    title: "Books of accounts",
    subtitle: "Purchase register (GSTR-2B ready), sales register, cash & bank book, day book, and GST summary.",
  },
  ledger: {
    title: "Ledger",
    subtitle: "Searchable purchase, sales, and adjustment history.",
  },
  loans: {
    title: "Loans & licenses",
    subtitle: "Active loan balances, schedules, and business licenses.",
  },
  parties: {
    title: "Parties directory",
    subtitle: "Manage customers, suppliers, and outstanding balances.",
  },
  alerts: {
    title: "Alerts & insights",
    subtitle: "Find sales opportunities, protect margins and follow up on payments.",
  },
  settings: {
    title: "Settings",
    subtitle: "Update your business profile and account preferences.",
  },
};

const PanelMotion = ({ children }: { children: React.ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, y: 14 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: 8 }}
    transition={{ duration: 0.22, ease: "easeOut" }}
  >
    {children}
  </motion.div>
);

function OverviewSkeleton() {
  return (
    <div className={styles.sectionStack} aria-busy="true" aria-label="Loading dashboard overview">
      <div className={styles.skeleton} style={{ height: 68 }} />
      <div className={styles.kpiGrid}>
        <div className={styles.skeleton} style={{ height: 128 }} />
        <div className={styles.skeleton} style={{ height: 128 }} />
        <div className={styles.skeleton} style={{ height: 128 }} />
        <div className={styles.skeleton} style={{ height: 128 }} />
      </div>
      <div className={styles.skeleton} style={{ height: 220 }} />
      <div className={styles.twoCol}>
        <div className={styles.skeleton} style={{ height: 280 }} />
        <div className={styles.skeleton} style={{ height: 280 }} />
      </div>
      <div className={styles.skeleton} style={{ height: 340 }} />
    </div>
  );
}

function InventorySkeleton() {
  return (
    <div className={styles.sectionStack} aria-busy="true" aria-label="Loading inventory">
      <div className={styles.skeleton} style={{ height: 260 }} />
      <div className={styles.twoCol}>
        <div className={styles.skeleton} style={{ height: 180 }} />
        <div className={styles.skeleton} style={{ height: 180 }} />
      </div>
      <div className={styles.skeleton} style={{ height: 220 }} />
    </div>
  );
}

export interface DashboardProps {
  initialFromDate?: string;
  initialToDate?: string;
  initialOverview?: OverviewCriticalPayload | null;
  initialHealth?: BusinessHealthData | null;
}

export default function Dashboard({
  initialFromDate,
  initialToDate,
  initialOverview = null,
  initialHealth = null,
}: DashboardProps = {}) {
  const { user } = useUser();
  const email = user?.primaryEmailAddress?.emailAddress;
  const { score } = useCreditStore();

  const [loans, setLoans] = useState<Loan[]>([]);
  const [loadingLoans, setLoadingLoans] = useState(false);
  const [activeSection, setActiveSection] = useState("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [newPurchase, setNewPurchase] = useState(false);
  const [newSale, setNewSale] = useState(false);
  const [reload, setReload] = useState(false);
  const [product, setProduct] = useState<string | SelectedStockProduct>("");

  // Business date range initialized from SSR IST defaults when available
  const [fromDate, setFromDate] = useState(() => {
    if (initialFromDate) return initialFromDate;
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatLocalDateYMD(d);
  });
  const [toDate, setToDate] = useState(
    () => initialToDate || formatLocalDateYMD(new Date())
  );

  const [overviewData, setOverviewData] = useState<OverviewCriticalPayload | null>(
    initialOverview
  );
  const [loadingOverview, setLoadingOverview] = useState(!initialOverview);
  const [refreshingOverview, setRefreshingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [healthSummary, setHealthSummary] = useState<BusinessHealthData | null>(
    initialHealth
  );
  const [loadingHealth, setLoadingHealth] = useState(!initialHealth);
  const [healthError, setHealthError] = useState<string | null>(null);

  // Track SSR-hydrated snapshot so we skip redundant mount fetches
  const skippedInitialOverviewRef = useRef(Boolean(initialOverview));
  const skippedInitialHealthRef = useRef(Boolean(initialHealth));
  const overviewCacheRef = useRef<Map<string, OverviewCriticalPayload>>(
    new Map(
      initialOverview && initialFromDate && initialToDate
        ? [[`${initialFromDate}|${initialToDate}`, initialOverview]]
        : []
    )
  );
  const prevReloadRef = useRef(reload);

  const [lowStockData, setLowStockData] = useState<LowStockDataPayload | null>(null);
  const [inventoryData, setInventoryData] = useState<InventorySummaryPayload | null>(
    initialOverview?.inventory ?? null
  );
  const [stockHistoryData, setStockHistoryData] = useState<Record<string, unknown>[] | null>(null);
  const [alertTarget, setAlertTarget] = useState<{ name: string; unit?: string }>();
  const [companyProfile, setCompanyProfile] = useState<CompanyProfileData | null>(null);
  const [printSettings, setPrintSettings] = useState<PrintSettings>(DEFAULT_PRINT_SETTINGS);
  const [showOnboarding, setShowOnboarding] = useState(false);

  // Check first-time onboarding status once per session
  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();
    axios
      .get("/api/company-profile", { params: { email }, signal: controller.signal })
      .then((res) => {
        const profile = (res.data || null) as (CompanyProfileData & { printSettings?: Partial<PrintSettings> }) | null;
        setCompanyProfile(profile);
        if (profile?.printSettings) {
          setPrintSettings(normalizePrintSettings(profile.printSettings));
        }
        if (!profile || !profile.onboardingCompleted) {
          setShowOnboarding(true);
        }
      })
      .catch((err) => {
        if (axios.isCancel(err)) return;
        console.error("Failed checking company onboarding status:", err);
      });
    return () => controller.abort();
  }, [email]);

  const loadOverview = useCallback(
    async (options?: { signal?: AbortSignal; force?: boolean }) => {
      if (!email) return;
      const signal = options?.signal;
      const force = options?.force ?? false;
      const rangeKey = `${fromDate}|${toDate}`;

      const cached = !force ? overviewCacheRef.current.get(rangeKey) : undefined;
      if (cached) {
        setOverviewData(cached);
        if (cached.inventory) setInventoryData(cached.inventory);
        setLoadingOverview(false);
        setOverviewError(null);
      }

      const hasVisibleData = Boolean(cached || overviewData);
      if (hasVisibleData) {
        setRefreshingOverview(true);
      } else {
        setLoadingOverview(true);
      }
      setOverviewError(null);

      try {
        const res = await fetchOverviewCriticalData(email, fromDate, toDate, signal);
        if (signal?.aborted) return;
        overviewCacheRef.current.set(rangeKey, res);
        setOverviewData(res);
        if (res.inventory) setInventoryData(res.inventory);
      } catch (err) {
        if (axios.isCancel(err) || (err as Error)?.name === "AbortError") return;
        console.error("Overview load error:", err);
        setOverviewError("Unable to load dashboard data. Please try again.");
      } finally {
        if (!signal?.aborted) {
          setLoadingOverview(false);
          setRefreshingOverview(false);
        }
      }
    },
    [email, fromDate, toDate, overviewData]
  );

  const loadHealth = useCallback(
    async (signal?: AbortSignal) => {
      if (!email) return;
      setLoadingHealth((prev) => (healthSummary ? prev : true));
      setHealthError(null);
      try {
        const res = await fetchHealthSummaryData(email, signal);
        if (signal?.aborted) return;
        setHealthSummary(res);
      } catch (err) {
        if (axios.isCancel(err) || (err as Error)?.name === "AbortError") return;
        console.error("Health summary load error:", err);
        setHealthError("Business health score is temporarily unavailable.");
      } finally {
        if (!signal?.aborted) {
          setLoadingHealth(false);
        }
      }
    },
    [email, healthSummary]
  );

  useEffect(() => {
    if (!email) return;
    const isReload = prevReloadRef.current !== reload;
    if (isReload) {
      prevReloadRef.current = reload;
      overviewCacheRef.current.clear();
    }

    if (skippedInitialOverviewRef.current && !isReload) {
      skippedInitialOverviewRef.current = false;
      return;
    }

    const controller = new AbortController();
    loadOverview({ signal: controller.signal, force: isReload });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, reload, fromDate, toDate]);

  useEffect(() => {
    if (!email) return;
    if (skippedInitialHealthRef.current) {
      skippedInitialHealthRef.current = false;
      return;
    }
    const controller = new AbortController();
    loadHealth(controller.signal);
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, reload]);

  // Lazy-load secondary tab data only when the tab is active
  useEffect(() => {
    if (!email) return;
    const controller = new AbortController();

    const loadTab = async () => {
      try {
        if (activeSection === "inventory") {
          const res = await fetchInventoryTabData(email, controller.signal);
          if (res.inventory.data) setInventoryData(res.inventory.data);
          if (res.lowStock.data) setLowStockData(res.lowStock.data);
        } else if (activeSection === "loans") {
          setLoadingLoans(true);
          const data = await fetchLoansTabData(email, controller.signal);
          setLoans(data);
        } else if (activeSection === "ledger") {
          const data = await fetchLedgerTabData(email, controller.signal);
          setStockHistoryData(data);
        }
      } catch (err) {
        if (axios.isCancel(err)) return;
        console.error(`Failed loading ${activeSection} tab data:`, err);
      } finally {
        if (activeSection === "loans" && !controller.signal.aborted) {
          setLoadingLoans(false);
        }
      }
    };

    if (activeSection !== "overview") {
      loadTab();
    }

    return () => controller.abort();
  }, [email, activeSection, reload]);

  const data = overviewData?.salesTrend7 ?? null;
  const previousData = overviewData?.salesTrend14 ?? null;

  const [settlement, setSettlement] = useState<"PAY" | "RECEIVE">();
  const [target, setTarget] = useState<{ id: Command }>();
  const navigateToSection = (id: string) => {
    setTarget(undefined);
    setSettlement(undefined);
    setAlertTarget(undefined);
    setActiveSection(id);
    setSidebarOpen(false);
  };

  const keyboard = useDashboardShortcuts(user?.id, command => {
    // Immediate UI toggles don't navigate or discard form drafts.
    if (command === "toggleSidebar") {
      setSidebarOpen(prev => !prev);
      return;
    }
    if (command === "toggleTheme") {
      document.querySelector<HTMLButtonElement>('#solicio-dashboard [data-theme-toggle]')?.click();
      return;
    }

    const inVoucher = activeSection === "inventory" && (newPurchase || newSale);

    // Stay inside the open voucher for Tally Accept / Add item commands.
    if (command === "addItem" || command === "saveVoucher") {
      if (!inVoucher) {
        toast("Open a sales invoice (F8) or purchase bill (F9) first.");
        return;
      }
      const el = document.querySelector<HTMLButtonElement>(`#dashboard-main [data-shortcut="${command}"]`);
      if (el && !el.disabled) el.click();
      else if (el?.disabled) toast("Add at least one valid line item before saving.");
      return;
    }

    if (command === "closeVoucher") {
      if (!inVoucher) return;
      if (document.querySelector('#dashboard-main form[aria-busy="true"]')) {
        toast("Wait for the current submission to finish.");
        return;
      }
      if (document.querySelector("#dashboard-main form[data-edited], #dashboard-main [data-has-draft='true']") &&
          !window.confirm("Close this voucher? Unsaved changes may be lost.")) return;
      setNewSale(false);
      setNewPurchase(false);
      setProduct("");
      return;
    }

    if (command === "refresh") {
      const btn = document.querySelector<HTMLButtonElement>('#dashboard-main [data-shortcut="refresh"]');
      if (btn && !btn.disabled) btn.click();
      else if (activeSection === "overview") {
        overviewCacheRef.current.clear();
        loadOverview({ force: true });
        loadHealth();
      } else {
        setReload(prev => !prev);
      }
      return;
    }

    const action = command === "date" && inVoucher ? (newSale ? "sale" : "purchase") : command;
    const voucher = action === "sale" || action === "purchase";
    const book = [
      "purchases", "sales", "daybook", "cash", "gst", "gstr2b",
      "presetMonth", "presetLastMonth", "presetQuarter", "presetFy",
      "exportCsv", "exportGstr1",
    ].includes(action);
    const periodTarget = action === "period" ? (activeSection === "overview" ? "overview" : "books") : null;
    const section =
      periodTarget ? periodTarget :
      book ? "books" :
      voucher || ["product", "stockValuation", "lowStock"].includes(action) ? "inventory" :
      ["profitLoss", "cashFlow"].includes(action) ? "finance" :
      action === "stockHistory" ? "ledger" :
      ["activeLoans", "licensesReport"].includes(action) ? "loans" :
      ["companyProfile", "printSettings"].includes(action) ? "settings" :
      ["payment", "receipt", "contact"].includes(action) ? "parties" :
      action === "search" || action === "date" ? "overview" : action;

    const sameVoucher = inVoucher && (action === "sale" ? newSale : action === "purchase" && newPurchase);
    const leaving = section !== activeSection || (voucher && !sameVoucher) || (book && activeSection === "books" && !["exportCsv", "exportGstr1", "presetMonth", "presetLastMonth", "presetQuarter", "presetFy"].includes(action));
    if (leaving && document.querySelector('#dashboard-main form[aria-busy="true"]')) {
      toast("Wait for the current submission to finish.");
      return;
    }
    if (leaving && document.querySelector("#dashboard-main form[data-edited], #dashboard-main [data-has-draft='true']") &&
        !window.confirm("Leave this form? Unsaved changes may be lost.")) return;
    navigateToSection(section);
    if (voucher && !sameVoucher) {
      setProduct("");
      setNewSale(action === "sale");
      setNewPurchase(action === "purchase");
    }
    if (action === "payment" || action === "receipt") {
      setSettlement(action === "payment" ? "PAY" : "RECEIVE");
    }
    setTarget({ id: action });
  });

  // Dynamically imported forms may mount after navigation. Stop observing as soon as the
  // requested control is ready, or when the user starts another action.
  useEffect(() => {
    if (!target) return;
    const main = document.getElementById("dashboard-main");
    if (!main) return;
    const section = navItems.some(item => item.id === target.id);
    const activate = () => {
      if (target.id === "exportGstr1") {
        const salesTab = main.querySelector<HTMLButtonElement>('[data-shortcut="sales"]');
        if (salesTab && salesTab.getAttribute("aria-selected") !== "true") {
          salesTab.click();
          return false;
        }
      }
      const selector = target.id === "period"
        ? '[data-shortcut="period"], [data-shortcut="date"]'
        : '[data-shortcut="' + target.id + '"]';
      const el = section ? main : main.querySelector<HTMLElement>(selector);
      if (!el) return false;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: section ? "start" : "center" });
      if (el instanceof HTMLButtonElement) el.click();
      return true;
    };
    if (activate()) return;
    const observer = new MutationObserver(() => { if (activate()) stop(); });
    const timer = window.setTimeout(stop, 8000);
    function stop() {
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    }
    observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-shortcut"] });
    window.addEventListener("pointerdown", stop);
    window.addEventListener("keydown", stop);
    return stop;
  }, [target]);

  return (
    <div
      id="solicio-dashboard"
      className={marketing.home}
      data-solicio-theme-root
      suppressHydrationWarning
    >
      <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
      <a className={marketing.skipLink} href="#dashboard-main">
        Skip to content
      </a>
      <Toaster
        toastOptions={{
          style: {
            background: "var(--surface)",
            color: "var(--ink)",
            border: "1px solid var(--line)",
          },
          error: {
            // Keep error toasts visible until the user explicitly dismisses them.
            duration: Infinity,
          },
        }}
      >
        {(t) => (
          <ToastBar toast={t}>
            {({ icon, message }) => (
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {icon}
                <span>{message}</span>
                {t.type === "error" && (
                  <button
                    type="button"
                    onClick={() => toast.dismiss(t.id)}
                    aria-label="Dismiss error"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: 0,
                      background: "transparent",
                      color: "var(--muted)",
                      cursor: "pointer",
                      padding: 2,
                      marginLeft: 4,
                    }}
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </ToastBar>
        )}
      </Toaster>

      {email && showOnboarding && (
        <OnboardingModal
          open={showOnboarding}
          email={email}
          initialProfile={companyProfile}
          onSkip={() => setShowOnboarding(false)}
          onComplete={(profile) => {
            setCompanyProfile(profile);
            setShowOnboarding(false);
          }}
        />
      )}

      <div className={styles.shell}>
        {keyboard.dialog}
        {/* Mobile Header */}
        <header className={styles.mobileHeader}>
          <Link href="/" prefetch={false} className={styles.mobileBrand}>
            <span className={marketing.brandMark}>
              <TrendingUp size={18} aria-hidden="true" />
            </span>
            Solicio
          </Link>
          <div className={styles.mobileActions}>
            {user && keyboard.trigger}
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setSidebarOpen((open) => !open)}
              className={marketing.iconButton}
              aria-label={sidebarOpen ? "Close sidebar" : "Open sidebar"}
              aria-expanded={sidebarOpen}
            >
              {sidebarOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>
          </div>
        </header>

        {/* Mobile Overlay */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
              className={styles.overlay}
              aria-hidden="true"
            />
          )}
        </AnimatePresence>

        {/* Sidebar */}
        <aside className={styles.sidebar} data-open={sidebarOpen}>
          <div className={styles.sidebarHeader}>
            <Link href="/" prefetch={false} className={styles.sidebarBrand} aria-label="Solicio home">
              <span className={marketing.brandMark}>
                <TrendingUp size={20} aria-hidden="true" />
              </span>
              <span className={styles.sidebarBrandText}>
                <span className={styles.sidebarBrandName}>Solicio</span>
                <span className={styles.sidebarBrandSub}>Business workspace</span>
              </span>
            </Link>
          </div>

          <nav className={styles.sidebarNav} aria-label="Dashboard navigation">
            <span className={styles.navGroupLabel}>Explore</span>
            <Link href="/" prefetch={false} className={styles.navLink}>
              <span className={styles.navItemContent}>
                <Home size={18} aria-hidden="true" />
                <span>Home</span>
              </span>
            </Link>
            <Link href="/features" prefetch={false} className={styles.navLink}>
              <span className={styles.navItemContent}>
                <Sparkles size={18} aria-hidden="true" />
                <span>All tools</span>
              </span>
            </Link>

            <span className={styles.navGroupLabel}>Workspace</span>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToSection(item.id)}
                  title={keyboard.bindings[item.id] || undefined}
                  aria-keyshortcuts={keyboard.bindings[item.id].replace("Ctrl", "Control") || undefined}
                  className={styles.navButton}
                  data-active={isActive}
                  aria-current={isActive ? "page" : undefined}
                >
                  <span className={styles.navItemContent}>
                    <Icon size={18} aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {isActive && <ChevronRight size={15} aria-hidden="true" />}
                </button>
              );
            })}
          </nav>

          <div className={styles.sidebarFooter}>
            <div className={styles.userCard}>
              <div className={styles.userAvatar}>
                {user?.firstName?.charAt(0) || "U"}
              </div>
              <div className={styles.userMeta}>
                <p className={styles.userName}>{user?.fullName || "Account"}</p>
                <p className={styles.userEmail}>{email || "Loading…"}</p>
              </div>
            </div>
            <SignOutButton>
              <button type="button" className={styles.signOutButton}>
                <LogOut size={15} aria-hidden="true" />
                Sign out
              </button>
            </SignOutButton>
          </div>
        </aside>

        {/* Main Content */}
        <main id="dashboard-main" className={styles.main} tabIndex={-1}
          onChangeCapture={e => {
            const form = (e.target as HTMLElement).closest("form");
            if (form) form.dataset.edited = "true";
          }}>
          {/* Top Bar */}
          <div className={styles.topBar}>
            <div className={styles.topBarInner}>
              <div className={styles.topBarSearch}>
                {email && activeSection === "overview" && (
                  <LedgerSearchBox key={activeSection} email={email} />
                )}
              </div>
              <div className={styles.topBarActions}>
                {user && keyboard.trigger}
                <ThemeToggle />
              </div>
            </div>
          </div>

          <div className={styles.content}>
            <header className={styles.pageHeading}>
              <div>
                <h1>{sectionInfo[activeSection]?.title || "Dashboard"}</h1>
                <p>{sectionInfo[activeSection]?.subtitle || "Manage your business"}</p>
              </div>

              {activeSection === "overview" && (
                <button
                  type="button"
                  data-shortcut="refresh"
                  onClick={() => {
                    overviewCacheRef.current.clear();
                    loadOverview({ force: true });
                    loadHealth();
                  }}
                  disabled={loadingOverview || refreshingOverview}
                  className={marketing.secondaryButton}
                >
                  <RefreshCw
                    size={16}
                    aria-hidden="true"
                    className={refreshingOverview ? "animate-spin" : undefined}
                  />
                  {refreshingOverview ? "Updating…" : "Refresh"}
                </button>
              )}
            </header>

            {/* OVERVIEW SECTION */}
            {activeSection === "overview" && (
              <section id="overview" className={styles.sectionStack}>
                {/* Date Filter Bar stays immediately interactive even while data refreshes */}
                <div className={styles.filterBar}>
                  <div className={styles.filterTitle}>
                    <span className={styles.iconTileSmall}>
                      <Calendar size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <p className={styles.filterTitleText}>Date range</p>
                      <p className={styles.filterSubtext}>Filters revenue, profit, and trend insights</p>
                    </div>
                  </div>

                  <div className={styles.filterFields}>
                    <label className={styles.filterLabel}>
                      <span>From</span>
                      <input
                        type="date"
                        data-shortcut="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className={styles.filterInput}
                      />
                    </label>
                    <label className={styles.filterLabel}>
                      <span>To</span>
                      <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className={styles.filterInput}
                      />
                    </label>
                  </div>
                </div>

                {overviewError && (
                  <div className={styles.errorBanner} role="alert">
                    <span>{overviewError}</span>
                    <button
                      type="button"
                      onClick={() => loadOverview({ force: true })}
                      className={styles.quietButton}
                    >
                      Retry
                    </button>
                  </div>
                )}

                {loadingOverview && !overviewData ? (
                  <OverviewSkeleton />
                ) : (
                  <div
                    className={styles.sectionStack}
                    style={{
                      opacity: refreshingOverview ? 0.72 : 1,
                      transition: "opacity 160ms ease",
                    }}
                    aria-busy={refreshingOverview}
                  >
                    {/* KPI Row */}
                    <KPICards data={overviewData?.kpis} />

                    {/* Business Health loads independently so it never blocks KPIs or charts */}
                    {email && (
                      healthError ? (
                        <div className={styles.degradedBanner} role="status">
                          <AlertTriangle size={17} aria-hidden="true" />
                          Business health score is temporarily unavailable. Other dashboard figures are still current.
                        </div>
                      ) : loadingHealth && !healthSummary ? (
                        <div
                          className={styles.skeleton}
                          style={{ height: 220 }}
                          aria-busy="true"
                          aria-label="Loading business health score"
                        />
                      ) : (
                        <BusinessHealthCard data={healthSummary} />
                      )
                    )}

                    {/* Credit & Cash Flow */}
                    <div className={styles.twoCol}>
                      <div className={styles.gaugeWrap}>
                        <CreditGauge score={score} />
                      </div>

                      <CashFlowWatch data={overviewData?.cashFlow} />
                    </div>

                    {/* Sales Trend & Forecast Insights */}
                    {!data ? (
                      <div className={styles.emptyCard}>
                        <p>No sales insights available for this date range.</p>
                        <button
                          type="button"
                          onClick={() => loadOverview({ force: true })}
                          className={styles.quietButton}
                        >
                          Reload insights
                        </button>
                      </div>
                    ) : (
                      <div className={styles.sectionStack}>
                        <SalesTrendGraphCard data={data} previousData={previousData} />

                        <div className={styles.twoCol}>
                          <ForecastSummaryCard data={data} />
                          <ActionSuggestionCard data={data} />
                        </div>

                        <div className={styles.twoCol}>
                          <TopProductDonut
                            data={data}
                            onViewInventory={() => navigateToSection("inventory")}
                          />
                          <MarginTrendGraph data={data} previousData={previousData} />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* INVENTORY SECTION */}
            {activeSection === "inventory" && (
              <section id="inventory" className={styles.sectionStack}>
                {!inventoryData && loadingOverview ? (
                  <InventorySkeleton />
                ) : (
                  <>
                    <StockReport
                      focusProduct={alertTarget}
                      visible={true}
                      data={inventoryData ?? {}}
                      productSetter={setProduct}
                      saleSetter={setNewSale}
                      purchaseSetter={setNewPurchase}
                      reloadKey={reload ? 1 : 0}
                      reloadSetter={() => setReload((prev) => !prev)}
                    />
                    <AnimatePresence mode="wait">
                      {newPurchase && (
                        <PanelMotion key="purchase">
                          <Purchase
                            visible={true}
                            preSelectedProduct={product}
                            reloadSetter={setReload}
                            reload={reload}
                          />
                        </PanelMotion>
                      )}
                      {newSale && (
                        <PanelMotion key="sale">
                          <Sale
                            visible={true}
                            preSelectedProduct={product}
                            reloadSetter={setReload}
                            reload={reload}
                          />
                        </PanelMotion>
                      )}
                    </AnimatePresence>
                    <TopProductsCard />
                    <div tabIndex={-1} data-shortcut="lowStock">
                      <StockAlertSmart data={lowStockData} />
                    </div>
                    <div tabIndex={-1} data-shortcut="stockValuation">
                      <StockValuation />
                    </div>
                  </>
                )}
              </section>
            )}

            {/* FINANCE SECTION */}
            {activeSection === "finance" && (
              <section id="finance" className={styles.sectionStack}>
                <div tabIndex={-1} data-shortcut="profitLoss">
                  <ProfitLossReport />
                </div>
                <div tabIndex={-1} data-shortcut="cashFlow">
                  <CashFlowWatch data={overviewData?.cashFlow} />
                </div>
              </section>
            )}

            {/* BOOKS SECTION */}
            {activeSection === "books" && (
              <section id="books" className={styles.sectionStack}>
                {email && <BooksWorkspace email={email} />}
              </section>
            )}

            {/* LEDGER SECTION */}
            {activeSection === "ledger" && (
              <section id="ledger" className={styles.sectionStack}>
                <LedgerEntries />
                <div tabIndex={-1} data-shortcut="stockHistory">
                  {stockHistoryData ? (
                    <StockHistory data={stockHistoryData} />
                  ) : (
                    <div className={styles.loadingBox} role="status">
                      <span className={styles.spinner} aria-hidden="true" />
                      <span>Loading stock movement logs…</span>
                    </div>
                  )}
                </div>
                <SalesReport />
              </section>
            )}

            {/* PARTIES SECTION */}
            {activeSection === "parties" && (
              <section id="parties" className={styles.sectionStack}>
                <PartiesDirectory key={settlement ?? "all"} initialSearch={alertTarget?.name}
                  settlement={settlement} clearSettlement={() => setSettlement(undefined)} />
              </section>
            )}

            {/* LOANS SECTION */}
            {activeSection === "loans" && (
              <section id="loans" className={styles.sectionStack}>
                <div tabIndex={-1} data-shortcut="activeLoans">
                  <ActiveLoans data={loans} loading={loadingLoans} setLoans={setLoans} />
                </div>
                <div tabIndex={-1} data-shortcut="licensesReport">
                  <License_Report />
                </div>
              </section>
            )}

            {/* ALERTS SECTION */}
            {activeSection === "alerts" && (
              <section id="alerts" className={styles.sectionStack}>
                {email && <AlertsFeed key={email} email={email} onNavigate={signal => {
                  navigateToSection(signal.section);
                  if (signal.party) setAlertTarget({ name: signal.party });
                  if (signal.section === "inventory" && signal.product) {
                    setAlertTarget({ name: signal.product, unit: signal.unit });
                  }
                }} />}
              </section>
            )}

            {/* SETTINGS SECTION */}
            {activeSection === "settings" && (
              <section id="settings" className={styles.sectionStack}>
                {user && <div className={styles.panelCard}>
                  <div className={styles.panelHeader}>
                    <div>
                      <h2 className={styles.panelTitle}>Keyboard shortcuts</h2>
                      <p className={styles.panelSubtitle}>View, change or disable shortcuts for this browser.</p>
                    </div>
                    <button type="button" className={styles.quietButton} onClick={keyboard.show}>
                      <Keyboard size={17} aria-hidden /> Manage shortcuts
                    </button>
                  </div>
                </div>}
                {email && (
                  <div tabIndex={-1} data-shortcut="companyProfile">
                    <CompanyProfileForm email={email} />
                  </div>
                )}
                {email && (
                  <div tabIndex={-1} data-shortcut="printSettings">
                    <PrintSettingsPanel
                      email={email}
                      value={printSettings}
                      onChange={setPrintSettings}
                      onSaved={(saved) => setPrintSettings(saved)}
                    />
                  </div>
                )}
                <div className={styles.panelCard}>
                  <UserProfile
                    routing="hash"
                    appearance={{
                      variables: {
                        colorPrimary: "var(--brand)",
                        colorBackground: "var(--surface)",
                        colorText: "var(--ink)",
                        colorTextSecondary: "var(--muted)",
                        colorInputBackground: "var(--paper)",
                        colorInputText: "var(--ink)",
                        borderRadius: "0.75rem",
                      },
                      elements: {
                        rootBox: { width: "100%" },
                        cardBox: {
                          width: "100%",
                          boxShadow: "none",
                          border: "1px solid var(--line)",
                          background: "var(--surface)",
                        },
                        navbar: {
                          background: "var(--wash)",
                          borderRight: "1px solid var(--line)",
                        },
                        pageScrollBox: {
                          background: "var(--surface)",
                        },
                      },
                    }}
                  />
                </div>
              </section>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
