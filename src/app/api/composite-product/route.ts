import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { Products } from "@/src/models/ProductModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { bumpLedgerCacheVersion, CACHE_KEYS, invalidateCache } from "@/src/lib/cache/redis";
import { normalizeUQC } from "@/src/utils/gstCodes";
import { roundMoney } from "@/src/utils/money";
import { NextRequest, NextResponse } from "next/server";

interface RecipeInputItem {
  productId: string;
  qtyRequired: number;
}

async function _POST(req: NextRequest) {
  try {
    const {
      email: claimedEmail,
      name,
      unit,
      uqc,
      hsnCode,
      isService,
      gstRate,
      cessRate,
      sellingPrice,
      recipe,
    } = (await req.json()) as {
      email?: string;
      name?: string;
      unit?: string;
      uqc?: string;
      hsnCode?: string;
      isService?: boolean;
      gstRate?: number;
      cessRate?: number;
      sellingPrice?: number;
      recipe?: RecipeInputItem[];
    };

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!name || !unit || !Array.isArray(recipe) || recipe.length === 0) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    for (const item of recipe) {
      if (!item.productId || !Number.isFinite(Number(item.qtyRequired)) || Number(item.qtyRequired) <= 0) {
        return NextResponse.json(
          { error: "All recipe ingredients require a valid positive qtyRequired" },
          { status: 400 }
        );
      }
    }

    await connect();

    const ingredients = await Products.find({
      _id: { $in: recipe.map((r) => r.productId) },
      email,
    }).lean();

    if (ingredients.length !== recipe.length) {
      return NextResponse.json(
        { error: "One or more ingredients not found" },
        { status: 400 }
      );
    }

    const byId = new Map(ingredients.map((i) => [String(i._id), i]));
    const finalRecipe = recipe.map((r) => {
      const p = byId.get(String(r.productId))!;
      return {
        productId: p._id,
        productName: p.name,
        unit: p.unit,
        qtyRequired: Number(r.qtyRequired),
      };
    });

    const product = await Products.create({
      email,
      name: name.trim().toLowerCase(),
      unit,
      uqc: uqc ? String(uqc).trim().toUpperCase() : normalizeUQC(unit),
      hsnCode: hsnCode ? String(hsnCode).trim() : "",
      isService: Boolean(isService),
      gstRate: Number(gstRate || 0),
      cessRate: Number(cessRate || 0),
      sellingPrice: roundMoney(Number(sellingPrice || 0)),
      productType: "composite",
      recipe: finalRecipe,
      quantity: 0,
    });

    await Promise.all([
      invalidateCache(CACHE_KEYS.products(email), CACHE_KEYS.inventory(email)),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({ success: true, product });
  } catch (err) {
    console.error("Composite product create error:", err);
    return NextResponse.json(
      { error: "Failed to create composite product" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/composite-product" });
