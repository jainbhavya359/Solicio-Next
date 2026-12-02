import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { computeInventoryBalance } from "@/src/health/engines/inventoryBalanace";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    await connect();
    const result = await computeInventoryBalance(authResult.email);
    return NextResponse.json(result);
  } catch (err) {
    console.error("Inventory balance score error:", err);
    return NextResponse.json(
      { error: "Failed to calculate inventory balance score" },
      { status: 500 }
    );
  }
}
