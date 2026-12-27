import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { computeStockMovement } from "@/src/health/engines/stockMovement";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

async function _GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeStockMovement(authResult.email);
    if (req.nextUrl.searchParams.get("view") === "slow") {
      const { slowMovingCount, slowStockValue, slowMoving } = result;
      return NextResponse.json({ slowMovingCount, slowStockValue, slowMoving });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("Stock movement score error:", err);
    return NextResponse.json(
      { error: "Failed to calculate stock movement score" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/health/stock-movement" });
