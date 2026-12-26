import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { buildHalfOpenDateRange, formatLocalDateYMD } from "@/src/utils/dates";
import { roundMoney } from "@/src/utils/money";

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

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const daysParam = Number(searchParams.get("days") ?? 30);

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");

    const now = new Date();
    const defaultFrom = new Date(now);
    defaultFrom.setDate(now.getDate() - daysParam);

    const effectiveFrom = fromParam || formatLocalDateYMD(defaultFrom);
    const effectiveTo = toParam || formatLocalDateYMD(now);

    const { startInclusive, endExclusive, dayCount } = buildHalfOpenDateRange(
      effectiveFrom,
      effectiveTo
    );

    await connect();

    interface DailySalesAggregationResult {
      _id: { day: string };
      sales: number;
      qty: number;
      cost: number;
      orders: number;
    }

    const [rawDaily, stockValueAgg, topProducts] = await Promise.all([
      LedgerEntry.aggregate<DailySalesAggregationResult>([
        {
          $match: {
            email,
            voucherType: { $in: ["Sale", "SaleReturn"] },
            date: { $gte: startInclusive, $lt: endExclusive },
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
        { $sort: { "_id.day": 1 } },
      ]),
      StockLayer.aggregate<{ totalValue: number }>([
        {
          $match: {
            email,
            qtyRemaining: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            totalValue: { $sum: { $multiply: ["$qtyRemaining", "$rate"] } },
          },
        },
      ]),
      LedgerEntry.aggregate([
        {
          $match: {
            email,
            voucherType: "Sale",
            isReversal: false,
            date: { $gte: startInclusive, $lt: endExclusive },
          },
        },
        {
          $group: {
            _id: "$itemName",
            sales: { $sum: "$amount" },
            qty: { $sum: "$creditQty" },
          },
        },
        { $sort: { sales: -1 } },
        { $limit: 5 },
      ]),
    ]);

    const dailyMap = new Map<string, DailySalesAggregationResult>();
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

    const stockValue = roundMoney(stockValueAgg[0]?.totalValue ?? 0);
    const inventoryToSalesDays =
      avgDailySales > 0 ? stockValue / avgDailySales : 0;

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

    return NextResponse.json({
      meta: {
        rangeDays: dayCount,
        generatedAt: new Date(),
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
        stockValue,
        inventoryToSalesDays: Number(inventoryToSalesDays.toFixed(1)),
      },
      productSignals: topProducts,
      risks,
      score,
    });
  } catch (error) {
    console.error("Sales Trend API Error:", error);
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/insights/sales-trend" });
