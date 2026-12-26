import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { buildHalfOpenDateRange, formatBusinessDateYMD } from "@/src/utils/dates";
import { buildGstr1Json } from "@/src/utils/gstr1";
import type { BookDocumentInput } from "@/src/utils/books";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const now = new Date();
    const defaultFrom = formatBusinessDateYMD(
      new Date(now.getFullYear(), now.getMonth(), 1)
    );
    const from = searchParams.get("from") || defaultFrom;
    const to = searchParams.get("to") || formatBusinessDateYMD(now);
    const { startInclusive, endExclusive } = buildHalfOpenDateRange(from, to);

    await connect();
    const [profile, salesDocsRaw] = await Promise.all([
      CompanyProfile.findOne({ email }, { gstin: 1, stateCode: 1 }).lean(),
      Document.find({
        email,
        type: "Invoice",
        sourceVoucher: "Sale",
        date: { $gte: startInclusive, $lt: endExclusive },
      })
        .sort({ date: 1, voucherNo: 1 })
        .limit(1000)
        .lean(),
    ]);

    const typedProfile = profile as { gstin?: string; stateCode?: string } | null;
    const payload = buildGstr1Json({
      sellerGstin: typedProfile?.gstin,
      sellerStateCode: typedProfile?.stateCode,
      fromDate: from,
      salesDocs: salesDocsRaw as unknown as BookDocumentInput[],
    });

    const filename = `gstr1-${payload.gstin}-${payload.fp}.json`;
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    console.error("GSTR-1 export error:", err);
    return NextResponse.json(
      { error: "Failed to export GSTR-1 JSON" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/books/gstr1" });
