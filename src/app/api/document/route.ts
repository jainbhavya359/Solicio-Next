import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { Document } from "@/src/models/DocumentModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { NextRequest, NextResponse } from "next/server";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const claimedEmail = searchParams.get("email");
    const voucherNo = searchParams.get("voucherNo");

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;

    if (!voucherNo) {
      return NextResponse.json(
        { error: "Missing voucherNo param" },
        { status: 400 }
      );
    }

    await connect();

    const doc = await Document.findOne({
      email: authResult.email,
      voucherNo,
    }).lean();

    if (!doc) {
      return NextResponse.json(
        { error: "Document not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(doc);
  } catch (err) {
    console.error("Document fetch error:", err);
    return NextResponse.json(
      { error: "Failed to fetch document" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/document" });
