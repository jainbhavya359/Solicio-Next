import connect from "@/src/dbConfig/dbConnection";
import {
  CACHE_KEYS,
  CACHE_TTL,
  getLedgerCacheVersion,
  getOrSetCache,
  type CachedResult,
} from "@/src/lib/cache/redis";
import { TotalStock } from "@/src/models/totalStockModel";
import {
  computeStockMovement,
  type StockRowLite,
} from "@/src/health/engines/stockMovement";
import { computeSalesTrend } from "@/src/health/engines/salesTrend";
import { computeActivityRecency } from "@/src/health/engines/activityRecency";
import { computeInventoryBalance } from "@/src/health/engines/inventoryBalanace";
import { formatBusinessDateYMD } from "@/src/utils/dates";
import type { BusinessHealthData } from "@/src/features/health/BusinessHealthCard";

/**
 * Computes and caches the Business Health summary for a tenant.
 * Shares a single `TotalStock` query between `computeStockMovement` and
 * `computeInventoryBalance`, and caches the versioned result in Upstash Redis.
 */
export async function getHealthSummary(
  email: string
): Promise<CachedResult<BusinessHealthData & Record<string, unknown>>> {
  const rev = await getLedgerCacheVersion(email);
  const todayIST = formatBusinessDateYMD();

  return getOrSetCache(
    CACHE_KEYS.healthSummary(email, rev, todayIST),
    CACHE_TTL.healthSummary,
    async () => {
      await connect();

      // Single shared TotalStock read for both stockMovement and inventoryBalance
      const allStock = await TotalStock.find(
        { email },
        { name: 1, unit: 1, quantity: 1, price: 1 }
      ).lean<StockRowLite[]>();

      const [stockMovement, salesTrend, inventoryBalance, activityRecency] =
        await Promise.all([
          computeStockMovement(email, allStock),
          computeSalesTrend(email),
          computeInventoryBalance(email, allStock),
          computeActivityRecency(email),
        ]);

      const salesScore = salesTrend.salesHealthScore ?? 0;
      const inventoryScore = inventoryBalance.inventoryHealthScore ?? 0;
      const activityScore = activityRecency.activityHealthScore ?? 0;
      const movementScore = ((stockMovement.stockMovementScore ?? 0) / 30) * 100;

      const healthScore = Math.round(
        salesScore * 0.3 +
          movementScore * 0.25 +
          inventoryScore * 0.25 +
          activityScore * 0.2
      );

      const status =
        healthScore >= 80
          ? "Excellent"
          : healthScore >= 60
            ? "Stable"
            : healthScore >= 40
              ? "Needs Attention"
              : "Critical";

      // Ensure Date fields serialize cleanly for both Next.js Server Component props and Redis JSON
      const serializedActivity =
        "lastActivityDate" in activityRecency && activityRecency.lastActivityDate
          ? {
              activityHealthScore: activityRecency.activityHealthScore,
              lastActivityDate: activityRecency.lastActivityDate.toISOString(),
              daysInactive: activityRecency.daysInactive,
              avgGapDays: activityRecency.avgGapDays,
              activeDays: activityRecency.activeDays,
              trend: activityRecency.trend,
              activityMix: activityRecency.activityMix,
              riskLevel: activityRecency.riskLevel,
            }
          : {
              activityHealthScore: activityRecency.activityHealthScore,
              status: activityRecency.status,
            };

      return {
        healthScore,
        status,
        breakdown: {
          sales: salesScore,
          stockMovement: Math.round(movementScore),
          inventory: inventoryScore,
          activity: activityScore,
        },
        salesTrend,
        stockMovement,
        inventoryBalance,
        activityRecency: serializedActivity,
      };
    }
  );
}
