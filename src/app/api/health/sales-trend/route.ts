import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { computeSalesTrend } from "@/src/health/engines/salesTrend";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeSalesTrend(authResult.email);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Sales trend score error:", err);
    return NextResponse.json(
      { error: "Failed to calculate sales trend score" },
      { status: 500 }
    );
  }
}
