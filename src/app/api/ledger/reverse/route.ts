import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { bumpLedgerCacheVersion, CACHE_KEYS, invalidateCache } from "@/src/lib/cache/redis";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { generateVoucherNo } from "@/src/utils/voucher";
import { Products } from "@/src/models/ProductModel";
import { Party } from "@/src/models/PartyModel";
import { Document } from "@/src/models/DocumentModel";
import { REVERSAL_VOUCHER_MAP } from "@/src/utils/voucherRules";
import { roundMoney } from "@/src/utils/money";

async function _POST(req: NextRequest) {
  await connect();
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const { ledgerId, reason = "Manual reversal" } = body;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    if (!ledgerId || !mongoose.Types.ObjectId.isValid(ledgerId)) {
      return NextResponse.json({ error: "Valid ledgerId required" }, { status: 400 });
    }

    session.startTransaction();

    const original = await LedgerEntry.findOne({ _id: ledgerId, email }).session(session);
    if (!original) {
      await session.abortTransaction();
      return NextResponse.json({ error: "Entry not found" }, { status: 404 });
    }

    if (original.isReversal) {
      await session.abortTransaction();
      return NextResponse.json(
        { error: "Reversal entries cannot be reversed" },
        { status: 400 }
      );
    }

    const reversalType = REVERSAL_VOUCHER_MAP[original.voucherType];
    if (!reversalType) {
      await session.abortTransaction();
      return NextResponse.json(
        { error: "Unsupported voucher type for reversal" },
        { status: 400 }
      );
    }

    if (original.voucherType === "Sale") {
      const linkedDoc = await Document.findOne(
        { email, voucherNo: original.voucherNo, type: "Invoice" },
        { "eInvoice.status": 1, "eInvoice.irn": 1 }
      ).session(session);

      if (linkedDoc?.eInvoice?.status === "GENERATED" && linkedDoc.eInvoice.irn) {
        await session.abortTransaction();
        return NextResponse.json(
          {
            error:
              "Cannot reverse a sale with an active registered IRN. Cancel the IRN first (within 24 hours) or issue a Credit Note (CRN).",
            errorCode: "IRN_ACTIVE",
          },
          { status: 409 }
        );
      }
    }

    if (original.voucherType === "Purchase") {
      const layer = await StockLayer.findOne({
        email,
        sourceLedgerId: original._id,
      }).session(session);

      if (!layer || layer.qtyRemaining < original.debitQty) {
        await session.abortTransaction();
        return NextResponse.json(
          { error: "Cannot reverse purchase. Stock already consumed." },
          { status: 409 }
        );
      }

      await StockLayer.updateOne(
        { _id: layer._id },
        { $inc: { qtyRemaining: -original.debitQty } },
        { session }
      );
    }

    const voucherNo = await generateVoucherNo({
      email,
      series: "REV",
      date: new Date(),
      session,
    });

    const [reversal] = await LedgerEntry.create(
      [
        {
          email,
          date: new Date(),
          voucherType: reversalType,
          voucherNo,
          partyName: original.partyName || "Cash",
          partyType: original.partyType || "Cash",
          itemName: original.itemName,
          unit: original.unit,
          debitQty: original.creditQty,
          creditQty: original.debitQty,
          rate: original.rate,
          amount: roundMoney(-original.amount),
          costAmount: roundMoney(-(original.costAmount || 0)),
          narration: `${reason} (Reversal of ${original.voucherNo})`,
          isReversal: true,
          reversedEntryId: original._id,
        },
      ],
      { session }
    );

    const qtyDelta =
      original.voucherType === "Sale" ? original.creditQty : -original.debitQty;
    const priceDelta =
      original.voucherType === "Sale"
        ? roundMoney(original.costAmount || 0)
        : roundMoney(-original.amount);

    await TotalStock.findOneAndUpdate(
      { email, name: original.itemName, unit: original.unit },
      {
        $inc: { quantity: qtyDelta, price: priceDelta },
        $set: { updatedAt: new Date() },
      },
      { session }
    );

    // Restore FIFO layers & product stock BEFORE commitTransaction()
    if (original.voucherType === "Sale" && original.fifoBreakup?.length) {
      const fifoOps = original.fifoBreakup.map(
        (f: { layerId: mongoose.Types.ObjectId; qty: number }) => ({
          updateOne: {
            filter: { _id: f.layerId, email },
            update: { $inc: { qtyRemaining: f.qty } },
          },
        })
      );
      await StockLayer.bulkWrite(fifoOps, { session });

      const hasCompositeIngredients = original.fifoBreakup.some(
        (f: { parentIngredient?: string }) => Boolean(f.parentIngredient)
      );

      if (hasCompositeIngredients) {
        const ingredientRestoreMap = new Map<string, number>();
        for (const f of original.fifoBreakup as Array<{
          parentIngredient?: string;
          qty: number;
        }>) {
          if (f.parentIngredient) {
            ingredientRestoreMap.set(
              f.parentIngredient,
              (ingredientRestoreMap.get(f.parentIngredient) || 0) + f.qty
            );
          }
        }

        for (const [ingName, restoreQty] of ingredientRestoreMap.entries()) {
          await Products.updateOne(
            { email, name: ingName },
            { $inc: { quantity: restoreQty } },
            { session }
          );
        }
      } else {
        await Products.updateOne(
          { email, name: original.itemName, unit: original.unit },
          { $inc: { quantity: qtyDelta } },
          { session }
        );
      }
    } else {
      await Products.updateOne(
        { email, name: original.itemName, unit: original.unit },
        { $inc: { quantity: qtyDelta } },
        { session }
      );
    }

    if (original.partyName && original.partyName !== "Cash") {
      if (original.voucherType === "Sale") {
        await Party.updateOne(
          { email, name: original.partyName },
          {
            $inc: {
              totalSales: roundMoney(-original.amount),
              outstandingBalance: roundMoney(-original.amount),
            },
          },
          { session }
        );
      } else if (original.voucherType === "Purchase") {
        await Party.updateOne(
          { email, name: original.partyName },
          {
            $inc: {
              totalPurchases: roundMoney(-original.amount),
              outstandingBalance: roundMoney(original.amount),
            },
          },
          { session }
        );
      }
    }

    await session.commitTransaction();

    const keysToInvalidate = [
      CACHE_KEYS.products(email),
      CACHE_KEYS.inventory(email),
    ];
    if (original.partyName && original.partyName !== "Cash") {
      keysToInvalidate.push(CACHE_KEYS.parties(email));
    }
    await Promise.all([
      invalidateCache(...keysToInvalidate),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({ success: true, reversal });
  } catch (err: unknown) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    const mongoErr = err as { code?: number };
    if (mongoErr?.code === 11000) {
      return NextResponse.json(
        { error: "Entry has already been reversed" },
        { status: 409 }
      );
    }
    console.error("Ledger reversal error:", err);
    return NextResponse.json({ error: "Reversal failed" }, { status: 500 });
  } finally {
    session.endSession();
  }
}

export const POST = withTraceDock(_POST, { route: "/api/ledger/reverse" });
