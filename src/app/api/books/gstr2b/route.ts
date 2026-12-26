import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { Gstr2bSnapshot } from "@/src/models/Gstr2bSnapshotModel";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { buildBooksSummary, type BookDocumentInput } from "@/src/utils/books";
import {
  buildSampleGstr2b,
  parseGstr2bCsv,
  parseGstr2bJson,
  type Gstr2bDecisionStatus,
  type Gstr2bPortalInvoice,
} from "@/src/utils/gstr2b";
import {
  buildCrossPeriodBounds,
  isValidPeriod,
  loadReconciledGstr2b,
} from "@/src/lib/services/gstr2b";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const period = (searchParams.get("period") || "").trim();
    if (!isValidPeriod(period)) {
      return NextResponse.json(
        { error: "Valid period (YYYY-MM) is required" },
        { status: 400 }
      );
    }

    const payload = await loadReconciledGstr2b({
      email,
      period,
      page: Number(searchParams.get("page") || 1),
      limit: Number(searchParams.get("limit") || 50),
      statusFilter: searchParams.get("status") || "ALL",
      query: searchParams.get("q") || "",
      exportAll: searchParams.get("export") === "true",
    });

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GSTR-2B GET error:", err);
    return NextResponse.json(
      { error: "Failed to load GSTR-2B reconciliation" },
      { status: 500 }
    );
  }
}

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

    const mode = String(body?.mode || "UPLOAD_JSON");
    let sourceLabel = String(body?.sourceLabel || "Imported GSTR-2B").trim();
    let portalInvoices: Gstr2bPortalInvoice[] = [];

    await connect();

    if (mode === "SAMPLE") {
      const bounds = buildCrossPeriodBounds(period);
      const { startInclusive, endExclusive } = buildHalfOpenDateRange(bounds.from, bounds.to);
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
      const monthRows = purchaseRegister.filter((p) => p.date.slice(0, 7) === period);
      portalInvoices = buildSampleGstr2b(monthRows);
      sourceLabel = `Simulated GSTR-2B (${portalInvoices.length} rows)`;
    } else if (mode === "UPLOAD_CSV" || mode === "PASTE_EXCEL") {
      portalInvoices = parseGstr2bCsv(String(body?.rawContent || ""));
    } else if (body?.rawJson !== undefined) {
      portalInvoices = parseGstr2bJson(body.rawJson);
    } else if (Array.isArray(body?.portalInvoices)) {
      portalInvoices = parseGstr2bJson(body.portalInvoices);
    } else {
      portalInvoices = parseGstr2bJson(JSON.parse(String(body?.rawContent || "[]")));
    }

    if (portalInvoices.length === 0) {
      return NextResponse.json(
        {
          error:
            "No valid B2B invoices or credit/debit notes found. Expected GST Portal GSTR-2B JSON (docdata.b2b / docdata.cdnr) or CSV/TSV with Supplier GSTIN and Invoice No columns.",
        },
        { status: 422 }
      );
    }

    await Gstr2bSnapshot.findOneAndUpdate(
      { email, period },
      {
        $set: {
          sourceLabel,
          mode: ["UPLOAD_JSON", "UPLOAD_CSV", "PASTE_EXCEL", "SAMPLE", "GSP_SYNC"].includes(mode)
            ? mode
            : "UPLOAD_JSON",
          importedAt: new Date(),
          portalInvoices,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    const payload = await loadReconciledGstr2b({ email, period, page: 1, limit: 50 });
    return NextResponse.json(payload);
  } catch (err) {
    console.error("GSTR-2B POST error:", err);
    return NextResponse.json(
      { error: "Failed to import GSTR-2B data. Check that the file is valid JSON or CSV." },
      { status: 400 }
    );
  }
}

const VALID_DECISIONS: Gstr2bDecisionStatus[] = ["NONE", "ACCEPTED", "HOLD_ITC", "DISPUTED"];

async function _PATCH(req: NextRequest) {
  try {
    const body = await req.json();
    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const period = String(body?.period || "").trim();
    const key = String(body?.key || "").trim();
    const status = String(body?.status || "NONE").toUpperCase() as Gstr2bDecisionStatus;
    const note = typeof body?.note === "string" ? body.note.trim().slice(0, 240) : "";

    if (!isValidPeriod(period) || !key) {
      return NextResponse.json(
        { error: "period (YYYY-MM) and row key are required" },
        { status: 400 }
      );
    }
    if (!VALID_DECISIONS.includes(status)) {
      return NextResponse.json({ error: "Invalid decision status" }, { status: 400 });
    }

    await connect();
    const snapshot = await Gstr2bSnapshot.findOne({ email, period });
    if (!snapshot) {
      return NextResponse.json({ error: "No GSTR-2B snapshot found for this period" }, { status: 404 });
    }

    const existing = Array.isArray(snapshot.decisions) ? snapshot.decisions : [];
    const idx = existing.findIndex((d: { key: string }) => d.key === key);
    if (idx >= 0) {
      existing[idx] = { key, status, note, updatedAt: new Date() };
    } else {
      existing.push({ key, status, note, updatedAt: new Date() });
    }
    snapshot.decisions = existing;
    await snapshot.save();

    return NextResponse.json({ success: true, key, status, note });
  } catch (err) {
    console.error("GSTR-2B PATCH error:", err);
    return NextResponse.json({ error: "Failed to save reconciliation decision" }, { status: 500 });
  }
}

async function _DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const period = (searchParams.get("period") || "").trim();
    if (!isValidPeriod(period)) {
      return NextResponse.json({ error: "Valid period (YYYY-MM) is required" }, { status: 400 });
    }

    await connect();
    await Gstr2bSnapshot.deleteOne({ email, period });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("GSTR-2B DELETE error:", err);
    return NextResponse.json({ error: "Failed to clear GSTR-2B snapshot" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/books/gstr2b" });
export const POST = withTraceDock(_POST, { route: "/api/books/gstr2b" });
export const PATCH = withTraceDock(_PATCH, { route: "/api/books/gstr2b" });
export const DELETE = withTraceDock(_DELETE, { route: "/api/books/gstr2b" });
