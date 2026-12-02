import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { computeStockMovement } from "@/src/health/engines/stockMovement";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeStockMovement(authResult.email);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Stock movement score error:", err);
    return NextResponse.json(
      { error: "Failed to calculate stock movement score" },
      { status: 500 }
    );
  }
}
