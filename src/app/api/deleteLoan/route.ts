import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import Loan from "@/src/models/LoanModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, invalidateCache } from "@/src/lib/cache/redis";
import { NextRequest, NextResponse } from "next/server";

async function _DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const claimedEmail = searchParams.get("email");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    if (!id) {
      return NextResponse.json(
        { error: "Loan ID is required" },
        { status: 400 }
      );
    }

    await connect();

    const deletedLoan = await Loan.findOneAndDelete({
      _id: id,
      email: authResult.email,
    });

    if (!deletedLoan) {
      return NextResponse.json(
        { error: "Loan not found" },
        { status: 404 }
      );
    }

    await invalidateCache(CACHE_KEYS.loans(authResult.email));

    return NextResponse.json({
      message: "Loan deleted successfully",
      success: true,
    });
  } catch (error) {
    console.error("Delete loan error:", error);
    return NextResponse.json(
      { error: "Failed to delete loan" },
      { status: 500 }
    );
  }
}

export const DELETE = withTraceDock(_DELETE, { route: "/api/deleteLoan" });
