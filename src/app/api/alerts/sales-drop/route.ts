import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { computeSalesDropAlert } from "@/src/lib/alerts/engines";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeSalesDropAlert(authResult.email);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Sales drop alert error:", err);
    return NextResponse.json(
      { error: "Failed to evaluate sales drop alert" },
      { status: 500 }
    );
  }
}
