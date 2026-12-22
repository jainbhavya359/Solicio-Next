import connect from "@/src/dbConfig/dbConnection";
import { Document } from "@/src/models/DocumentModel";
import { Gstr2bSnapshot } from "@/src/models/Gstr2bSnapshotModel";
import { buildHalfOpenDateRange } from "@/src/utils/dates";
import { buildBooksSummary, type BookDocumentInput } from "@/src/utils/books";
import {
  reconcilePurchaseBooksWithGstr2b,
  type Gstr2bDecisionRecord,
  type Gstr2bPortalInvoice,
} from "@/src/utils/gstr2b";

export function isValidPeriod(period: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(period);
}

/**
 * Returns [start, end] YYYY-MM-DD dates spanning `period - 1 month` through `period + 1 month`
 * so late-filed supplier invoices match across adjacent months automatically.
 */
export function buildCrossPeriodBounds(period: string): { from: string; to: string } {
  const [y, m] = period.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 2, 1));
  const end = new Date(Date.UTC(y, m + 1, 0));
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

export async function loadReconciledGstr2b(params: {
  email: string;
  period: string;
  page?: number;
  limit?: number;
  statusFilter?: string;
  query?: string;
  exportAll?: boolean;
}) {
  const { email, period } = params;
  const page = Math.max(1, Number(params.page || 1));
  const limit = Math.min(Math.max(1, Number(params.limit || 50)), 200);
  const statusFilter = (params.statusFilter || "ALL").toUpperCase();
  const q = (params.query || "").trim().toLowerCase();

  const bounds = buildCrossPeriodBounds(period);
  const { startInclusive, endExclusive } = buildHalfOpenDateRange(bounds.from, bounds.to);

  await connect();
  const [snapshot, purchaseDocsRaw] = await Promise.all([
    Gstr2bSnapshot.findOne({ email, period }).lean(),
    Document.find({
      email,
      type: "Bill",
      sourceVoucher: "Purchase",
      date: { $gte: startInclusive, $lt: endExclusive },
    })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
  ]);

  const { purchaseRegister } = buildBooksSummary({
    purchaseDocs: purchaseDocsRaw as unknown as BookDocumentInput[],
    salesDocs: [],
  });

  const targetMonthB2bCount = purchaseRegister.filter(
    (p) => p.gstr2bReadiness === "READY_TO_MATCH" && p.date.slice(0, 7) === period
  ).length;

  if (!snapshot) {
    return {
      period,
      hasSnapshot: false,
      targetMonthB2bCount,
      snapshotMeta: null,
      counts: {
        matched: 0,
        probableMatch: 0,
        mismatched: 0,
        missingIn2b: 0,
        missingInBooks: 0,
        creditDebitNotes: 0,
      },
      totals: {
        matchedItc: 0,
        atRiskItc: 0,
        unclaimedPortalItc: 0,
        ineligiblePortalItc: 0,
      },
      rows: [],
      pagination: {
        page: 1,
        limit,
        totalRows: 0,
        totalPages: 1,
      },
    };
  }

  const portalInvoices = (snapshot.portalInvoices ?? []) as Gstr2bPortalInvoice[];
  const decisions = (snapshot.decisions ?? []) as Gstr2bDecisionRecord[];

  const recon = reconcilePurchaseBooksWithGstr2b(purchaseRegister, portalInvoices, 1, {
    targetPeriod: period,
    decisions,
  });

  let filtered = recon.rows;
  if (statusFilter !== "ALL") {
    filtered = filtered.filter((r) => r.status === statusFilter);
  }
  if (q) {
    filtered = filtered.filter(
      (r) =>
        r.invoiceNo.toLowerCase().includes(q) ||
        r.supplierGstin.toLowerCase().includes(q) ||
        r.supplierName.toLowerCase().includes(q) ||
        (r.matchedBookInvoiceNo || "").toLowerCase().includes(q)
    );
  }

  const totalRows = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / limit));
  const safePage = Math.min(page, totalPages);
  const rows = params.exportAll
    ? filtered
    : filtered.slice((safePage - 1) * limit, safePage * limit);

  return {
    period,
    hasSnapshot: true,
    targetMonthB2bCount,
    snapshotMeta: {
      sourceLabel: snapshot.sourceLabel,
      mode: snapshot.mode,
      importedAt: new Date(snapshot.importedAt).toISOString(),
      portalInvoiceCount: portalInvoices.length,
    },
    counts: recon.counts,
    totals: recon.totals,
    rows,
    pagination: {
      page: safePage,
      limit,
      totalRows,
      totalPages,
    },
  };
}
