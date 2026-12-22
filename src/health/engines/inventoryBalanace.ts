import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { TotalStock } from "@/src/models/totalStockModel";

/**
 * Convert stock-to-sales ratio → score (0–25)
 */
function scoreFromRatio(ratio: number): number {
  if (ratio <= 0.5) return 25;   // lean inventory
  if (ratio <= 0.8) return 18;
  if (ratio <= 1.2) return 10;
  return 0;                     // overstocked
}

export async function computeInventoryBalance(
  email: string,
  preloadedStock?: Array<{ price?: number }>
) {
  const DAYS = 30;
  const today = new Date();
  const since30 = new Date(today.getTime() - DAYS * 86400000);
  const since15 = new Date(today.getTime() - 15 * 86400000);

  /* ---------- STOCK VALUE + SINGLE LEDGER AGGREGATION (PARALLEL) ---------- */
  const [stock, aggRows] = await Promise.all([
    preloadedStock
      ? Promise.resolve(preloadedStock)
      : TotalStock.find({ email }).select("price").lean(),
    LedgerEntry.aggregate<{
      sales30: number;
      sales15: number;
      purchases15: number;
    }>([
      {
        $match: {
          email,
          voucherType: { $in: ["Sale", "Purchase"] },
          isReversal: false,
          date: { $gte: since30 },
        },
      },
      {
        $group: {
          _id: null,
          sales30: {
            $sum: {
              $cond: [
                { $eq: ["$voucherType", "Sale"] },
                { $ifNull: ["$amount", 0] },
                0,
              ],
            },
          },
          sales15: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$voucherType", "Sale"] },
                    { $gte: ["$date", since15] },
                  ],
                },
                { $ifNull: ["$amount", 0] },
                0,
              ],
            },
          },
          purchases15: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ["$voucherType", "Purchase"] },
                    { $gte: ["$date", since15] },
                  ],
                },
                { $ifNull: ["$amount", 0] },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const totalStockValue = stock.reduce(
    (s, i) => s + (i.price || 0),
    0
  );

  const totals = aggRows[0] ?? { sales30: 0, sales15: 0, purchases15: 0 };
  const totalSalesValue = Number(totals.sales30 || 0);

  const avgDailySales =
    totalSalesValue > 0 ? totalSalesValue / DAYS : 0;

  /* ---------- INVENTORY COVER ---------- */
  const inventoryCoverDays =
    avgDailySales > 0
      ? Number((totalStockValue / avgDailySales).toFixed(1))
      : Infinity;

  /* ---------- TREND (15 DAYS) ---------- */
  const purchaseValue15 = Number(totals.purchases15 || 0);
  const salesValue15 = Number(totals.sales15 || 0);

  const inventoryTrend: "building" | "reducing" | "stable" =
    purchaseValue15 > salesValue15
      ? "building"
      : purchaseValue15 < salesValue15
      ? "reducing"
      : "stable";

  /* ---------- CAPITAL LOCK ---------- */
  const capitalLockedPct =
    totalStockValue + totalSalesValue > 0
      ? Number(
          (
            (totalStockValue /
              (totalStockValue + totalSalesValue)) *
            100
          ).toFixed(1)
        )
      : 0;

  /* ---------- RISK ---------- */
  const riskLevel: "healthy" | "watch" | "critical" =
    inventoryCoverDays <= 30
      ? "healthy"
      : inventoryCoverDays <= 60
      ? "watch"
      : "critical";

  /* ---------- SCORE ---------- */
  let score = 0;

  score += scoreFromRatio(
    totalSalesValue > 0
      ? totalStockValue / totalSalesValue
      : Infinity
  );

  if (inventoryCoverDays <= 30) score += 25;
  else if (inventoryCoverDays <= 60) score += 15;

  if (inventoryTrend === "reducing") score += 20;
  else if (inventoryTrend === "stable") score += 10;

  if (capitalLockedPct < 40) score += 15;
  else if (capitalLockedPct < 60) score += 8;

  if (totalSalesValue > 0) score += 15;

  return {
    inventoryHealthScore: Math.min(100, score),

    /* Raw values */
    totalStockValue,
    totalSalesValue,
    avgDailySales,
    inventoryCoverDays,

    /* Intelligence */
    inventoryTrend,
    capitalLockedPct,
    riskLevel,

    /* Legacy */
    stockToSalesRatio:
      totalSalesValue > 0
        ? Number((totalStockValue / totalSalesValue).toFixed(2))
        : null,
  };
}
