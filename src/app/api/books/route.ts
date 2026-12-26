import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { Payment } from "@/src/models/PaymentModel";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { buildHalfOpenDateRange, formatLocalDateYMD } from "@/src/utils/dates";
import { buildBooksSummary, type BookDocumentInput } from "@/src/utils/books";
import { addMoney, roundMoney } from "@/src/utils/money";

export const dynamic = "force-dynamic";

const BOOK_QUERY_LIMIT = 500;

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const now = new Date();
    const defaultFrom = new Date(now.getFullYear(), now.getMonth(), 1);
    const effectiveFrom = searchParams.get("from") || formatLocalDateYMD(defaultFrom);
    const effectiveTo = searchParams.get("to") || formatLocalDateYMD(now);

    const { startInclusive, endExclusive } = buildHalfOpenDateRange(effectiveFrom, effectiveTo);

    await connect();

    const [purchaseDocsRaw, salesDocsRaw, paymentsRaw, dayBookRaw] = await Promise.all([
      Document.find({
        email,
        type: "Bill",
        sourceVoucher: "Purchase",
        date: { $gte: startInclusive, $lt: endExclusive },
      })
        .sort({ date: -1, createdAt: -1 })
        .limit(BOOK_QUERY_LIMIT + 1)
        .lean(),
      Document.find({
        email,
        type: "Invoice",
        sourceVoucher: "Sale",
        date: { $gte: startInclusive, $lt: endExclusive },
      })
        .sort({ date: -1, createdAt: -1 })
        .limit(BOOK_QUERY_LIMIT + 1)
        .lean(),
      Payment.find({
        email,
        date: { $gte: startInclusive, $lt: endExclusive },
      })
        .sort({ date: -1, createdAt: -1 })
        .limit(BOOK_QUERY_LIMIT + 1)
        .lean(),
      LedgerEntry.find({
        email,
        date: { $gte: startInclusive, $lt: endExclusive },
      })
        .sort({ date: -1, createdAt: -1 })
        .limit(BOOK_QUERY_LIMIT + 1)
        .lean(),
    ]);

    const truncated = {
      purchases: purchaseDocsRaw.length > BOOK_QUERY_LIMIT,
      sales: salesDocsRaw.length > BOOK_QUERY_LIMIT,
      payments: paymentsRaw.length > BOOK_QUERY_LIMIT,
      dayBook: dayBookRaw.length > BOOK_QUERY_LIMIT,
    };

    const purchaseDocs = purchaseDocsRaw.slice(0, BOOK_QUERY_LIMIT) as unknown as BookDocumentInput[];
    const salesDocs = salesDocsRaw.slice(0, BOOK_QUERY_LIMIT) as unknown as BookDocumentInput[];
    const payments = paymentsRaw.slice(0, BOOK_QUERY_LIMIT);
    const dayBook = dayBookRaw.slice(0, BOOK_QUERY_LIMIT);

    const summary = buildBooksSummary({ purchaseDocs, salesDocs });

    let totalReceipts = 0;
    let totalPayments = 0;
    const cashBook = payments.map((p) => {
      const amount = roundMoney(Number(p.amount || 0));
      if (p.type === "RECEIVE") totalReceipts = addMoney(totalReceipts, amount);
      else totalPayments = addMoney(totalPayments, amount);

      return {
        id: String(p._id),
        voucherNo: p.voucherNo,
        date: new Date(p.date).toISOString(),
        partyName: p.partyName,
        type: p.type,
        amount,
        sourceTransaction: p.sourceTransaction || "",
        notes: p.notes || "",
      };
    });

    const dayBookRows = dayBook.map((e) => ({
      id: String(e._id),
      voucherNo: e.voucherNo,
      date: new Date(e.date).toISOString(),
      voucherType: e.voucherType,
      partyName: e.partyName || "Cash",
      itemName: e.itemName,
      unit: e.unit,
      debitQty: e.debitQty || 0,
      creditQty: e.creditQty || 0,
      rate: roundMoney(Number(e.rate || 0)),
      amount: roundMoney(Number(e.amount || 0)),
      isReversal: Boolean(e.isReversal),
      narration: e.narration || "",
    }));

    return NextResponse.json({
      meta: {
        from: effectiveFrom,
        to: effectiveTo,
        limit: BOOK_QUERY_LIMIT,
        truncated,
      },
      ...summary,
      cashBook: {
        rows: cashBook,
        totalReceipts,
        totalPayments,
        netMovement: roundMoney(totalReceipts - totalPayments),
      },
      dayBook: dayBookRows,
    });
  } catch (err) {
    console.error("Books API error:", err);
    return NextResponse.json({ error: "Failed to load business books" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/books" });
