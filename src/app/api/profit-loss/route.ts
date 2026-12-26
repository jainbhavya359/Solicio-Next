import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { computeProfitLossSummary } from "@/src/utils/profitLoss";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    if (!from || !to) {
      return NextResponse.json({ error: "Missing from/to params" }, { status: 400 });
    }

    const { startInclusive, endExclusive } = buildHalfOpenDateRange(from, to);

    await connect();

    const [periodRows, postPeriodCogsRows, closingLayersAgg] = await Promise.all([
      LedgerEntry.aggregate([
        {
          $match: {
            email,
            date: { $gte: startInclusive, $lt: endExclusive },
          },
        },
        {
          $group: {
            _id: {
              voucherType: "$voucherType",
              isReversal: "$isReversal",
            },
            amount: { $sum: { $ifNull: ["$amount", 0] } },
            costAmount: { $sum: { $ifNull: ["$costAmount", 0] } },
          },
        },
      ]),
      // Sales/SaleReturns after `endExclusive` whose stock layers were created before `endExclusive`
      LedgerEntry.aggregate([
        {
          $match: {
            email,
            voucherType: { $in: ["Sale", "SaleReturn"] },
            date: { $gte: endExclusive },
          },
        },
        {
          $group: {
            _id: {
              voucherType: "$voucherType",
              isReversal: "$isReversal",
            },
            costAmount: { $sum: { $ifNull: ["$costAmount", 0] } },
          },
        },
      ]),
      StockLayer.aggregate([
        {
          $match: {
            email,
            date: { $lt: endExclusive },
            qtyRemaining: { $gt: 0 },
          },
        },
        {
          $group: {
            _id: null,
            totalValue: { $sum: { $multiply: ["$qtyRemaining", "$rate"] } },
          },
        },
      ]),
    ]);

    const totals = {
      sales: 0,
      salesReturns: 0,
      purchases: 0,
      purchaseReturns: 0,
      cogsSales: 0,
      cogsReturns: 0,
      expenses: 0,
      taxesPaid: 0,
      inventoryWriteDowns: 0,
    };

    for (const row of periodRows) {
      const { voucherType, isReversal } = row._id as {
        voucherType: string;
        isReversal: boolean;
      };
      const amt = Number(row.amount || 0);
      const cost = Number(row.costAmount || 0);

      switch (voucherType) {
        case "Sale":
          totals.sales += amt;
          totals.cogsSales += cost;
          break;
        case "SaleReturn":
          // Reversal entries store negative amount/costAmount; standalone returns store positive
          totals.salesReturns += isReversal ? -amt : amt;
          totals.cogsReturns += isReversal ? -cost : cost;
          break;
        case "Purchase":
          totals.purchases += amt;
          break;
        case "PurchaseReturn":
          totals.purchaseReturns += isReversal ? -amt : amt;
          break;
        case "Expense":
          totals.expenses += amt;
          break;
        case "TaxPayment":
          totals.taxesPaid += amt;
          break;
        case "StockWriteOff":
          totals.inventoryWriteDowns += amt;
          break;
      }
    }

    let postPeriodNetCogs = 0;
    for (const row of postPeriodCogsRows) {
      const { voucherType, isReversal } = row._id as {
        voucherType: string;
        isReversal: boolean;
      };
      const cost = Number(row.costAmount || 0);
      if (voucherType === "Sale") {
        postPeriodNetCogs += cost;
      } else if (voucherType === "SaleReturn") {
        postPeriodNetCogs -= isReversal ? -cost : cost;
      }
    }

    const currentLayersValueBeforeEnd = Number(closingLayersAgg[0]?.totalValue || 0);
    const closingStock = Math.max(0, currentLayersValueBeforeEnd + postPeriodNetCogs);

    const summary = computeProfitLossSummary(totals, closingStock);

    return NextResponse.json({
      period: { from, to },
      summary,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to compute P&L";
    const status = message.includes("Invalid date") || message.includes("End date") ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/profit-loss" });
