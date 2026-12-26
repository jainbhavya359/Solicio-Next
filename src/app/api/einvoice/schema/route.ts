import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { buildEInvoiceSchemaV11, type DocumentForEInvoice } from "@/src/lib/gst/eInvoiceSchema";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const voucherNo = searchParams.get("voucherNo");
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;

    if (!voucherNo) {
      return NextResponse.json({ error: "Missing voucherNo query param" }, { status: 400 });
    }

    await connect();
    const doc = await Document.findOne({ email: authResult.email, voucherNo }).lean();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const result = buildEInvoiceSchemaV11(doc as unknown as DocumentForEInvoice);

    return NextResponse.json({
      voucherNo: doc.voucherNo,
      valid: result.valid,
      financialYear: result.financialYear,
      issues: result.issues,
      schema: result.payload,
      eInvoice: doc.eInvoice || null,
    });
  } catch (err) {
    console.error("e-Invoice schema error:", err);
    return NextResponse.json({ error: "Failed to build e-Invoice schema" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/einvoice/schema" });
