import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { StockLayer } from "@/src/models/StockLayerModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { roundMoney } from "@/src/utils/money";
import { buildHalfOpenDateRange } from "@/src/utils/dates";

interface ValuationRow {
  _id: { product: string; unit: string };
  quantity: number;
  totalValue: number;
  comparisonQty: number;
  comparisonValue: number;
}

function snapshot(rows: ValuationRow[], asOf: string, comparison = false) {
  const items = [];
  for (const row of rows) {
    const quantity = comparison ? row.comparisonQty : row.quantity;
    if (quantity <= 0) continue;
    const value = comparison ? row.comparisonValue : row.totalValue;
    items.push({
      ...row._id,
      quantity,
      rate: roundMoney(value / quantity),
      value: roundMoney(value),
    });
  }
  return { asOf, count: items.length, items };
}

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

    const compareDate = searchParams.get("compareDate");
    let asOfExclusive: Date;
    let compareExclusive: Date | undefined;
    try {
      asOfExclusive = buildHalfOpenDateRange(date, date).endExclusive;
      if (compareDate !== null) {
        compareExclusive = buildHalfOpenDateRange(compareDate, compareDate).endExclusive;
      }
    } catch {
      return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
    }

    await connect();

    // Both dates use the same remaining FIFO layers. Accumulate each cutoff
    // independently so comparisons also work in reverse chronological order.
    const latest = compareExclusive && compareExclusive > asOfExclusive
      ? compareExclusive : asOfExclusive;
    // Preserve the previous layer-by-layer addition order. MongoDB's compensated
    // $sum can move weighted rates across a half-paise rounding boundary.
    const before = (end: Date, field: string | { $multiply: string[] }) => ({
      $push: end === latest ? field : { $cond: [{ $lt: ["$date", end] }, field, 0] },
    });
    const sum = (input: string) => ({
      $reduce: { input, initialValue: 0, in: { $add: ["$$value", "$$this"] } },
    });
    const layerValue = { $multiply: ["$qtyRemaining", "$rate"] };
    const rows = await StockLayer.aggregate<ValuationRow>([
      { $match: { email, date: { $lt: latest }, qtyRemaining: { $gt: 0 } } },
      {
        $group: {
          _id: { product: "$productName", unit: "$unit" },
          quantities: before(asOfExclusive, "$qtyRemaining"),
          values: before(asOfExclusive, layerValue),
          ...(compareExclusive && {
            comparisonQuantities: before(compareExclusive, "$qtyRemaining"),
            comparisonValues: before(compareExclusive, layerValue),
          }),
        },
      },
      {
        $project: {
          quantity: sum("$quantities"),
          totalValue: sum("$values"),
          ...(compareExclusive && {
            comparisonQty: sum("$comparisonQuantities"),
            comparisonValue: sum("$comparisonValues"),
          }),
        },
      },
    ]).option({ batchSize: 2000 });

    return NextResponse.json({
      ...snapshot(rows, date),
      ...(compareDate && { comparison: snapshot(rows, compareDate, true) }),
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
