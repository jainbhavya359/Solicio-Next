import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { roundMoney } from "@/src/utils/money";

interface StockMovementAggRow {
  _id: { name: string; unit: string };
  lastMovedAt?: Date | null;
  lastSaleAt?: Date | null;
}

/**
 * Convert days since last sale → movement score (0–30)
 */
function scoreFromDays(days: number | null): number {
  if (days == null) return 0;
  if (days <= 7) return 30;
  if (days <= 14) return 20;
  if (days <= 30) return 10;
  return 0;
}


type MovementCategory = "fast" | "warming" | "slow" | "dead" | "never-sold";

function categoryFromDays(days: number | null): MovementCategory {
  if (days === null) return "never-sold";
  if (days <= 7) return "fast";
  if (days <= 14) return "warming";
  if (days <= 30) return "slow";
  return "dead";
}

export interface StockRowLite {
  name: string;
  unit: string;
  quantity: number;
  price?: number;
}

export async function computeStockMovement(
  email: string,
  preloadedStock?: StockRowLite[]
) {
  const now = Date.now();

  /* ---------- MOVEMENT AGG + STOCK (PARALLEL / SHARED) ---------- */
  const [movements, stockRaw] = await Promise.all([
    LedgerEntry.aggregate<StockMovementAggRow>([
      {
        $match: {
          email,
          isReversal: false,
          voucherType: {
            $in: ["Purchase", "Sale", "PurchaseReturn", "SaleReturn"],
          },
        },
      },
      {
        $group: {
          _id: { name: "$itemName", unit: "$unit" },
          lastMovedAt: { $max: "$date" },
          lastSaleAt: {
            $max: {
              $cond: [
                { $eq: ["$voucherType", "Sale"] },
                "$date",
                null,
              ],
            },
          },
        },
      },
    ]),
    preloadedStock
      ? Promise.resolve(preloadedStock)
      : TotalStock.find(
          {
            email,
            quantity: { $gt: 0 },
          },
          { name: 1, unit: 1, quantity: 1, price: 1 }
        ).lean<StockRowLite[]>(),
  ]);

  const stock = stockRaw.filter((s) => (s.quantity ?? 0) > 0);

  const movementMap = new Map<string, StockMovementAggRow>();
  movements.forEach(m => {
    movementMap.set(`${m._id.name}|${m._id.unit}`, m);
  });

  let totalScore = 0;
  let scoredProducts = 0;

  let totalStockValue = 0;
  let slowStockValue = 0;
  let deadStockValue = 0;

  const breakdown = [];
  const slowMoving = [];
  const deadStock = [];

  for (const s of stock) {
    const key = `${s.name}|${s.unit}`;
    const m = movementMap.get(key);

    const lastSaleAt = m?.lastSaleAt || null;

    const daysSinceSale = lastSaleAt
      ? Math.floor((now - lastSaleAt.getTime()) / 86400000)
      : null;

    const score = scoreFromDays(daysSinceSale);
    if (daysSinceSale !== null) {
      totalScore += score;
      scoredProducts++;
    }

    // TotalStock.price stores cumulative stock value (sum of qty * rate)
    const value = roundMoney(Math.max(0, s.price || 0));
    totalStockValue += value;
    
    const category = categoryFromDays(daysSinceSale);

    if (category === "slow" || category === "dead") {
      slowStockValue += value;
      slowMoving.push({
        product: s.name,
        unit: s.unit,
        quantity: s.quantity,
        daysSinceLastSale: daysSinceSale,
        value,
        category,
      });
    }

    if (category === "dead") {
      deadStockValue += value;
      deadStock.push({
        product: s.name,
        unit: s.unit,
        quantity: s.quantity,
        daysSinceLastSale: daysSinceSale,
        value,
      });
    }

    breakdown.push({
      product: s.name,
      unit: s.unit,
      daysSinceLastSale: daysSinceSale,
      score,
      category,
    });

  }

  return {
    stockMovementScore:
      scoredProducts === 0
        ? 0
        : Math.round(totalScore / scoredProducts),

    productCount: stock.length,

    /* Portfolio insight */
    totalStockValue,
    slowStockValue,
    deadStockValue,
    slowStockPct:
      totalStockValue > 0
        ? Number(
            ((slowStockValue / totalStockValue) * 100).toFixed(1)
          )
        : 0,

    /* Lists */
    breakdown,
    slowMoving,
    deadStock,

    slowMovingCount: slowMoving.length,
    deadStockCount: deadStock.length,
  };
}
