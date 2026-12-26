import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import License from "@/src/models/LicensesModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { NextRequest, NextResponse } from "next/server";

async function _POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;

    if (!body?.licenseName) {
      return NextResponse.json(
        { error: "licenseName is required" },
        { status: 400 }
      );
    }

    await connect();

    const license = await License.create({
      email: authResult.email,
      licenseName: body.licenseName,
      licenseCategory: body.licenseCategory,
      issuingAuthority: body.issuingAuthority,
      licenseNumber: body.licenseNumber,
      issueDate: body.issueDate,
      expiryDate: body.expiryDate,
      renewalRequired: body.renewalRequired,
      renewalFrequency: body.renewalFrequency,
      remarks: body.remarks,
    });

    await invalidateCache(CACHE_KEYS.licenses(authResult.email));

    return NextResponse.json({
      success: true,
      license,
    });
  } catch (error) {
    console.error("Create license error:", error);
    return NextResponse.json(
      { error: "Failed to create license" },
      { status: 500 }
    );
  }
}

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    const email = authResult.email;
    const { data: licenses, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.licenses(email),
      CACHE_TTL.licenses,
      async () => {
        await connect();
        return License.find({ email }).sort({ expiryDate: 1 }).lean();
      }
    );

    return NextResponse.json(licenses, {
      headers: cacheHeaders(cacheStatus, cacheReason),
    });
  } catch (error) {
    console.error("Get licenses error:", error);
    return NextResponse.json(
      { error: "Failed to fetch licenses" },
      { status: 500 }
    );
  }
}

async function _DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const claimedEmail = searchParams.get("email");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    if (!id) {
      return NextResponse.json(
        { error: "License ID is required" },
        { status: 400 }
      );
    }

    await connect();

    const deleted = await License.findOneAndDelete({
      _id: id,
      email: authResult.email,
    });

    if (!deleted) {
      return NextResponse.json(
        { error: "License not found" },
        { status: 404 }
      );
    }

    await invalidateCache(CACHE_KEYS.licenses(authResult.email));

    return NextResponse.json({
      success: true,
      message: "License deleted successfully",
    });
  } catch (error) {
    console.error("Delete license error:", error);
    return NextResponse.json(
      { error: "Failed to delete license" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/licenses" });
export const GET = withTraceDock(_GET, { route: "/api/licenses" });
export const DELETE = withTraceDock(_DELETE, { route: "/api/licenses" });
