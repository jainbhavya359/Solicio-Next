import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";

const DAYS_THRESHOLD = 30;

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    await connect();

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - DAYS_THRESHOLD);

    const [stock, movements] = await Promise.all([
      TotalStock.find({ email, quantity: { $gt: 0 } })
        .select("name unit quantity")
        .lean(),
      LedgerEntry.aggregate<{
        _id: { name: string; unit: string };
        lastMovedAt: Date;
      }>([
        {
          $match: {
            email,
            isReversal: false,
            voucherType: {
              $in: ["Purchase", "Sale", "PurchaseReturn", "SaleReturn"],
            },
          },
        },
        {
          $group: {
            _id: { name: "$itemName", unit: "$unit" },
            lastMovedAt: { $max: "$date" },
          },
        },
      ]),
    ]);

    const movementMap = new Map<string, Date>();
    for (const m of movements) {
      movementMap.set(`${m._id.name}|${m._id.unit}`, m.lastMovedAt);
    }

    const slowMoving = [];
    for (const s of stock) {
      const key = `${s.name}|${s.unit}`;
      const lastMovedAt = movementMap.get(key) || null;

      if (!lastMovedAt || lastMovedAt < cutoffDate) {
        const daysSinceMovement = lastMovedAt
          ? Math.floor(
              (Date.now() - new Date(lastMovedAt).getTime()) /
                (1000 * 60 * 60 * 24)
            )
          : null;

        slowMoving.push({
          product: s.name,
          unit: s.unit,
          quantity: s.quantity,
          lastMovedAt,
          daysSinceMovement,
        });
      }
    }

    return NextResponse.json({
      count: slowMoving.length,
      products: slowMoving,
    });
  } catch (err) {
    console.error("Slow moving stock error:", err);
    return NextResponse.json(
      { error: "Failed to load slow-moving stock" },
      { status: 500 }
    );
  }
}
