import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

import { Products } from "@/src/models/ProductModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import Stock from "@/src/models/stockModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { Document } from "@/src/models/DocumentModel";
import { CompanyProfile } from "@/src/models/CompanyProfileModel";
import { Party } from "@/src/models/PartyModel";
import { Payment } from "@/src/models/PaymentModel";

import { generateVoucherNo } from "@/src/utils/voucher";
import { computeGST } from "@/src/utils/gst";
import { mulMoney } from "@/src/utils/money";

export async function POST(req: NextRequest) {
  await connect();
  await Payment.createCollection().catch(() => {});
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const { transaction, product, party, meta } = body;
    const idempotencyKey =
      req.headers.get("x-idempotency-key") || body.idempotencyKey || null;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    if (
      !transaction?.date ||
      !product?.name ||
      !product?.unit ||
      !product?.quantity ||
      product.quantity <= 0 ||
      product.rate == null ||
      product.rate < 0
    ) {
      return NextResponse.json({ error: "INVALID_PAYLOAD" }, { status: 400 });
    }

    if (idempotencyKey) {
      const existing = await LedgerEntry.findOne(
        { email, idempotencyKey },
        { voucherNo: 1 }
      ).lean();
      if (existing) {
        return NextResponse.json({
          success: true,
          voucherNo: existing.voucherNo,
          idempotentReplay: true,
        });
      }
    }

    session.startTransaction();

    const txDate = new Date(transaction.date);
    const qty = Number(product.quantity);
    const rate = Number(product.rate);
    const amount = mulMoney(qty, rate);

    const voucherNo = await generateVoucherNo({
      email,
      series: "PUR",
      date: txDate,
      session,
    });

    await Stock.create(
      [
        {
          email,
          name: product.name,
          unit: product.unit,
          quantity: qty,
          price: rate,
          date: txDate,
          entryNo: voucherNo,
          voucher: "Purchase",
        },
      ],
      { session }
    );

    const [ledger] = await LedgerEntry.create(
      [
        {
          email,
          date: txDate,
          voucherType: "Purchase",
          voucherNo,
          idempotencyKey,
          partyName: party?.name || "Cash",
          partyType: "Supplier",
          itemName: product.name,
          unit: product.unit,
          debitQty: qty,
          creditQty: 0,
          rate,
          amount,
          narration: meta?.notes || "",
        },
      ],
      { session }
    );

    await StockLayer.create(
      [
        {
          email,
          productName: product.name,
          unit: product.unit,
          sourceLedgerId: ledger._id,
          qtyIn: qty,
          qtyRemaining: qty,
          rate,
          date: txDate,
        },
      ],
      { session }
    );

    await Products.updateOne(
      { email, name: product.name, unit: product.unit },
      { $inc: { quantity: qty }, $set: { purchasePrice: rate } },
      { session }
    );

    await TotalStock.findOneAndUpdate(
      { email, name: product.name, unit: product.unit },
      {
        $inc: { quantity: qty, price: amount },
        $set: { updatedAt: txDate },
      },
      { upsert: true, session }
    );

    const { data: company } = await getOrSetCache(
      CACHE_KEYS.companyProfile(email),
      CACHE_TTL.companyProfile,
      async () => (await CompanyProfile.findOne({ email }).lean()) ?? null
    );

    const gst = computeGST({
      amount,
      rate: meta?.gstRate || 0,
      companyState: company?.state,
      companyGSTIN: company?.gstin,
      partyState: party?.state,
      partyGSTIN: party?.taxId,
    });

    await Document.create(
      [
        {
          email,
          type: "Bill",
          voucherNo,
          date: txDate,
          party: {
            type: "Supplier",
            category: party?.category || "Individual",
            name: party?.name || "Cash",
            taxId: party?.taxId,
            address: party?.address,
            state: party?.state,
            paymentTerms: party?.paymentTerms,
          },
          company: {
            name: company?.name,
            gstin: company?.gstin,
            state: company?.state,
            address: company?.address,
            logoUrl: company?.logoUrl,
          },
          item: {
            name: product.name,
            unit: product.unit,
            quantity: qty,
            rate,
            amount,
            gstRate: meta?.gstRate || 0,
          },
          subtotal: amount,
          tax: gst.tax,
          taxBreakup:
            gst.type === "NONE"
              ? { type: "NONE" }
              : {
                  type: gst.type,
                  ...gst.breakup,
                },
          total: gst.total,
          sourceVoucher: "Purchase",
        },
      ],
      { session }
    );

    if (party?.name && party.name !== "Cash") {
      const isImmediate = party.paymentTerms === "IMMEDIATE";
      const payableDelta = isImmediate ? 0 : -gst.total;

      await Party.findOneAndUpdate(
        { email, name: party.name },
        {
          $setOnInsert: {
            email,
            name: party.name,
            type: "Supplier",
            category: party.category || "Individual",
            gstin: party.taxId,
            state: party.state,
            address: party.address,
            paymentTerms: party.paymentTerms,
          },
          $inc: {
            totalPurchases: gst.total,
            ...(isImmediate ? { totalPaid: gst.total } : {}),
            outstandingBalance: payableDelta,
          },
          $set: { lastTransactionDate: txDate },
        },
        { upsert: true, session }
      );

      if (isImmediate) {
        await Payment.create(
          [
            {
              email,
              partyName: party.name,
              type: "PAY",
              amount: gst.total,
              date: txDate,
              notes: "Immediate settlement against Purchase",
              voucherNo: `PMT-${voucherNo}`,
              sourceTransaction: voucherNo,
            },
          ],
          { session }
        );
      }
    }

    await session.commitTransaction();

    const keysToInvalidate = [
      CACHE_KEYS.products(email),
      CACHE_KEYS.inventory(email),
    ];
    if (party?.name && party.name !== "Cash") {
      keysToInvalidate.push(CACHE_KEYS.parties(email));
    }
    await invalidateCache(...keysToInvalidate);

    return NextResponse.json({ success: true, voucherNo });
  } catch (err: unknown) {
    if (session.inTransaction()) await session.abortTransaction();
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      console.warn("Duplicate key in Purchase:", err);
      return NextResponse.json(
        { error: "Duplicate transaction detected" },
        { status: 409 }
      );
    }
    console.error("Purchase error:", err);
    return NextResponse.json({ error: "Purchase failed" }, { status: 500 });
  } finally {
    session.endSession();
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const stocks = await Stock.find({ email })
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json(stocks);
  } catch (error) {
    console.error("Stock GET error:", error);
    return NextResponse.json({ error: "Failed to fetch stock history" }, { status: 500 });
  }
}
