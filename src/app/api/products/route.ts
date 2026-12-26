import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { Products } from "@/src/models/ProductModel";
import { calculateCompositeStockFromMap } from "@/src/utils/compositeStock";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { bumpLedgerCacheVersion, CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { normalizeUQC } from "@/src/utils/gstCodes";
import { roundMoney } from "@/src/utils/money";
import { NextRequest, NextResponse } from "next/server";

async function _GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const claimedEmail = searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    const { data: enriched, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.products(email),
      CACHE_TTL.products,
      async () => {
        await connect();

        const products = await Products.find({ email }).lean();

        const qtyById = new Map<string, number>();
        for (const p of products) {
          qtyById.set(String(p._id), Number(p.quantity || 0));
        }

        return products.map((p) => {
          const availableQty =
            p.productType === "composite"
              ? calculateCompositeStockFromMap(p, qtyById)
              : Number(p.quantity || 0);
          return {
            ...p,
            availableQty,
          };
        });
      }
    );

    return NextResponse.json(enriched, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (error) {
    console.error("Products GET error:", error);
    return NextResponse.json(
      { error: "Failed to load products" },
      { status: 500 }
    );
  }
}

async function _POST(request: NextRequest) {
  try {
    const {
      email: claimedEmail,
      name,
      unit,
      uqc,
      hsnCode,
      isService,
      cessRate,
      sellingPrice,
      gstRate,
    } = await request.json();

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!name || !unit) {
      return NextResponse.json(
        { error: "Name and unit are required" },
        { status: 400 }
      );
    }

    await connect();

    const normalizedName = String(name).trim().toLowerCase();

    const result = await Products.findOneAndUpdate(
      { email, name: normalizedName },
      {
        $setOnInsert: {
          email,
          name: normalizedName,
          unit,
          uqc: uqc ? String(uqc).trim().toUpperCase() : normalizeUQC(unit),
          hsnCode: hsnCode ? String(hsnCode).trim() : "",
          isService: Boolean(isService),
          cessRate: Number(cessRate || 0),
          quantity: 0,
          sellingPrice: roundMoney(Number(sellingPrice || 0)),
          gstRate: Number(gstRate || 0),
          purchasePrice: 0,
        },
      },
      {
        returnDocument: "after",
        upsert: true,
        includeResultMetadata: true,
      }
    );

    if (!result.lastErrorObject?.upserted) {
      const existingProduct = result.value;
      if (existingProduct && existingProduct.unit !== unit) {
        return NextResponse.json(
          {
            error: `Unit locked. Product '${normalizedName}' already exists with unit '${existingProduct.unit}'`,
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: "Product already exists" },
        { status: 409 }
      );
    }

    await Promise.all([
      invalidateCache(CACHE_KEYS.products(email), CACHE_KEYS.inventory(email)),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({
      success: true,
      message: "Product added",
      product: result.value,
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    ) {
      return NextResponse.json(
        { error: "Product already exists" },
        { status: 409 }
      );
    }

    console.error("Product create error:", error);
    return NextResponse.json(
      { error: "Failed to add product" },
      { status: 500 }
    );
  }
}

async function _PUT(request: NextRequest) {
  try {
    const {
      _id,
      email: claimedEmail,
      name,
      uqc,
      hsnCode,
      isService,
      cessRate,
      sellingPrice,
      gstRate,
    } = await request.json();

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!_id) {
      return NextResponse.json(
        { error: "Product ID is required" },
        { status: 400 }
      );
    }

    await connect();

    const updateFields: {
      sellingPrice: number;
      gstRate: number;
      cessRate?: number;
      hsnCode?: string;
      uqc?: string;
      isService?: boolean;
      name?: string;
    } = {
      sellingPrice: roundMoney(Number(sellingPrice ?? 0)),
      gstRate: Number(gstRate ?? 0),
    };

    if (typeof name === "string" && name.trim()) {
      updateFields.name = name.trim().toLowerCase();
    }
    if (hsnCode !== undefined) updateFields.hsnCode = String(hsnCode).trim();
    if (uqc !== undefined) updateFields.uqc = String(uqc).trim().toUpperCase();
    if (isService !== undefined) updateFields.isService = Boolean(isService);
    if (cessRate !== undefined) updateFields.cessRate = Number(cessRate || 0);

    const updatedProduct = await Products.findOneAndUpdate(
      { _id, email },
      { $set: updateFields },
      { returnDocument: "after" }
    );

    if (!updatedProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await Promise.all([
      invalidateCache(CACHE_KEYS.products(email), CACHE_KEYS.inventory(email)),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({
      success: true,
      message: "Product updated",
      product: updatedProduct,
    });
  } catch (error) {
    console.error("Product update error:", error);
    return NextResponse.json(
      { error: "Failed to update product" },
      { status: 500 }
    );
  }
}

async function _DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const claimedEmail = searchParams.get("email");
    const name = searchParams.get("name");
    const unit = searchParams.get("unit");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!name || !unit) {
      return NextResponse.json(
        { error: "Name and unit are required" },
        { status: 400 }
      );
    }

    await connect();

    const normalizedName = name.trim().toLowerCase();

    const product = await Products.findOne({ email, name: normalizedName, unit });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (product.quantity > 0) {
      return NextResponse.json(
        { error: "Only products with zero quantity can be removed" },
        { status: 400 }
      );
    }

    const dependency = await Products.findOne({
      email,
      "recipe.productId": product._id,
    }).lean();

    if (dependency) {
      return NextResponse.json(
        {
          error: `Cannot delete. Product is an ingredient in composite product: ${dependency.name}`,
        },
        { status: 400 }
      );
    }

    await Products.deleteOne({ _id: product._id, email });
    await Promise.all([
      invalidateCache(CACHE_KEYS.products(email), CACHE_KEYS.inventory(email)),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({
      success: true,
      message: "Strategic asset decommissioned successfully",
    });
  } catch (error) {
    console.error("Product delete error:", error);
    return NextResponse.json(
      { error: "Failed to decommission product" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/products" });
export const POST = withTraceDock(_POST, { route: "/api/products" });
export const PUT = withTraceDock(_PUT, { route: "/api/products" });
export const DELETE = withTraceDock(_DELETE, { route: "/api/products" });
