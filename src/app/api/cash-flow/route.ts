import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { startOfBusinessWeek } from "@/src/utils/dates";
import { roundMoney } from "@/src/utils/money";

export async function GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const startOfWeek = startOfBusinessWeek();

    const result = await LedgerEntry.aggregate<{
      _id: { voucherType: string; isReversal: boolean };
      total: number;
    }>([
      {
        $match: {
          email,
          date: { $gte: startOfWeek },
          voucherType: { $in: ["Purchase", "Sale", "PurchaseReturn", "SaleReturn"] },
        },
      },
      {
        $group: {
          _id: {
            voucherType: "$voucherType",
            isReversal: "$isReversal",
          },
          total: {
            $sum: { $ifNull: ["$amount", 0] },
          },
        },
      },
    ]);

    let purchases = 0;
    let sales = 0;

    for (const r of result) {
      const { voucherType, isReversal } = r._id;
      const amt = Number(r.total || 0);
      if (voucherType === "Purchase") purchases += amt;
      else if (voucherType === "PurchaseReturn") purchases -= isReversal ? -amt : amt;
      else if (voucherType === "Sale") sales += amt;
      else if (voucherType === "SaleReturn") sales -= isReversal ? -amt : amt;
    }

    return NextResponse.json({
      purchases: roundMoney(Math.max(0, purchases)),
      sales: roundMoney(Math.max(0, sales)),
      period: "This week",
    });
  } catch (err) {
    console.error("Cash flow API error:", err);
    return NextResponse.json({ error: "Failed to load cash flow" }, { status: 500 });
  }
}
