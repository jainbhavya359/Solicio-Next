import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { Products } from "@/src/models/ProductModel";
import { calculateCompositeStockFromMap } from "@/src/utils/compositeStock";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { computeProfitLossSummary } from "@/src/utils/profitLoss";
import { roundMoney } from "@/src/utils/money";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const from = searchParams.get("from");
    const to = searchParams.get("to");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!from || !to) {
      return NextResponse.json(
        { error: "Missing required parameters: from and to are required" },
        { status: 400 }
      );
    }

    const { startInclusive, endExclusive } = buildHalfOpenDateRange(from, to);

    await connect();

    const [periodEntries, postPeriodCogsRows, closingLayersAgg, currentProducts] =
      await Promise.all([
        LedgerEntry.find({
          email,
          date: { $gte: startInclusive, $lt: endExclusive },
        })
          .sort({ date: 1 })
          .lean(),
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
              _id: { voucherType: "$voucherType", isReversal: "$isReversal" },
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
        Products.find({ email }).lean(),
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

    const salesEntries = [];
    const purchasesEntries = [];
    const expensesEntries = [];

    for (const entry of periodEntries) {
      const amt = Number(entry.amount || 0);
      const cost = Number(entry.costAmount || 0);
      const isRev = Boolean(entry.isReversal);

      switch (entry.voucherType) {
        case "Sale":
          totals.sales += amt;
          totals.cogsSales += cost;
          if (!isRev) salesEntries.push(entry);
          break;
        case "SaleReturn":
          totals.salesReturns += isRev ? -amt : amt;
          totals.cogsReturns += isRev ? -cost : cost;
          break;
        case "Purchase":
          totals.purchases += amt;
          if (!isRev) purchasesEntries.push(entry);
          break;
        case "PurchaseReturn":
          totals.purchaseReturns += isRev ? -amt : amt;
          break;
        case "Expense":
          totals.expenses += amt;
          expensesEntries.push(entry);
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

    const closingLayerCurrentValue = Number(closingLayersAgg[0]?.totalValue || 0);
    const closingStockRaw = closingLayerCurrentValue + postPeriodNetCogs;
    const summary = computeProfitLossSummary(totals, closingStockRaw);

    const qtyById = new Map<string, number>();
    for (const p of currentProducts) {
      qtyById.set(String(p._id), Number(p.quantity || 0));
    }

    const inventoryBreakdown = currentProducts.map((p) => {
      const qty =
        p.productType === "composite"
          ? calculateCompositeStockFromMap(p, qtyById)
          : Number(p.quantity || 0);

      return {
        name: p.name,
        unit: p.unit,
        quantity: qty,
        rate: p.sellingPrice || 0,
        value: roundMoney(qty * (p.purchasePrice || 0)),
      };
    });

    return NextResponse.json({
      period: { from, to },
      summary: {
        ...summary,
        netMargin:
          summary.sales > 0
            ? Number(((summary.netProfit / summary.sales) * 100).toFixed(2))
            : 0,
      },
      details: {
        sales: salesEntries,
        purchases: purchasesEntries,
        expenses: expensesEntries,
        inventory: inventoryBreakdown,
      },
    });
  } catch (error) {
    console.error("Financial report generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate financial report" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/financial-report" });
