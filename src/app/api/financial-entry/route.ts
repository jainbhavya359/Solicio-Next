import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { bumpLedgerCacheVersion } from "@/src/lib/cache/redis";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { EntryCounter } from "@/src/models/EntryCounterModel";
import { Document } from "@/src/models/DocumentModel";
import { roundMoney } from "@/src/utils/money";
import mongoose from "mongoose";

async function _POST(req: NextRequest) {
  await connect();
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const { date, voucherType, amount, narration = "" } = body;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const numericAmount = Number(amount);
    if (!voucherType || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json(
        { error: "Missing required fields or invalid amount" },
        { status: 400 }
      );
    }

    if (!["Expense", "TaxPayment", "StockWriteOff"].includes(voucherType)) {
      return NextResponse.json(
        { error: "Invalid financial voucher type" },
        { status: 400 }
      );
    }

    const safeAmount = roundMoney(numericAmount);
    const txDate = date ? new Date(date) : new Date();
    const dateKey = txDate.toISOString().slice(0, 10).replace(/-/g, "");

    let prefix = "EXP";
    if (voucherType === "TaxPayment") prefix = "TAX";
    if (voucherType === "StockWriteOff") prefix = "WRO";

    session.startTransaction();

    const counter = await EntryCounter.findOneAndUpdate(
      { email, series: voucherType, dateKey },
      { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true, session }
    );

    const voucherNo = `${prefix}-${dateKey}-${String(counter.seq).padStart(3, "0")}`;

    const [entry] = await LedgerEntry.create(
      [
        {
          email,
          date: txDate,
          voucherType,
          voucherNo,
          itemName: voucherType,
          unit: "N/A",
          debitQty: 0,
          creditQty: 0,
          rate: safeAmount,
          amount: safeAmount,
          costAmount: 0,
          narration,
        },
      ],
      { session }
    );

    const [doc] = await Document.create(
      [
        {
          email,
          type: "Bill",
          voucherNo,
          date: txDate,
          party: {
            type: "Customer",
            category: "Individual",
            name: "Cash",
          },
          item: {
            name: "Financial Entry",
            unit: "N/A",
            quantity: 1,
            rate: safeAmount,
            amount: safeAmount,
            gstRate: 0,
          },
          subtotal: safeAmount,
          tax: 0,
          total: safeAmount,
          sourceVoucher: voucherType,
        },
      ],
      { session }
    );

    await session.commitTransaction();
    await bumpLedgerCacheVersion(email);
    return NextResponse.json({ success: true, entry, doc });
  } catch (err: unknown) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    console.error("FINANCIAL ENTRY POST ERROR:", err);
    return NextResponse.json(
      { error: "Financial entry failed" },
      { status: 500 }
    );
  } finally {
    session.endSession();
  }
}

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const type = searchParams.get("type");
    await connect();

    const query: Record<string, unknown> = { email };
    if (type) {
      query.voucherType = type;
    } else {
      query.voucherType = { $in: ["Expense", "TaxPayment", "StockWriteOff"] };
    }

    const entries = await LedgerEntry.find(query)
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json(entries);
  } catch (err) {
    console.error("Financial entry GET error:", err);
    return NextResponse.json({ error: "Failed to fetch entries" }, { status: 500 });
  }
}

async function _DELETE() {
  return NextResponse.json(
    { error: "Posted ledger entries are immutable. Use reversal instead." },
    { status: 405 }
  );
}

export const POST = withTraceDock(_POST, { route: "/api/financial-entry" });
export const GET = withTraceDock(_GET, { route: "/api/financial-entry" });
export const DELETE = withTraceDock(_DELETE, { route: "/api/financial-entry" });
