import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { CACHE_KEYS, CACHE_TTL, getOrSetCache, invalidateCache } from "@/src/lib/cache/redis";
import { withTelemetry } from "@/src/utils/withTelemetry";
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

import { calculateCompositeStock } from "@/src/utils/compositeStock";
import { calculateFIFO, FIFOBreakup, FIFOUpdate } from "@/src/utils/fifo";
import { generateVoucherNo } from "@/src/utils/voucher";
import { computeGST } from "@/src/utils/gst";
import { mulMoney, roundMoney } from "@/src/utils/money";

export const POST = withTelemetry(async function POST(req: NextRequest) {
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
    const soldQty = Number(product.quantity);
    const rate = Number(product.rate);
    const amount = mulMoney(soldQty, rate);

    const voucherNo = await generateVoucherNo({
      email,
      series: "SAL",
      date: txDate,
      session,
    });

    const [{ data: company }, dbProduct] = await Promise.all([
      getOrSetCache(
        CACHE_KEYS.companyProfile(email),
        CACHE_TTL.companyProfile,
        async () => (await CompanyProfile.findOne({ email }).lean()) ?? null
      ),
      Products.findOne(
        { email, name: product.name, unit: product.unit },
        null,
        { session }
      ).lean(),
    ]);

    if (!dbProduct) {
      await session.abortTransaction();
      return NextResponse.json({ error: "PRODUCT_NOT_FOUND" }, { status: 404 });
    }

    if (dbProduct.productType === "composite") {
      const maxQty = await calculateCompositeStock(dbProduct, session);
      if (soldQty > maxQty) {
        await session.abortTransaction();
        return NextResponse.json(
          { error: "INSUFFICIENT_INGREDIENT_STOCK" },
          { status: 409 }
        );
      }
    }

    let cogsTotal = 0;
    let fifoBreakup: (FIFOBreakup & { parentIngredient?: string })[] = [];
    let bulkUpdates: FIFOUpdate[] = [];

    if (dbProduct.productType === "composite") {
      for (const item of dbProduct.recipe) {
        const neededQty = soldQty * item.qtyRequired;

        const layers = await StockLayer.find(
          {
            email,
            productName: item.productName,
            unit: item.unit,
            qtyRemaining: { $gt: 0 },
          },
          null,
          { session }
        ).sort({ date: 1 });

        const fifo = calculateFIFO(layers, neededQty);
        cogsTotal += fifo.cogs;

        fifoBreakup.push(
          ...fifo.breakup.map((b) => ({
            ...b,
            parentIngredient: item.productName,
          }))
        );

        bulkUpdates.push(...fifo.updates);

        await Products.updateOne(
          { _id: item.productId, email },
          {
            $inc: { quantity: -neededQty },
            $set: { lastMovedAt: txDate },
          },
          { session }
        );
      }

      await Products.updateOne(
        { email, name: product.name, unit: product.unit },
        { $set: { lastSaleAt: txDate, lastMovedAt: txDate } },
        { session }
      );
    } else {
      const layers = await StockLayer.find(
        {
          email,
          productName: product.name,
          unit: product.unit,
          qtyRemaining: { $gt: 0 },
        },
        null,
        { session }
      ).sort({ date: 1 });

      const fifo = calculateFIFO(layers, soldQty);
      cogsTotal = fifo.cogs;
      fifoBreakup = fifo.breakup;
      bulkUpdates = fifo.updates;

      await Products.updateOne(
        { email, name: product.name, unit: product.unit },
        {
          $inc: { quantity: -soldQty },
          $set: { lastSaleAt: txDate, lastMovedAt: txDate },
        },
        { session }
      );
    }

    cogsTotal = roundMoney(cogsTotal);

    if (bulkUpdates.length > 0) {
      await StockLayer.bulkWrite(bulkUpdates, { session });
    }

    await TotalStock.findOneAndUpdate(
      { email, name: product.name, unit: product.unit },
      {
        $inc: { quantity: -soldQty, price: -cogsTotal },
        $set: { updatedAt: txDate },
      },
      { session }
    );

    const gst = computeGST({
      amount,
      rate: meta?.gstRate || 0,
      companyState: company?.state,
      companyGSTIN: company?.gstin,
      partyState: party?.state,
      partyGSTIN: party?.taxId,
    });

    await Stock.create(
      [
        {
          email,
          name: product.name,
          unit: product.unit,
          quantity: soldQty,
          price: rate,
          date: txDate,
          entryNo: voucherNo,
          voucher: "Sale",
        },
      ],
      { session }
    );

    await LedgerEntry.create(
      [
        {
          email,
          date: txDate,
          voucherType: "Sale",
          voucherNo,
          idempotencyKey,
          partyName: party?.name || "Cash",
          partyType: "Customer",
          itemName: product.name,
          unit: product.unit,
          debitQty: 0,
          creditQty: soldQty,
          rate,
          amount,
          costAmount: cogsTotal,
          fifoBreakup,
          narration: meta?.notes || "",
        },
      ],
      { session }
    );

    await Document.create(
      [
        {
          email,
          type: "Invoice",
          voucherNo,
          date: txDate,
          party: {
            type: "Customer",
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
            quantity: soldQty,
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
          sourceVoucher: "Sale",
        },
      ],
      { session }
    );

    if (party?.name && party.name !== "Cash") {
      const isImmediate = party.paymentTerms === "IMMEDIATE";
      const receivableDelta = isImmediate ? 0 : gst.total;

      await Party.findOneAndUpdate(
        { email, name: party.name },
        {
          $setOnInsert: {
            email,
            name: party.name,
            type: "Customer",
            category: party.category || "Individual",
            gstin: party.taxId,
            state: party.state,
            address: party.address,
            paymentTerms: party.paymentTerms,
          },
          $inc: {
            totalSales: gst.total,
            ...(isImmediate ? { totalReceived: gst.total } : {}),
            outstandingBalance: receivableDelta,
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
              type: "RECEIVE",
              amount: gst.total,
              date: txDate,
              notes: "Immediate settlement against Sale",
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
      return NextResponse.json(
        { error: "Duplicate transaction detected" },
        { status: 409 }
      );
    }
    const message = err instanceof Error ? err.message : "Sale failed";
    console.error("Sale error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    session.endSession();
  }
});

export const GET = withTelemetry(async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const stocks = await Stock.find({ email, voucher: "Sale" })
      .sort({ date: -1, createdAt: -1 })
      .limit(200)
      .lean();

    return NextResponse.json(stocks);
  } catch (error) {
    console.error("SellStock GET error:", error);
    return NextResponse.json({ error: "Failed to fetch sales" }, { status: 500 });
  }
});
