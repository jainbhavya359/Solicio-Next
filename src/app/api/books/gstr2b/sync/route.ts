import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { Gstr2bSnapshot } from "@/src/models/Gstr2bSnapshotModel";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { buildBooksSummary, type BookDocumentInput } from "@/src/utils/books";
import { buildSampleGstr2b } from "@/src/utils/gstr2b";
import { isValidPeriod, loadReconciledGstr2b } from "@/src/lib/services/gstr2b";

export const dynamic = "force-dynamic";

/**
 * One-click GSTR-2B Sync adapter endpoint.
 *
 * In Sandbox mode (`EINVOICE_PROVIDER=sandbox`, the default), simulates pulling
 * GSTR-2B from a GSP API (including a sample Credit Note + Ineligible ITC bill)
 * and persists the snapshot in MongoDB. When switched to live GSP mode, wire the
 * taxpayer's OTP-based read-only GSP token here (never store GST Portal passwords).
 */
async function _POST(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const period = String(body?.period || "").trim();
    if (!isValidPeriod(period)) {
      return NextResponse.json(
        { error: "Valid period (YYYY-MM) is required" },
        { status: 400 }
      );
    }

    const providerMode = (process.env.EINVOICE_PROVIDER || "sandbox")
      .trim()
      .toLowerCase();
    if (providerMode === "gsp") {
      return NextResponse.json(
        {
          error:
            "Live GSP GSTR-2B sync is not configured yet. Connect a GSP account with taxpayer OTP flow, or upload your GSTR-2B JSON/CSV file instead.",
        },
        { status: 501 }
      );
    }

    const [y, m] = period.split("-").map(Number);
    const from = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
    const to = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
    const { startInclusive, endExclusive } = buildHalfOpenDateRange(from, to);

    await connect();
    const docs = await Document.find({
      email,
      type: "Bill",
      sourceVoucher: "Purchase",
      date: { $gte: startInclusive, $lt: endExclusive },
    }).lean();

    const { purchaseRegister } = buildBooksSummary({
      purchaseDocs: docs as unknown as BookDocumentInput[],
      salesDocs: [],
    });

    const syncedInvoices = buildSampleGstr2b(purchaseRegister);
    // Include a realistic supplier Credit Note & an ineligible-ITC invoice to showcase all checks
    syncedInvoices.push(
      {
        supplierGstin: "27AABCU9603R1ZN",
        invoiceNo: `CRN-${period.replace("-", "")}-01`,
        invoiceDate: to,
        docType: "CRN",
        pos: "27",
        reverseCharge: "N",
        itcAvailable: "Y",
        taxableValue: -2000,
        cgst: 0,
        sgst: 0,
        igst: -360,
        cess: 0,
        totalTax: -360,
        invoiceTotal: -2360,
      },
      {
        supplierGstin: "29AABCU9603R1ZJ",
        invoiceNo: `INELIG-${period.replace("-", "")}-01`,
        invoiceDate: to,
        docType: "INV",
        pos: "29",
        reverseCharge: "N",
        itcAvailable: "N",
        taxableValue: 5000,
        cgst: 450,
        sgst: 450,
        igst: 0,
        cess: 0,
        totalTax: 900,
        invoiceTotal: 5900,
      }
    );

    await Gstr2bSnapshot.findOneAndUpdate(
      { email, period },
      {
        $set: {
          sourceLabel: `Sandbox GSP Sync (${period})`,
          mode: "GSP_SYNC",
          importedAt: new Date(),
          portalInvoices: syncedInvoices,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    const payload = await loadReconciledGstr2b({ email, period, page: 1, limit: 50 });
    return NextResponse.json({ ...payload, syncedMode: "SANDBOX_SIMULATED" });
  } catch (err) {
    console.error("GSTR-2B sync error:", err);
    return NextResponse.json(
      { error: "Failed to sync GSTR-2B" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/books/gstr2b/sync" });
