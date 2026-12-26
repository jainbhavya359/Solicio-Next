import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { getEInvoiceProvider } from "@/src/lib/gst/eInvoiceProvider";

const CANCEL_REASONS: Record<string, string> = {
  "1": "Duplicate",
  "2": "Data entry mistake",
  "3": "Order cancelled",
  "4": "Others",
};

async function _POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const voucherNo = typeof body?.voucherNo === "string" ? body.voucherNo.trim() : "";
    const reasonCode = String(body?.reasonCode || "2");
    const remarks = String(body?.remarks || "").trim() || CANCEL_REASONS[reasonCode] || "Cancelled by seller";

    if (!voucherNo) {
      return NextResponse.json({ error: "voucherNo is required" }, { status: 400 });
    }
    if (!CANCEL_REASONS[reasonCode]) {
      return NextResponse.json({ error: "Invalid IRP cancellation reason code (1-4)." }, { status: 400 });
    }

    await connect();
    const doc = await Document.findOne({ email, voucherNo });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (doc.eInvoice?.status !== "GENERATED" || !doc.eInvoice?.irn || !doc.eInvoice?.ackDt) {
      return NextResponse.json(
        { error: "Only generated IRNs can be cancelled." },
        { status: 400 }
      );
    }

    const provider = getEInvoiceProvider();
    const result = await provider.cancelIrn({
      businessEmail: email,
      irn: doc.eInvoice.irn,
      ackDt: doc.eInvoice.ackDt,
      reasonCode,
      remarks,
    });

    doc.eInvoice.status = "CANCELLED";
    doc.eInvoice.cancelledAt = new Date(result.cancelledAt);
    doc.eInvoice.cancelReason = `${reasonCode} — ${CANCEL_REASONS[reasonCode]}`;
    doc.eInvoice.cancelRemarks = remarks;
    await doc.save();

    return NextResponse.json({
      success: true,
      mode: result.mode,
      document: doc.toObject(),
    });
  } catch (err: unknown) {
    const customErr = err as Error & { statusCode?: number; errorCode?: string };
    const status = customErr?.statusCode || 500;
    const message = customErr?.message || "Failed to cancel IRN";
    if (status >= 500) console.error("e-Invoice cancel error:", err);
    return NextResponse.json(
      { error: message, ...(customErr?.errorCode ? { errorCode: customErr.errorCode } : {}) },
      { status }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/einvoice/cancel" });
