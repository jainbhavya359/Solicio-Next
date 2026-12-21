import axios, { AxiosRequestConfig } from "axios";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { CashFlowData } from "@/src/features/Insights/CashFlow";
import type { BusinessHealthData } from "@/src/features/health/BusinessHealthCard";
import type { SlowMovingItem } from "@/src/features/Insights/SlowMovingStockView";
import type { SalesInsightData } from "@/src/features/Insights/SalesTrendInsightsCard";

function percentChange(current: number, previous: number) {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return 100;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export interface DashboardKPIs {
  revenue: { value: number; pct: number };
  profit: { value: number; pct: number };
  inventory: { value: number; pct: number };
  orders: { value: number; pct: number };
}

export interface SalesTrendPayload extends SalesInsightData {
  summary?: {
    totalSales?: number;
    avgDailySales?: number;
    orderCount?: number;
    [key: string]: unknown;
  };
  timeline?: Array<{ date: string; sales: number; profit?: number; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface ProfitLossPayload {
  summary?: {
    netProfit?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface InventoryItemBreakdown {
  product: string;
  unit: string;
  price: number;
  quantity: number;
  stockValue: number;
  daysSinceLastSale: number | null;
  category: "fast" | "warning" | "slow" | "dead" | "never-sold";
}

export interface InventorySummaryPayload {
  summary?: {
    totalStockValue: number;
    productCount: number;
    totalQuantity: number;
    slowStockPct: number;
  };
  breakdown?: InventoryItemBreakdown[];
}

export interface LowStockDataPayload {
  alerts: {
    count: number;
    products: Array<{
      product: string;
      unit: string;
      quantity: number;
      avgDailySales: number;
      daysLeft: number | null;
      severity: "CRITICAL" | "MEDIUM" | "LOW";
      reason: string;
      status: string;
    }>;
  };
  noAlerts: Array<{ product: string; unit: string; message: string }>;
}

export interface SlowMovingDataPayload {
  slowMoving: SlowMovingItem[];
  slowMovingCount: number;
  slowStockValue: number;
}

export interface OverviewDashboardResult {
  salesTrend7: SalesTrendPayload | null;
  salesTrend14: SalesTrendPayload | null;
  kpis: DashboardKPIs | null;
  cashFlow: CashFlowData | null;
  healthSummary: BusinessHealthData | null;
  inventory: InventorySummaryPayload | null;
  errors: {
    critical?: string;
    cashFlow?: string;
    healthSummary?: string;
    inventory?: string;
  };
}

function settledValue<T>(
  result: PromiseSettledResult<{ data: T }>
): { data: T | null; error?: string } {
  if (result.status === "fulfilled") {
    return { data: result.value.data };
  }
  if (axios.isCancel(result.reason)) {
    throw result.reason;
  }
  const msg =
    result.reason instanceof Error
      ? result.reason.message
      : "Request failed";
  return { data: null, error: msg };
}

/**
 * Fetches critical-path Overview data in parallel with partial-failure resilience.
 * Secondary tab data (loans, stock history, low-stock, slow-moving) is fetched on demand.
 */
export async function fetchOverviewDashboardData(
  email: string,
  from?: string,
  to?: string,
  signal?: AbortSignal
): Promise<OverviewDashboardResult> {
  const now = new Date();
  const defaultStart = new Date(now);
  defaultStart.setDate(now.getDate() - 7);

  const fromStr = from || formatLocalDateYMD(defaultStart);
  const toStr = to || formatLocalDateYMD(now);

  const startDate = new Date(`${fromStr}T00:00:00`);
  const endDate = new Date(`${toStr}T00:00:00`);
  const rangeMs = Math.max(86_400_000, endDate.getTime() - startDate.getTime() + 86_400_000);
  const prevEndDate = new Date(startDate.getTime() - 86_400_000);
  const prevStartDate = new Date(startDate.getTime() - rangeMs);

  const prevFromStr = formatLocalDateYMD(prevStartDate);
  const prevToStr = formatLocalDateYMD(prevEndDate);

  const cfg = (params: Record<string, string>): AxiosRequestConfig => ({
    params,
    signal,
  });

  const [
    salesCurrentRes,
    salesPreviousRes,
    profitNowRes,
    profitPrevRes,
    inventoryRes,
    cashFlowRes,
    healthSummaryRes,
  ] = await Promise.allSettled([
    axios.get<SalesTrendPayload>("/api/insights/sales-trend", cfg({ email, from: fromStr, to: toStr })),
    axios.get<SalesTrendPayload>("/api/insights/sales-trend", cfg({ email, from: prevFromStr, to: prevToStr })),
    axios.get<ProfitLossPayload>("/api/profit-loss", cfg({ email, from: fromStr, to: toStr })),
    axios.get<ProfitLossPayload>("/api/profit-loss", cfg({ email, from: prevFromStr, to: prevToStr })),
    axios.get<InventorySummaryPayload>("/api/inventory", cfg({ email })),
    axios.get<CashFlowData>("/api/cash-flow", cfg({ email })),
    axios.get<BusinessHealthData>("/api/health/summary", cfg({ email })),
  ]);

  const salesCurrent = settledValue<SalesTrendPayload>(salesCurrentRes);
  const salesPrevious = settledValue<SalesTrendPayload>(salesPreviousRes);
  const profitNow = settledValue<ProfitLossPayload>(profitNowRes);
  const profitPrev = settledValue<ProfitLossPayload>(profitPrevRes);
  const inventoryNow = settledValue<InventorySummaryPayload>(inventoryRes);
  const cashFlow = settledValue<CashFlowData>(cashFlowRes);
  const healthSummary = settledValue<BusinessHealthData>(healthSummaryRes);

  const criticalError =
    salesCurrent.error || profitNow.error
      ? "Failed to load core financial metrics. Please retry."
      : undefined;

  let kpis: DashboardKPIs | null = null;
  if (!criticalError && salesCurrent.data && profitNow.data) {
    const currentSales = salesCurrent.data.summary?.totalSales ?? 0;
    const prevSales = salesPrevious.data?.summary?.totalSales ?? 0;

    const currentProfit = profitNow.data.summary?.netProfit ?? 0;
    const prevProfit = profitPrev.data?.summary?.netProfit ?? 0;

    const currentOrders =
      salesCurrent.data.summary?.orderCount ??
      (salesCurrent.data.timeline || []).filter((d: { sales: number }) => d.sales > 0).length;

    const prevOrders =
      salesPrevious.data?.summary?.orderCount ??
      (salesPrevious.data?.timeline || []).filter((d: { sales: number }) => d.sales > 0).length;

    kpis = {
      revenue: {
        value: currentSales,
        pct: percentChange(currentSales, prevSales),
      },
      profit: {
        value: currentProfit,
        pct: percentChange(currentProfit, prevProfit),
      },
      inventory: {
        value: inventoryNow.data?.summary?.totalQuantity ?? 0,
        pct: (inventoryNow.data?.summary?.slowStockPct ?? 0) * -1,
      },
      orders: {
        value: currentOrders,
        pct: percentChange(currentOrders, prevOrders),
      },
    };
  }

  return {
    salesTrend7: salesCurrent.data,
    salesTrend14: salesPrevious.data,
    kpis,
    cashFlow: cashFlow.data,
    healthSummary: healthSummary.data,
    inventory: inventoryNow.data,
    errors: {
      critical: criticalError,
      cashFlow: cashFlow.error,
      healthSummary: healthSummary.error,
      inventory: inventoryNow.error,
    },
  };
}

export async function fetchInventoryTabData(email: string, signal?: AbortSignal) {
  const [inventoryRes, lowStockRes] = await Promise.allSettled([
    axios.get<InventorySummaryPayload>("/api/inventory", { params: { email }, signal }),
    axios.get<LowStockDataPayload>("/api/low-stock", { params: { email }, signal }),
  ]);
  return {
    inventory: settledValue<InventorySummaryPayload>(inventoryRes),
    lowStock: settledValue<LowStockDataPayload>(lowStockRes),
  };
}

export async function fetchLoansTabData(email: string, signal?: AbortSignal) {
  const res = await axios.get("/api/loans", { params: { email }, signal });
  return res.data;
}

export async function fetchLedgerTabData(email: string, signal?: AbortSignal) {
  const res = await axios.get<Record<string, unknown>[]>("/api/stock", { params: { email }, signal });
  return res.data;
}

export async function fetchAlertsTabData(email: string, signal?: AbortSignal) {
  const res = await axios.get<SlowMovingDataPayload>("/api/health/stock-movement", {
    params: { email },
    signal,
  });
  return res.data;
}
