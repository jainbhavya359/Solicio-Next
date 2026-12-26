import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { StockLayer } from "@/src/models/StockLayerModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { roundMoney } from "@/src/utils/money";
import { buildHalfOpenDateRange } from "@/src/utils/dates";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const date = searchParams.get("date");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!date) {
      return NextResponse.json(
        { error: "date is required" },
        { status: 400 }
      );
    }

    let asOfExclusive: Date;
    try {
      asOfExclusive = buildHalfOpenDateRange(date, date).endExclusive;
    } catch {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    await connect();

    const layers = await StockLayer.find({
      email,
      date: { $lt: asOfExclusive },
      qtyRemaining: { $gt: 0 },
    })
      .select("productName unit qtyRemaining rate")
      .lean();

    const map = new Map<
      string,
      { product: string; unit: string; quantity: number; totalValue: number }
    >();

    for (const l of layers) {
      const key = `${l.productName}|${l.unit}`;
      let entry = map.get(key);
      if (!entry) {
        entry = {
          product: l.productName,
          unit: l.unit,
          quantity: 0,
          totalValue: 0,
        };
        map.set(key, entry);
      }

      entry.quantity += l.qtyRemaining;
      entry.totalValue += l.qtyRemaining * l.rate;
    }

    const result = Array.from(map.values()).map((p) => ({
      product: p.product,
      unit: p.unit,
      quantity: p.quantity,
      rate: p.quantity > 0 ? roundMoney(p.totalValue / p.quantity) : 0,
      value: roundMoney(p.totalValue),
    }));

    return NextResponse.json({
      asOf: date,
      count: result.length,
      items: result,
    });
  } catch (err) {
    console.error("Stock valuation error:", err);
    return NextResponse.json(
      { error: "Failed to calculate stock valuation" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/stock-valuation" });
