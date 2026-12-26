import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { cacheHeaders } from "@/src/lib/cache/redis";
import { getInventorySummary } from "@/src/lib/services/inventory";
import { NextRequest, NextResponse } from "next/server";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { data: payload, cacheStatus, cacheReason } = await getInventorySummary(email);

    return NextResponse.json(payload, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err) {
    console.error("Inventory API error:", err);
    return NextResponse.json({ error: "Failed to load inventory" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/inventory" });
