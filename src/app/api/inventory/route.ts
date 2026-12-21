import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache } from "@/src/lib/cache/redis";
import { Products } from "@/src/models/ProductModel";
import { calculateCompositeStockFromMap } from "@/src/utils/compositeStock";
import { roundMoney } from "@/src/utils/money";
import { NextRequest, NextResponse } from "next/server";

const DAY = 86400000;

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { data: payload, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.inventory(email),
      CACHE_TTL.inventory,
      async () => {
        await connect();

        const products = await Products.find(
          { email },
          { name: 1, unit: 1, productType: 1, quantity: 1, sellingPrice: 1, lastSaleAt: 1, recipe: 1 }
        ).lean();

        const qtyMap = new Map<string, number>();
        for (const p of products) {
          qtyMap.set(String(p._id), p.quantity ?? 0);
        }

        const now = Date.now();
        let totalStockValue = 0;
        let totalQuantity = 0;
        let slowValue = 0;

        const breakdown = [];

        for (const p of products) {
          const quantity =
            p.productType === "composite"
              ? calculateCompositeStockFromMap(p, qtyMap)
              : p.quantity ?? 0;

          const stockValue = roundMoney(quantity * (p.sellingPrice ?? 0));

          totalQuantity += quantity;
          totalStockValue += stockValue;

          let daysSinceLastSale: number | null = null;
          let category: "fast" | "warming" | "slow" | "dead" | "never-sold" = "never-sold";

          if (p.lastSaleAt) {
            daysSinceLastSale = Math.floor((now - new Date(p.lastSaleAt).getTime()) / DAY);

            if (daysSinceLastSale <= 7) category = "fast";
            else if (daysSinceLastSale <= 14) category = "warming";
            else if (daysSinceLastSale <= 30) {
              category = "slow";
              slowValue += stockValue;
            } else {
              category = "dead";
              slowValue += stockValue;
            }
          } else {
            slowValue += stockValue;
          }

          breakdown.push({
            product: p.name,
            unit: p.unit,
            quantity,
            price: p.sellingPrice ?? 0,
            stockValue,
            daysSinceLastSale,
            category,
            productType: p.productType,
          });
        }

        const slowStockPct =
          totalStockValue > 0 ? Math.round((slowValue / totalStockValue) * 100) : 0;

        return {
          summary: {
            productCount: breakdown.length,
            totalQuantity,
            totalStockValue: roundMoney(totalStockValue),
            slowStockPct,
          },
          breakdown,
        };
      }
    );

    return NextResponse.json(payload, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err) {
    console.error("Inventory API error:", err);
    return NextResponse.json({ error: "Failed to load inventory" }, { status: 500 });
  }
}
