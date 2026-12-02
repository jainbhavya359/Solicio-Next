import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { computeStockMovement } from "@/src/health/engines/stockMovement";
import { computeSalesTrend } from "@/src/health/engines/salesTrend";
import { computeActivityRecency } from "@/src/health/engines/activityRecency";
import { computeInventoryBalance } from "@/src/health/engines/inventoryBalanace";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const [
      stockMovement,
      salesTrend,
      inventoryBalance,
      activityRecency,
    ] = await Promise.all([
      computeStockMovement(email),
      computeSalesTrend(email),
      computeInventoryBalance(email),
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

    return NextResponse.json({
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
      activityRecency,
    });
  } catch (err) {
    console.error("Health summary error:", err);
    return NextResponse.json(
      { error: "Failed to compute business health" },
      { status: 500 }
    );
  }
}
