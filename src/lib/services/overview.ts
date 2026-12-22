import connect from "@/src/dbConfig/dbConnection";
import {
  CACHE_KEYS,
  CACHE_TTL,
  getLedgerCacheVersion,
  getOrSetCache,
  type CachedResult,
} from "@/src/lib/cache/redis";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import {
  buildHalfOpenDateRange,
  formatBusinessDateYMD,
  startOfBusinessWeek,
} from "@/src/utils/dates";
import { roundMoney } from "@/src/utils/money";
import {
  computeProfitLossSummary,
  type ProfitLossLedgerTotals,
} from "@/src/utils/profitLoss";
import { getInventorySummary } from "@/src/lib/services/inventory";
import type { CashFlowData } from "@/src/features/Insights/CashFlow";
import type {
  DashboardKPIs,
  InventorySummaryPayload,
  SalesTrendPayload,
} from "@/src/lib/api/dashboard";

const DAY_MS = 86_400_000;

export interface DailySalesAggRow {
  _id: { day: string };
  sales: number;
  qty: number;
  cost: number;
  orders: number;
}

export interface PeriodPnlAggRow {
  _id: { voucherType: string; isReversal: boolean };
  amount: number;
  costAmount: number;
}

export interface TopProductSignalRow {
  _id: string;
  sales: number;
  qty: number;
}

export interface PostPeriodCogsRow {
  _id: {
    afterCurrentEnd: boolean;
    voucherType: string;
    isReversal: boolean;
  };
  costAmount: number;
}

export interface StockLayerBucketRow {
  _id: {
    beforePrevEnd: boolean;
    beforeCurrentEnd: boolean;
  };
  totalValue: number;
}

export interface OverviewCriticalPayload {
  period: {
    from: string;
    to: string;
    prevFrom: string;
    prevTo: string;
  };
  salesTrend7: SalesTrendPayload;
  salesTrend14: SalesTrendPayload;
  kpis: DashboardKPIs;
  cashFlow: CashFlowData;
  inventory: InventorySummaryPayload;
}

