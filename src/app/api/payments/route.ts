import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, invalidateCache } from "@/src/lib/cache/redis";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { Payment } from "@/src/models/PaymentModel";
import { Party } from "@/src/models/PartyModel";
import { generateVoucherNo } from "@/src/utils/voucher";
import { roundMoney } from "@/src/utils/money";

export const dynamic = "force-dynamic";

async function _POST(req: NextRequest) {
  await connect();
  await Payment.createCollection().catch(() => {});
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const { partyName, type, amount, date, notes } = body;
    const idempotencyKey =
      req.headers.get("x-idempotency-key") || body.idempotencyKey || null;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    if (!partyName || !type || amount == null || !date) {
      return NextResponse.json({ error: "INVALID_PAYLOAD" }, { status: 400 });
    }

    if (type !== "RECEIVE" && type !== "PAY") {
      return NextResponse.json({ error: "Invalid payment type" }, { status: 400 });
    }

    const numAmount = roundMoney(Number(amount));
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than 0" },
        { status: 400 }
      );
    }

    if (idempotencyKey) {
      const existing = await Payment.findOne({ email, idempotencyKey }).lean();
      if (existing) {
        return NextResponse.json({
          success: true,
          payment: existing,
          idempotentReplay: true,
        });
      }
    }

    session.startTransaction();

    const txDate = new Date(date);

    const voucherNo = await generateVoucherNo({
      email,
      series: type === "RECEIVE" ? "REC" : "PAY",
      date: txDate,
      session,
    });

    const [payment] = await Payment.create(
      [
        {
          email,
          partyName,
          type,
          amount: numAmount,
          date: txDate,
          notes: notes || "",
          voucherNo,
          idempotencyKey,
        },
      ],
      { session }
    );

    const balanceDelta = type === "RECEIVE" ? -numAmount : numAmount;
    const updateField =
      type === "RECEIVE"
        ? { totalReceived: numAmount, outstandingBalance: balanceDelta }
        : { totalPaid: numAmount, outstandingBalance: balanceDelta };

    const updatedParty = await Party.findOneAndUpdate(
      { email, name: partyName },
      {
        $inc: updateField,
        $set: { lastTransactionDate: txDate },
      },
      { returnDocument: "after", session }
    );

    if (!updatedParty) {
      await session.abortTransaction();
      return NextResponse.json({ error: "Party not found" }, { status: 404 });
    }

    await session.commitTransaction();
    await invalidateCache(CACHE_KEYS.parties(email));
    return NextResponse.json({ success: true, payment, party: updatedParty });
  } catch (err: unknown) {
    if (session.inTransaction()) await session.abortTransaction();
    const message = err instanceof Error ? err.message : "Failed to record payment";
    console.error("Payment error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    session.endSession();
  }
}

async function _GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const partyName = searchParams.get("partyName");
    await connect();

    const query: Record<string, unknown> = { email };
    if (partyName) {
      query.partyName = partyName;
    }

    const payments = await Payment.find(query)
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json(payments);
  } catch (error) {
    console.error("Payment GET error:", error);
    return NextResponse.json(
      { error: "Failed to fetch payments" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/payments" });
export const GET = withTraceDock(_GET, { route: "/api/payments" });
