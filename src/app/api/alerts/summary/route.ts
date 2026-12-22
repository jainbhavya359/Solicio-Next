import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { briefing } from "@/src/lib/alerts/engines";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedBusiness(req.nextUrl.searchParams.get("email"));
    if (!auth.ok) return auth.response;
    await connect();
    const { report } = await briefing(auth.email);
    return NextResponse.json({ count: report.count, alerts: report.alerts, unavailable: report.unavailable,
      todayLabel: "Today's decisions" }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to load summary." }, { status: 500 });
  }
}
