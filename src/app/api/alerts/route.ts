import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import {
  AlertPayload,
  computeHighMarginAlert,
  computeReceivablesAlert,
  computeSalesDropAlert,
  computeStockStagnationAlert,
} from "@/src/lib/alerts/engines";

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    await connect();

    const settled = await Promise.allSettled([
      computeStockStagnationAlert(email),
      computeSalesDropAlert(email),
      computeReceivablesAlert(email),
      computeHighMarginAlert(email),
    ]);

    const alerts: AlertPayload[] = [];
    const healthSignals: Array<{
      domain?: string;
      summary?: string;
      confidence?: string;
    }> = [];

    for (const entry of settled) {
      if (entry.status !== "fulfilled" || !entry.value) continue;
      const r = entry.value;
      if (r.triggered && r.alert) {
        alerts.push(r.alert);
      } else {
        healthSignals.push({
          domain: r.domain,
          summary: r.summary,
          confidence: r.checkedWindow,
        });
      }
    }

    if (alerts.length === 0) {
      return NextResponse.json({
        alerts: [],
        healthSignals,
        message: "No critical alerts today",
      });
    }

    alerts.sort((a, b) => b.priority - a.priority);
    const TOP_N = 5;

    return NextResponse.json({
      count: alerts.length,
      alerts: alerts.slice(0, TOP_N),
      healthSignals,
    });
  } catch (err) {
    console.error("Unified alerts error:", err);
    return NextResponse.json(
      { error: "Failed to compute alerts" },
      { status: 500 }
    );
  }
}
