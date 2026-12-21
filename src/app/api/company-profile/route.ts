import connect from "@/src/dbConfig/dbConnection";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const authResult = await requireAuthenticatedBusiness(payload?.email);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!payload?.name || !String(payload.name).trim()) {
      return NextResponse.json(
        { error: "Company name is required" },
        { status: 400 }
      );
    }

    await connect();

    const updateDoc = {
      email,
      name: String(payload.name).trim(),
      logoUrl: payload.logoUrl ? String(payload.logoUrl) : undefined,
      address: payload.address ? String(payload.address) : undefined,
      city: payload.city ? String(payload.city) : undefined,
      state: payload.state ? String(payload.state) : undefined,
      pincode: payload.pincode ? String(payload.pincode) : undefined,
      gstin: payload.gstin ? String(payload.gstin).trim().toUpperCase() : undefined,
      phone: payload.phone ? String(payload.phone) : undefined,
    };

    const profile = await CompanyProfile.findOneAndUpdate(
      { email },
      { $set: updateDoc },
      { upsert: true, returnDocument: "after" }
    );

    await invalidateCache(CACHE_KEYS.companyProfile(email));

    return NextResponse.json({ success: true, profile });
  } catch (err) {
    console.error("Company profile update error:", err);
    return NextResponse.json(
      { error: "Failed to save company profile" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const claimedEmail = req.nextUrl.searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    const email = authResult.email;
    const { data: profile, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.companyProfile(email),
      CACHE_TTL.companyProfile,
      async () => {
        await connect();
        return (await CompanyProfile.findOne({ email }).lean()) ?? null;
      }
    );

    return NextResponse.json(profile, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (err) {
    console.error("Company profile GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch company profile" },
      { status: 500 }
    );
  }
}
