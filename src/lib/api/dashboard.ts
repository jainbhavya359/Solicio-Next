import axios from "axios";
import { formatLocalDateYMD } from "@/src/utils/dates";
import type { CashFlowData } from "@/src/features/Insights/CashFlow";
import type { BusinessHealthData } from "@/src/features/health/BusinessHealthCard";
import type { SlowMovingItem } from "@/src/features/Insights/SlowMovingStockView";
import type { SalesInsightData } from "@/src/features/Insights/SalesTrendInsightsCard";
import type { OverviewCriticalPayload } from "@/src/lib/services/overview";

export interface DashboardKPIs {
  revenue: { value: number; pct: number };
  profit: { value: number; pct: number };
  inventory: { value: number; pct: number };
  orders: { value: number; pct: number };
}

export interface SalesTrendPayload extends Omit<SalesInsightData, "growth"> {
  growth?: {
    percentage?: number;
    direction?: "up" | "down" | "flat";
  };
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
 * Fetches critical-path Overview data (KPIs, current + previous trends, cash flow,
 * inventory summary) via the consolidated, Redis-cached `/api/dashboard/overview` endpoint.
 */
export async function fetchOverviewCriticalData(
  email: string,
  from?: string,
  to?: string,
  signal?: AbortSignal
): Promise<OverviewCriticalPayload> {
  const now = new Date();
  const defaultStart = new Date(now);
  defaultStart.setDate(now.getDate() - 7);

  const fromStr = from || formatLocalDateYMD(defaultStart);
  const toStr = to || formatLocalDateYMD(now);

  const res = await axios.get<OverviewCriticalPayload>("/api/dashboard/overview", {
    params: { email, from: fromStr, to: toStr },
    signal,
  });
  return res.data;
}

/**
 * Fetches Business Health score independently so secondary health diagnostics
 * never block critical KPI cards or charts.
 */
export async function fetchHealthSummaryData(
  email: string,
  signal?: AbortSignal
): Promise<BusinessHealthData> {
  const res = await axios.get<BusinessHealthData>("/api/health/summary", {
    params: { email },
    signal,
  });
  return res.data;
}

/**
 * Backwards-compatible wrapper that fetches both critical Overview and Health summary
 * in parallel with partial-failure resilience.
 */
export async function fetchOverviewDashboardData(
  email: string,
  from?: string,
  to?: string,
  signal?: AbortSignal
): Promise<OverviewDashboardResult> {
  const [criticalRes, healthRes] = await Promise.allSettled([
    fetchOverviewCriticalData(email, from, to, signal).then((data) => ({ data })),
    fetchHealthSummaryData(email, signal).then((data) => ({ data })),
  ]);

  const critical = settledValue<OverviewCriticalPayload>(criticalRes);
  const health = settledValue<BusinessHealthData>(healthRes);

  return {
    salesTrend7: critical.data?.salesTrend7 ?? null,
    salesTrend14: critical.data?.salesTrend14 ?? null,
    kpis: critical.data?.kpis ?? null,
    cashFlow: critical.data?.cashFlow ?? null,
    healthSummary: health.data,
    inventory: critical.data?.inventory ?? null,
    errors: {
      critical: critical.error
        ? "Failed to load core financial metrics. Please retry."
        : undefined,
      healthSummary: health.error,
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
