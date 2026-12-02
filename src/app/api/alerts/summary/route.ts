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
    for (const entry of settled) {
      if (entry.status === "fulfilled" && entry.value?.triggered && entry.value.alert) {
        alerts.push(entry.value.alert);
      }
    }

    alerts.sort((a, b) => b.priority - a.priority);

    return NextResponse.json({
      count: alerts.length,
      alerts,
      todayLabel: "Today's Decisions",
    });
  } catch (err) {
    console.error("Alerts summary error:", err);
    return NextResponse.json(
      { error: "Failed to compute alerts summary" },
      { status: 500 }
    );
  }
}
