import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { cacheHeaders } from "@/src/lib/cache/redis";
import { getHealthSummary } from "@/src/lib/services/health";

async function _GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { data, cacheStatus, cacheReason } = await getHealthSummary(email);

    return NextResponse.json(data, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err) {
    console.error("Health summary error:", err);
    return NextResponse.json(
      { error: "Failed to compute business health" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/health/summary" });