export function percentChange(current: number, previous: number): number {
  if (previous === 0 && current === 0) return 0;
  if (previous === 0) return 100;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function generateSalesForecast(
  timeline: { date: string; sales: number }[],
  horizonDays = 7
) {
  const recent = timeline.slice(-7);

  if (recent.length === 0) {
    return {
      method: "moving_average",
      horizonDays,
      confidence: "low",
      daily: [],
      summary: {
        expectedTotalSales: 0,
        expectedAvgDailySales: 0,
      },
    };
  }

  const weights = recent.map((_, i) => i + 1);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const weightedAvg =
    recent.reduce((sum, d, i) => sum + d.sales * weights[i], 0) / weightSum;

  const dailyForecast = [];
  const forecastDate = new Date(`${timeline[timeline.length - 1].date}T00:00:00Z`);

  for (let i = 0; i < horizonDays; i++) {
    forecastDate.setUTCDate(forecastDate.getUTCDate() + 1);
    dailyForecast.push({
      date: forecastDate.toISOString().slice(0, 10),
      predictedSales: roundMoney(weightedAvg),
    });
  }

  return {
    method: "weighted_moving_average",
    horizonDays,
    confidence: recent.length >= 7 ? "medium" : "low",
    daily: dailyForecast,
    summary: {
      expectedTotalSales: roundMoney(weightedAvg * horizonDays),
      expectedAvgDailySales: roundMoney(weightedAvg),
    },
  };
}

/**
 * Pure builder matching `GET /api/insights/sales-trend` formulas exactly.
 */
export function buildSalesTrendPayload(params: {
  effectiveFrom: string;
  effectiveTo: string;
  dayCount: number;
  rawDaily: DailySalesAggRow[];
  topProducts: TopProductSignalRow[];
  stockValue: number;
}): SalesTrendPayload {
  const { effectiveFrom, effectiveTo, dayCount, rawDaily, topProducts, stockValue } = params;

  const dailyMap = new Map<string, DailySalesAggRow>();
  for (const d of rawDaily) {
    dailyMap.set(d._id.day, d);
  }

  const timeline: {
    date: string;
    sales: number;
    qty: number;
    profit: number;
    orders: number;
  }[] = [];

  const startCursor = new Date(`${effectiveFrom.slice(0, 10)}T00:00:00Z`);
  const endCursor = new Date(`${effectiveTo.slice(0, 10)}T00:00:00Z`);

  for (
    let cursor = new Date(startCursor);
    cursor <= endCursor;
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  ) {
    const day = cursor.toISOString().slice(0, 10);
    const found = dailyMap.get(day);
    const sales = roundMoney(found?.sales ?? 0);
    const cost = roundMoney(found?.cost ?? 0);

    timeline.push({
      date: day,
      sales,
      qty: found?.qty ?? 0,
      profit: roundMoney(sales - cost),
      orders: found?.orders ?? 0,
    });
  }

  const forecast = generateSalesForecast(
    timeline.map((d) => ({ date: d.date, sales: d.sales })),
    7
  );

  const totalSales = roundMoney(timeline.reduce((s, d) => s + d.sales, 0));
  const totalQty = timeline.reduce((s, d) => s + d.qty, 0);
  const totalProfit = roundMoney(timeline.reduce((s, d) => s + d.profit, 0));
  const orderCount = timeline.reduce((s, d) => s + d.orders, 0);
  const avgDailySales = roundMoney(totalSales / Math.max(1, dayCount));

  const mid = Math.floor(timeline.length / 2);
  const firstHalfSales = timeline.slice(0, mid).reduce((s, d) => s + d.sales, 0);
  const secondHalfSales = timeline.slice(mid).reduce((s, d) => s + d.sales, 0);

  const growthPct =
    firstHalfSales > 0
      ? ((secondHalfSales - firstHalfSales) / firstHalfSales) * 100
      : secondHalfSales > 0
        ? 100
        : 0;

  const salesValues = timeline.map((d) => d.sales);
  const variance =
    salesValues.length > 0
      ? salesValues.reduce((s, v) => s + Math.pow(v - avgDailySales, 2), 0) /
        salesValues.length
      : 0;

  const stdDev = Math.sqrt(variance);
  const volatilityRatio = avgDailySales > 0 ? stdDev / avgDailySales : 0;

  const grossMargin = totalSales > 0 ? (totalProfit / totalSales) * 100 : 0;
  const profitPerUnit = totalQty > 0 ? totalProfit / totalQty : 0;

  const roundedStockValue = roundMoney(stockValue);
  const inventoryToSalesDays =
    avgDailySales > 0 ? roundedStockValue / avgDailySales : 0;

  const risks: string[] = [];
  const topShare =
    topProducts.length > 0 && totalSales > 0
      ? topProducts[0].sales / totalSales
      : 0;

  if (grossMargin < 8) risks.push("Low profit margin");
  if (volatilityRatio > 0.9) risks.push("Highly volatile sales");
  if (inventoryToSalesDays > 60) risks.push("Excess inventory");
  if (topShare > 0.4) risks.push("Revenue depends on one product");

  let score = 0;
  if (growthPct > 10) score += 25;
  else if (growthPct > 0) score += 18;

  if (grossMargin > 25) score += 25;
  else if (grossMargin > 10) score += 18;

  if (volatilityRatio < 0.5) score += 20;
  else if (volatilityRatio < 0.8) score += 12;

  if (inventoryToSalesDays < 30) score += 20;
  else if (inventoryToSalesDays < 60) score += 10;

  return {
    meta: {
      rangeDays: dayCount,
      generatedAt: new Date().toISOString(),
    },
    timeline,
    forecast,
    summary: {
      totalSales,
      totalQty,
      totalProfit,
      avgDailySales,
      orderCount,
    },
    growth: {
      percentage: Number(growthPct.toFixed(2)),
      direction: growthPct > 0 ? "up" : growthPct < 0 ? "down" : "flat",
    },
    profitability: {
      grossMargin: Number(grossMargin.toFixed(2)),
      profitPerUnit: Number(profitPerUnit.toFixed(2)),
    },
    consistency: {
      volatilityRatio: Number(volatilityRatio.toFixed(2)),
    },
    inventoryImpact: {
      stockValue: roundedStockValue,
      inventoryToSalesDays: Number(inventoryToSalesDays.toFixed(1)),
    },
    productSignals: topProducts,
    risks,
    score,
  };
}

/**
 * Pure helper matching `GET /api/profit-loss` ledger row accumulation exactly.
 */
export function aggregatePnlTotals(rows: PeriodPnlAggRow[]): ProfitLossLedgerTotals {
  const totals: ProfitLossLedgerTotals = {
    sales: 0,
    salesReturns: 0,
    purchases: 0,
    purchaseReturns: 0,
    cogsSales: 0,
    cogsReturns: 0,
    expenses: 0,
    taxesPaid: 0,
    inventoryWriteDowns: 0,
  };

  for (const row of rows) {
    const { voucherType, isReversal } = row._id;
    const amt = Number(row.amount || 0);
    const cost = Number(row.costAmount || 0);

    switch (voucherType) {
      case "Sale":
        totals.sales += amt;
        totals.cogsSales += cost;
        break;
      case "SaleReturn":
        totals.salesReturns += isReversal ? -amt : amt;
        totals.cogsReturns += isReversal ? -cost : cost;
        break;
      case "Purchase":
        totals.purchases += amt;
        break;
      case "PurchaseReturn":
        totals.purchaseReturns += isReversal ? -amt : amt;
        break;
      case "Expense":
        totals.expenses += amt;
        break;
      case "TaxPayment":
        totals.taxesPaid += amt;
        break;
      case "StockWriteOff":
        totals.inventoryWriteDowns += amt;
        break;
    }
  }

  return totals;
}

function buildDailyPipeline(rangeStart: Date, rangeEnd: Date) {
  return [
    {
      $match: {
        voucherType: { $in: ["Sale", "SaleReturn"] },
        date: { $gte: rangeStart, $lt: rangeEnd },
      },
    },
    {
      $group: {
        _id: {
          day: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$date",
              timezone: "+05:30",
            },
          },
        },
        sales: {
          $sum: {
            $cond: [
              { $eq: ["$voucherType", "Sale"] },
              "$amount",
              {
                $cond: [
                  { $eq: ["$isReversal", true] },
                  "$amount",
                  { $multiply: ["$amount", -1] },
                ],
              },
            ],
          },
        },
        qty: {
          $sum: {
            $cond: [
              { $eq: ["$voucherType", "Sale"] },
              "$creditQty",
              { $multiply: ["$debitQty", -1] },
            ],
          },
        },
        cost: {
          $sum: {
            $cond: [
              { $eq: ["$voucherType", "Sale"] },
              { $ifNull: ["$costAmount", 0] },
              {
                $cond: [
                  { $eq: ["$isReversal", true] },
                  { $ifNull: ["$costAmount", 0] },
                  { $multiply: [{ $ifNull: ["$costAmount", 0] }, -1] },
                ],
              },
            ],
          },
        },
        orders: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$voucherType", "Sale"] },
                  { $eq: ["$isReversal", false] },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    { $sort: { "_id.day": 1 as const } },
  ];
}

function buildTopProductsPipeline(rangeStart: Date, rangeEnd: Date) {
  return [
    {
      $match: {
        voucherType: "Sale",
        isReversal: false,
        date: { $gte: rangeStart, $lt: rangeEnd },
      },
    },
    {
      $group: {
        _id: "$itemName",
        sales: { $sum: "$amount" },
        qty: { $sum: "$creditQty" },
      },
    },
    { $sort: { sales: -1 as const } },
    { $limit: 5 },
  ];
}

function buildPnlPipeline(rangeStart: Date, rangeEnd: Date) {
  return [
    {
      $match: {
        date: { $gte: rangeStart, $lt: rangeEnd },
      },
    },
    {
      $group: {
        _id: {
          voucherType: "$voucherType",
          isReversal: "$isReversal",
        },
        amount: { $sum: { $ifNull: ["$amount", 0] } },
        costAmount: { $sum: { $ifNull: ["$costAmount", 0] } },
      },
    },
  ];
}

/**
 * Computes and caches weekly Cash Flow summary for a tenant.
 */
export async function getCashFlowSummary(
  email: string
): Promise<CachedResult<CashFlowData>> {
  const rev = await getLedgerCacheVersion(email);
  const todayIST = formatBusinessDateYMD();

  return getOrSetCache<CashFlowData>(
    CACHE_KEYS.cashFlow(email, rev, todayIST),
    CACHE_TTL.cashFlow,
    async () => {
      await connect();

      const startOfWeek = startOfBusinessWeek();
      const result = await LedgerEntry.aggregate<{
        _id: { voucherType: string; isReversal: boolean };
        total: number;
      }>([
        {
          $match: {
            email,
            date: { $gte: startOfWeek },
            voucherType: {
              $in: ["Purchase", "Sale", "PurchaseReturn", "SaleReturn"],
            },
          },
        },
        {
          $group: {
            _id: {
              voucherType: "$voucherType",
              isReversal: "$isReversal",
            },
            total: { $sum: { $ifNull: ["$amount", 0] } },
          },
        },
      ]);

      let purchases = 0;
      let sales = 0;

      for (const r of result) {
        const { voucherType, isReversal } = r._id;
        const amt = Number(r.total || 0);
        if (voucherType === "Purchase") purchases += amt;
        else if (voucherType === "PurchaseReturn")
          purchases -= isReversal ? -amt : amt;
        else if (voucherType === "Sale") sales += amt;
        else if (voucherType === "SaleReturn") sales -= isReversal ? -amt : amt;
      }

      return {
        purchases: roundMoney(Math.max(0, purchases)),
        sales: roundMoney(Math.max(0, sales)),
        period: "This week",
      };
    }
  );
}

/**
 * Computes the complete critical-path Overview payload (current + previous KPIs,
 * sales trends, P&L profit deltas, weekly cash flow, and inventory summary) in a
 * single parallel batch of deduplicated MongoDB aggregations:
 *   - 1 LedgerEntry $facet (current & previous daily trends, top products, P&L)
 *   - 1 LedgerEntry post-period COGS aggregation (serves both periods)
 *   - 1 StockLayer bucketed aggregation (serves current stock + both closing stocks)
 *   - 1 cached cash-flow summary
 *   - 1 cached inventory summary
 *
 * Total on Redis cache HIT: 0 MongoDB queries.
 */
export async function getOverviewCriticalData(
  email: string,
  from: string,
  to: string
): Promise<CachedResult<OverviewCriticalPayload>> {
  const { startInclusive, endExclusive, dayCount } = buildHalfOpenDateRange(
    from,
    to
  );

  const rangeMs = Math.max(DAY_MS, endExclusive.getTime() - startInclusive.getTime());
  const prevStartInclusive = new Date(startInclusive.getTime() - rangeMs);
  const prevEndExclusive = startInclusive;

  const prevFrom = formatBusinessDateYMD(prevStartInclusive);
  const prevTo = formatBusinessDateYMD(new Date(startInclusive.getTime() - DAY_MS));
  const todayIST = formatBusinessDateYMD();

  const rev = await getLedgerCacheVersion(email);

  return getOrSetCache<OverviewCriticalPayload>(
    CACHE_KEYS.overview(email, rev, from, to, todayIST),
    CACHE_TTL.overview,
    async () => {
      await connect();

      const [facetRows, postPeriodCogsRows, stockLayerBuckets, cashFlowRes, inventoryRes] =
        await Promise.all([
          LedgerEntry.aggregate<{
            currentDaily: DailySalesAggRow[];
            prevDaily: DailySalesAggRow[];
            currentTopProducts: TopProductSignalRow[];
            prevTopProducts: TopProductSignalRow[];
            currentPnl: PeriodPnlAggRow[];
            prevPnl: PeriodPnlAggRow[];
          }>([
            {
              $match: {
                email,
                date: { $gte: prevStartInclusive, $lt: endExclusive },
              },
            },
            {
              $facet: {
                currentDaily: buildDailyPipeline(startInclusive, endExclusive),
                prevDaily: buildDailyPipeline(prevStartInclusive, prevEndExclusive),
                currentTopProducts: buildTopProductsPipeline(
                  startInclusive,
                  endExclusive
                ),
                prevTopProducts: buildTopProductsPipeline(
                  prevStartInclusive,
                  prevEndExclusive
                ),
                currentPnl: buildPnlPipeline(startInclusive, endExclusive),
                prevPnl: buildPnlPipeline(prevStartInclusive, prevEndExclusive),
              },
            },
          ]),
          LedgerEntry.aggregate<PostPeriodCogsRow>([
            {
              $match: {
                email,
                voucherType: { $in: ["Sale", "SaleReturn"] },
                date: { $gte: prevEndExclusive },
              },
            },
            {
              $group: {
                _id: {
                  afterCurrentEnd: { $gte: ["$date", endExclusive] },
                  voucherType: "$voucherType",
                  isReversal: "$isReversal",
                },
                costAmount: { $sum: { $ifNull: ["$costAmount", 0] } },
              },
            },
          ]),
          StockLayer.aggregate<StockLayerBucketRow>([
            {
              $match: {
                email,
                qtyRemaining: { $gt: 0 },
              },
            },
            {
              $group: {
                _id: {
                  beforePrevEnd: { $lt: ["$date", prevEndExclusive] },
                  beforeCurrentEnd: { $lt: ["$date", endExclusive] },
                },
                totalValue: { $sum: { $multiply: ["$qtyRemaining", "$rate"] } },
              },
            },
          ]),
          getCashFlowSummary(email),
          getInventorySummary(email),
        ]);

      const facets = facetRows[0] ?? {
        currentDaily: [],
        prevDaily: [],
        currentTopProducts: [],
        prevTopProducts: [],
        currentPnl: [],
        prevPnl: [],
      };

      // Reconstruct current stock value + both period-end StockLayer values from 1 scan
      let currentStockValue = 0;
      let layersBeforeCurrentEnd = 0;
      let layersBeforePrevEnd = 0;

      for (const bucket of stockLayerBuckets) {
        const val = Number(bucket.totalValue || 0);
        currentStockValue += val;
        if (bucket._id.beforeCurrentEnd) layersBeforeCurrentEnd += val;
        if (bucket._id.beforePrevEnd) layersBeforePrevEnd += val;
      }

      // Reconstruct post-period net COGS for both periods from 1 scan
      let postCurrentNetCogs = 0;
      let postPrevNetCogs = 0;

      for (const row of postPeriodCogsRows) {
        const cost = Number(row.costAmount || 0);
        const signed =
          row._id.voucherType === "Sale"
            ? cost
            : row._id.voucherType === "SaleReturn"
              ? -(row._id.isReversal ? -cost : cost)
              : 0;
        postPrevNetCogs += signed;
        if (row._id.afterCurrentEnd) postCurrentNetCogs += signed;
      }

      const currentClosingStock = Math.max(0, layersBeforeCurrentEnd + postCurrentNetCogs);
      const prevClosingStock = Math.max(0, layersBeforePrevEnd + postPrevNetCogs);

      const currentPnlSummary = computeProfitLossSummary(
        aggregatePnlTotals(facets.currentPnl),
        currentClosingStock
      );
      const prevPnlSummary = computeProfitLossSummary(
        aggregatePnlTotals(facets.prevPnl),
        prevClosingStock
      );

      const salesTrend7 = buildSalesTrendPayload({
        effectiveFrom: from,
        effectiveTo: to,
        dayCount,
        rawDaily: facets.currentDaily,
        topProducts: facets.currentTopProducts,
        stockValue: currentStockValue,
      });

      const salesTrend14 = buildSalesTrendPayload({
        effectiveFrom: prevFrom,
        effectiveTo: prevTo,
        dayCount,
        rawDaily: facets.prevDaily,
        topProducts: facets.prevTopProducts,
        stockValue: currentStockValue,
      });

      const currentSales = salesTrend7.summary?.totalSales ?? 0;
      const prevSales = salesTrend14.summary?.totalSales ?? 0;
      const currentProfit = currentPnlSummary.netProfit;
      const prevProfit = prevPnlSummary.netProfit;
      const currentOrders = salesTrend7.summary?.orderCount ?? 0;
      const prevOrders = salesTrend14.summary?.orderCount ?? 0;

      const kpis: DashboardKPIs = {
        revenue: {
          value: currentSales,
          pct: percentChange(currentSales, prevSales),
        },
        profit: {
          value: currentProfit,
          pct: percentChange(currentProfit, prevProfit),
        },
        inventory: {
          value: inventoryRes.data.summary?.totalQuantity ?? 0,
          pct: (inventoryRes.data.summary?.slowStockPct ?? 0) * -1,
        },
        orders: {
          value: currentOrders,
          pct: percentChange(currentOrders, prevOrders),
        },
      };

      return {
        period: {
          from,
          to,
          prevFrom,
          prevTo,
        },
        salesTrend7,
        salesTrend14,
        kpis,
        cashFlow: cashFlowRes.data,
        inventory: inventoryRes.data,
      };
    }
  );
}
