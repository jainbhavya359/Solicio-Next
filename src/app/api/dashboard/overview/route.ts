import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { cacheHeaders } from "@/src/lib/cache/redis";
import { getOverviewCriticalData } from "@/src/lib/services/overview";
import { formatBusinessDateYMD } from "@/src/utils/dates";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(
      searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const now = new Date();
    const defaultStart = new Date(now.getTime() - 7 * 86_400_000);
    const from = searchParams.get("from") || formatBusinessDateYMD(defaultStart);
    const to = searchParams.get("to") || formatBusinessDateYMD(now);

    const { data, cacheStatus, cacheReason } = await getOverviewCriticalData(
      email,
      from,
      to
    );

    return NextResponse.json(data, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load dashboard overview";
    const status =
      message.includes("Invalid date") || message.includes("End date")
        ? 400
        : 500;
    console.error("Dashboard overview API error:", err);
    return NextResponse.json({ error: message }, { status });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/dashboard/overview" });
