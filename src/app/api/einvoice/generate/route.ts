import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { buildEInvoiceSchemaV11, type DocumentForEInvoice } from "@/src/lib/gst/eInvoiceSchema";
import { getEInvoiceProvider } from "@/src/lib/gst/eInvoiceProvider";

async function _POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const voucherNo = typeof body?.voucherNo === "string" ? body.voucherNo.trim() : "";
    if (!voucherNo) {
      return NextResponse.json({ error: "voucherNo is required" }, { status: 400 });
    }

    await connect();
    const doc = await Document.findOne({ email, voucherNo });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (doc.type !== "Invoice" || doc.sourceVoucher !== "Sale") {
      return NextResponse.json(
        { error: "e-Invoices can only be generated for Sales Invoices." },
        { status: 400 }
      );
    }

    // Idempotency / duplicate IRN guard (mirrors NIC error 2150)
    if (doc.eInvoice?.status === "GENERATED" && doc.eInvoice?.irn) {
      return NextResponse.json(
        {
          success: true,
          duplicate: true,
          errorCode: "2150",
          message: "IRN already generated for this invoice.",
          document: doc.toObject(),
        },
        { status: 200 }
      );
    }

    if (doc.eInvoice?.status === "CANCELLED") {
      return NextResponse.json(
        {
          error: "This IRN has already been cancelled. Create a new invoice number instead.",
          errorCode: "2150",
        },
        { status: 409 }
      );
    }

    const schemaResult = buildEInvoiceSchemaV11(doc.toObject() as unknown as DocumentForEInvoice);
    if (!schemaResult.valid) {
      return NextResponse.json(
        {
          error: "Invoice failed NIC e-Invoice Schema v1.1 pre-validation.",
          issues: schemaResult.issues,
          schema: schemaResult.payload,
        },
        { status: 422 }
      );
    }

    const provider = getEInvoiceProvider();
    const irnResult = await provider.generateIrn({
      businessEmail: email,
      financialYear: schemaResult.financialYear,
      schema: schemaResult.payload,
    });

    doc.eInvoice = {
      requested: true,
      status: "GENERATED",
      mode: irnResult.mode,
      irn: irnResult.irn,
      ackNo: irnResult.ackNo,
      ackDt: new Date(irnResult.ackDt),
      signedInvoice: irnResult.signedInvoice,
      signedQrCode: irnResult.signedQrCode,
      lastError: undefined,
    };
    await doc.save();

    return NextResponse.json({
      success: true,
      mode: irnResult.mode,
      authTokenSource: irnResult.authTokenSource,
      document: doc.toObject(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to generate e-Invoice";
    console.error("e-Invoice generate error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const POST = withTraceDock(_POST, { route: "/api/einvoice/generate" });
