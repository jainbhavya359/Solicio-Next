import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { Party } from "@/src/models/PartyModel";
import { resolveStateByCode, resolveStateCode } from "@/src/utils/gstCodes";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function _POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const authResult = await requireAuthenticatedBusiness(payload?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { name, type } = payload;
    if (!name || !type) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    await connect();

    const existing = await Party.findOne({ email, name }).lean();
    if (existing) {
      return NextResponse.json(
        { error: "Party with this name already exists" },
        { status: 409 }
      );
    }

    const resolvedStateCode = resolveStateCode({
      stateCode: payload.stateCode,
      gstin: payload.gstin,
      stateName: payload.state,
    });
    const resolvedStateName = resolvedStateCode
      ? resolveStateByCode(resolvedStateCode)?.name || payload.state
      : payload.state;

    const party = await Party.create({
      email,
      name,
      legalName: payload.legalName || name,
      type,
      category: payload.category || "Individual",
      buyerType: payload.buyerType || (payload.gstin ? "B2B" : "B2C"),
      contactPerson: payload.contactPerson,
      phone: payload.phone,
      emailAddress: payload.emailAddress,
      gstin: payload.gstin ? String(payload.gstin).trim().toUpperCase() : undefined,
      pan: payload.pan ? String(payload.pan).trim().toUpperCase() : undefined,
      address: payload.address,
      addressLine2: payload.addressLine2,
      city: payload.city,
      state: resolvedStateName,
      stateCode: resolvedStateCode || undefined,
      placeOfSupply: payload.placeOfSupply || resolvedStateCode || undefined,
      countryCode: payload.countryCode || "IN",
      pincode: payload.pincode,
      paymentTerms: payload.paymentTerms,
      creditLimit: payload.creditLimit,
    });

    await invalidateCache(CACHE_KEYS.parties(email));

    return NextResponse.json({ success: true, party });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create party";
    console.error("Create Party Error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const search = searchParams.get("search")?.trim();

    if (search) {
      await connect();
      const safeSearch = escapeRegex(search);
      const parties = await Party.find({
        email,
        $or: [
          { name: { $regex: safeSearch, $options: "i" } },
          { gstin: { $regex: safeSearch, $options: "i" } },
          { type: { $regex: safeSearch, $options: "i" } },
        ],
      })
        .sort({ updatedAt: -1 })
        .lean();
      return NextResponse.json(parties, {
        headers: cacheHeaders("BYPASS", "search-query"),
      });
    }

    const { data: parties, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.parties(email),
      CACHE_TTL.parties,
      async () => {
        await connect();
        return Party.find({ email }).sort({ updatedAt: -1 }).lean();
      }
    );

    return NextResponse.json(parties, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (error) {
    console.error("Fetch Parties Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch parties" },
      { status: 500 }
    );
  }
}

async function _PUT(req: NextRequest) {
  try {
    const payload = await req.json();
    const authResult = await requireAuthenticatedBusiness(payload?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const { _id } = payload;
    if (!_id) {
      return NextResponse.json(
        { error: "Party ID required" },
        { status: 400 }
      );
    }

    // Allowlist profile fields; never allow overwriting financial aggregates via PUT
    const allowedFields = [
      "name",
      "legalName",
      "type",
      "category",
      "buyerType",
      "contactPerson",
      "phone",
      "emailAddress",
      "gstin",
      "pan",
      "address",
      "addressLine2",
      "city",
      "state",
      "stateCode",
      "placeOfSupply",
      "countryCode",
      "pincode",
      "paymentTerms",
      "creditLimit",
    ] as const;

    const updates: Record<string, unknown> = {};
    for (const field of allowedFields) {
      if (payload[field] !== undefined) {
        updates[field] = payload[field];
      }
    }

    await connect();

    const party = await Party.findOneAndUpdate(
      { _id, email },
      { $set: updates },
      { returnDocument: "after" }
    );

    if (!party) {
      return NextResponse.json({ error: "Party not found" }, { status: 404 });
    }

    await invalidateCache(CACHE_KEYS.parties(email));

    return NextResponse.json({ success: true, party });
  } catch (error) {
    console.error("Update Party Error:", error);
    return NextResponse.json(
      { error: "Failed to update party" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/parties" });
export const GET = withTraceDock(_GET, { route: "/api/parties" });
export const PUT = withTraceDock(_PUT, { route: "/api/parties" });
