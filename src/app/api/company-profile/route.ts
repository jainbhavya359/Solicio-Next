import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { isValidGSTIN, isValidPincode, resolveStateByCode, resolveStateCode } from "@/src/utils/gstCodes";
import { normalizePrintSettings } from "@/src/utils/printSettings";
import { NextRequest, NextResponse } from "next/server";

async function _POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const authResult = await requireAuthenticatedBusiness(payload?.email);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    // Support updating ONLY printSettings directly from Settings or DocumentModal
    if (payload?.printSettingsOnly && payload?.printSettings) {
      await connect();
      const normalized = normalizePrintSettings(payload.printSettings);
      const profile = await CompanyProfile.findOneAndUpdate(
        { email },
        {
          $set: { printSettings: normalized },
          $setOnInsert: { email, name: "Business" },
        },
        { upsert: true, returnDocument: "after" }
      );
      await invalidateCache(CACHE_KEYS.companyProfile(email));
      return NextResponse.json({ success: true, profile, printSettings: normalized });
    }

    if (!payload?.name || !String(payload.name).trim()) {
      return NextResponse.json(
        { error: "Business / trade name is required" },
        { status: 400 }
      );
    }

    const gstRegistered = Boolean(payload.gstRegistered);
    const rawGstin = payload.gstin ? String(payload.gstin).trim().toUpperCase() : "";

    if (gstRegistered && rawGstin && !isValidGSTIN(rawGstin)) {
      return NextResponse.json(
        { error: "Please enter a valid 15-character GSTIN (check digits mismatch)." },
        { status: 400 }
      );
    }

    const rawPincode = payload.pincode ? String(payload.pincode).trim() : "";
    if (rawPincode && !isValidPincode(rawPincode)) {
      return NextResponse.json(
        { error: "Please enter a valid 6-digit Indian pincode." },
        { status: 400 }
      );
    }

    const resolvedStateCode = resolveStateCode({
      stateCode: payload.stateCode,
      gstin: rawGstin || undefined,
      stateName: payload.state,
    });
    const resolvedStateName = resolvedStateCode
      ? resolveStateByCode(resolvedStateCode)?.name || (payload.state ? String(payload.state).trim() : undefined)
      : payload.state
        ? String(payload.state).trim()
        : undefined;

    await connect();

    const updateDoc: Record<string, unknown> = {
      email,
      name: String(payload.name).trim(),
      legalName: payload.legalName ? String(payload.legalName).trim() : String(payload.name).trim(),
      logoUrl: payload.logoUrl ? String(payload.logoUrl).trim() : undefined,
      address: payload.address ? String(payload.address).trim() : undefined,
      addressLine2: payload.addressLine2 ? String(payload.addressLine2).trim() : undefined,
      city: payload.city ? String(payload.city).trim() : undefined,
      state: resolvedStateName,
      stateCode: resolvedStateCode || undefined,
      pincode: rawPincode || undefined,
      gstRegistered,
      gstin: gstRegistered ? rawGstin || undefined : undefined,
      eInvoiceEnabled: gstRegistered ? Boolean(payload.eInvoiceEnabled) : false,
      phone: payload.phone ? String(payload.phone).trim() : undefined,
      contactEmail: payload.contactEmail ? String(payload.contactEmail).trim() : undefined,
      authorizedSignatory: payload.authorizedSignatory
        ? String(payload.authorizedSignatory).trim()
        : undefined,
    };

    if (typeof payload.onboardingCompleted === "boolean") {
      updateDoc.onboardingCompleted = payload.onboardingCompleted;
    }

    if (payload.bankDetails && typeof payload.bankDetails === "object") {
      updateDoc.bankDetails = {
        bankName: payload.bankDetails.bankName ? String(payload.bankDetails.bankName).trim() : undefined,
        accountHolder: payload.bankDetails.accountHolder ? String(payload.bankDetails.accountHolder).trim() : undefined,
        accountNumber: payload.bankDetails.accountNumber ? String(payload.bankDetails.accountNumber).trim() : undefined,
        ifscCode: payload.bankDetails.ifscCode ? String(payload.bankDetails.ifscCode).trim().toUpperCase() : undefined,
        branch: payload.bankDetails.branch ? String(payload.bankDetails.branch).trim() : undefined,
        upiId: payload.bankDetails.upiId ? String(payload.bankDetails.upiId).trim() : undefined,
      };
    }

    if (payload.printSettings && typeof payload.printSettings === "object") {
      updateDoc.printSettings = normalizePrintSettings(payload.printSettings);
    }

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

async function _GET(req: NextRequest) {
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

export const POST = withTraceDock(_POST, { route: "/api/company-profile" });
export const GET = withTraceDock(_GET, { route: "/api/company-profile" });
