import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import {
  buildEInvoiceSchemaV11,
  type DocumentForEInvoice,
} from "@/src/lib/gst/eInvoiceSchema";

export const dynamic = "force-dynamic";

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(
      searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const voucherNo = (searchParams.get("voucherNo") || "").trim();
    if (!voucherNo) {
      return NextResponse.json(
        { error: "voucherNo query parameter is required" },
        { status: 400 }
      );
    }

    await connect();
    const doc = await Document.findOne({ email, voucherNo }).lean();
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const eInvoice = doc.eInvoice ?? { requested: false, status: "NOT_APPLICABLE" };
    const status = eInvoice.status || "NOT_APPLICABLE";
    const providerMode = (process.env.EINVOICE_PROVIDER || "sandbox")
      .trim()
      .toLowerCase();
    const activeMode =
      eInvoice.mode ||
      (providerMode === "gsp" ? "LIVE_GSP" : "SANDBOX_SIMULATED");

    let canCancel = false;
    let cancelExpiresAt: string | null = null;
    let cancelHoursRemaining = 0;

    if (status === "GENERATED" && eInvoice.ackDt) {
      const ackMs = new Date(eInvoice.ackDt).getTime();
      if (Number.isFinite(ackMs)) {
        const expiresMs = ackMs + TWENTY_FOUR_HOURS_MS;
        cancelExpiresAt = new Date(expiresMs).toISOString();
        const remainingMs = expiresMs - Date.now();
        canCancel = remainingMs > 0;
        cancelHoursRemaining = canCancel
          ? Number((remainingMs / 3_600_000).toFixed(1))
          : 0;
      }
    }

    const isEligibleSale =
      doc.type === "Invoice" && doc.sourceVoucher === "Sale";
    let readyForGeneration = false;
    let validationIssues: ReturnType<typeof buildEInvoiceSchemaV11>["issues"] = [];

    if (isEligibleSale && status !== "GENERATED" && status !== "CANCELLED") {
      const schemaResult = buildEInvoiceSchemaV11(
        doc as unknown as DocumentForEInvoice
      );
      readyForGeneration = schemaResult.valid;
      validationIssues = schemaResult.issues;
    }

    return NextResponse.json({
      voucherNo: doc.voucherNo,
      type: doc.type,
      sourceVoucher: doc.sourceVoucher,
      status,
      mode: activeMode,
      isSimulated: activeMode === "SANDBOX_SIMULATED",
      irn: eInvoice.irn ?? null,
      ackNo: eInvoice.ackNo ?? null,
      ackDt: eInvoice.ackDt ? new Date(eInvoice.ackDt).toISOString() : null,
      cancelledAt: eInvoice.cancelledAt
        ? new Date(eInvoice.cancelledAt).toISOString()
        : null,
      cancelReason: eInvoice.cancelReason ?? null,
      cancelRemarks: eInvoice.cancelRemarks ?? null,
      canCancel,
      cancelExpiresAt,
      cancelHoursRemaining,
      readyForGeneration,
      validationIssues,
    });
  } catch (err) {
    console.error("e-Invoice status error:", err);
    return NextResponse.json(
      { error: "Failed to check e-Invoice status" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/einvoice/status" });
