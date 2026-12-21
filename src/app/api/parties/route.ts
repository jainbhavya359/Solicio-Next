import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Party } from "@/src/models/PartyModel";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function POST(req: NextRequest) {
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

    const party = await Party.create({
      email,
      name,
      type,
      category: payload.category || "Individual",
      contactPerson: payload.contactPerson,
      phone: payload.phone,
      emailAddress: payload.emailAddress,
      gstin: payload.gstin,
      pan: payload.pan,
      address: payload.address,
      city: payload.city,
      state: payload.state,
      pincode: payload.pincode,
      paymentTerms: payload.paymentTerms,
      creditLimit: payload.creditLimit,
    });

    return NextResponse.json({ success: true, party });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to create party";
    console.error("Create Party Error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const search = searchParams.get("search");
    await connect();

    const query: Record<string, unknown> = { email };

    if (search) {
      const safeSearch = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { gstin: { $regex: safeSearch, $options: "i" } },
        { type: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const parties = await Party.find(query).sort({ updatedAt: -1 }).lean();
    return NextResponse.json(parties);
  } catch (error) {
    console.error("Fetch Parties Error:", error);
    return NextResponse.json(
      { error: "Failed to fetch parties" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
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
      "type",
      "category",
      "contactPerson",
      "phone",
      "emailAddress",
      "gstin",
      "pan",
      "address",
      "city",
      "state",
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

    return NextResponse.json({ success: true, party });
  } catch (error) {
    console.error("Update Party Error:", error);
    return NextResponse.json(
      { error: "Failed to update party" },
      { status: 500 }
    );
  }
}
