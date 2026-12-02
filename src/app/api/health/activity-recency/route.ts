import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { computeActivityRecency } from "@/src/health/engines/activityRecency";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeActivityRecency(authResult.email);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Activity recency error:", err);
    return NextResponse.json(
      { error: "Failed to calculate activity recency" },
      { status: 500 }
    );
  }
}
