import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { bumpLedgerCacheVersion } from "@/src/lib/cache/redis";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { EntryCounter } from "@/src/models/EntryCounterModel";
import { VOUCHER_RULES } from "@/src/utils/voucherRules";
import { mulMoney } from "@/src/utils/money";
import mongoose from "mongoose";

async function _POST(req: NextRequest) {
  await connect();
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const {
      date,
      voucherType,
      itemName,
      unit,
      quantity,
      rate,
      narration = "",
    } = body;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    if (!voucherType || !itemName || !unit || !quantity || rate == null) {
      return NextResponse.json(
        { error: "Missing required fields" },
        { status: 400 }
      );
    }

    const rule = VOUCHER_RULES[voucherType];
    if (!rule) {
      return NextResponse.json(
        { error: "Invalid voucher type" },
        { status: 400 }
      );
    }

    session.startTransaction();

    const txDate = date ? new Date(date) : new Date();
    const dateKey = txDate.toISOString().slice(0, 10).replace(/-/g, "");

    const counter = await EntryCounter.findOneAndUpdate(
      { email, series: voucherType, dateKey },
      { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true, session }
    );

    const voucherNo = `${rule.prefix}-${dateKey}-${String(counter.seq).padStart(3, "0")}`;

    const debitQty = rule.debit ? quantity : 0;
    const creditQty = rule.credit ? quantity : 0;

    const [entry] = await LedgerEntry.create(
      [
        {
          email,
          date: txDate,
          voucherType,
          voucherNo,
          itemName,
          unit,
          debitQty,
          creditQty,
          rate,
          amount: mulMoney(quantity, rate),
          narration,
        },
      ],
      { session }
    );

    await session.commitTransaction();
    await bumpLedgerCacheVersion(email);
    return NextResponse.json({ success: true, entry });
  } catch (err: unknown) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "Duplicate voucher detected" },
        { status: 409 }
      );
    }

    console.error("Ledger POST error:", err);
    return NextResponse.json(
      { error: "Ledger entry failed" },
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

    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const limit = Math.min(Math.max(1, Number(searchParams.get("limit") || 50)), 200);

    await connect();

    const match = { email };
    const totalCount = await LedgerEntry.countDocuments(match);

    const startFromEnd = Math.max(totalCount - page * limit, 0);
    const pageSize = Math.max(0, Math.min(limit, totalCount - (page - 1) * limit));

    let runningBalance = 0;

    if (startFromEnd > 0) {
      const openingAgg = await LedgerEntry.aggregate<{ balance: number }>([
        { $match: match },
        { $sort: { date: 1, createdAt: 1 } },
        { $limit: startFromEnd },
        {
          $group: {
            _id: null,
            balance: {
              $sum: { $subtract: ["$debitQty", "$creditQty"] },
            },
          },
        },
      ]);

      runningBalance = openingAgg[0]?.balance || 0;
    }

    const rows =
      pageSize > 0
        ? await LedgerEntry.find(match)
            .sort({ date: 1, createdAt: 1 })
            .skip(startFromEnd)
            .limit(pageSize)
            .select(
              "date voucherType voucherNo itemName unit debitQty creditQty narration isReversal reversedEntryId partyName partyType amount"
            )
            .lean()
        : [];

    const computed = rows.map((r) => {
      runningBalance += r.debitQty || 0;
      runningBalance -= r.creditQty || 0;
      return { ...r, balance: runningBalance };
    });

    computed.reverse();

    return NextResponse.json({
      page,
      limit,
      hasMore: startFromEnd > 0,
      rows: computed,
    });
  } catch (err) {
    console.error("Ledger GET error:", err);
    return NextResponse.json(
      { error: "Failed to fetch ledger" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/ledger" });
export const GET = withTraceDock(_GET, { route: "/api/ledger" });
