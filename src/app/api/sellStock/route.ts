import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import {
  bumpLedgerCacheVersion,
  CACHE_KEYS,
  CACHE_TTL,
  getOrSetCache,
  invalidateCache,
} from "@/src/lib/cache/redis";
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
import { computeInvoiceTotals, type InvoiceLineInput } from "@/src/utils/gst";
import { normalizeUQC, resolveStateByCode, resolveStateCode, type SupplyType } from "@/src/utils/gstCodes";
import { roundMoney } from "@/src/utils/money";

interface RawLinePayload {
  name?: string;
  unit?: string;
  uqc?: string;
  hsnCode?: string;
  isService?: boolean;
  quantity?: number;
  rate?: number;
  discount?: number;
  gstRate?: number;
  cessRate?: number;
}

interface CompanyProfileLean {
  name?: string;
  legalName?: string;
  gstin?: string;
  gstRegistered?: boolean;
  eInvoiceEnabled?: boolean;
  state?: string;
  stateCode?: string;
  city?: string;
  pincode?: string;
  address?: string;
  addressLine2?: string;
  phone?: string;
  contactEmail?: string;
  logoUrl?: string;
  authorizedSignatory?: string;
  bankDetails?: Record<string, string | undefined>;
}

const _POST = withTelemetry(async function POST(req: NextRequest) {
  await connect();
  await Payment.createCollection().catch(() => {});
  const session = await mongoose.startSession();

  try {
    const body = await req.json();
    const { transaction, product, items: bodyItems, party, meta } = body;
    const idempotencyKey =
      req.headers.get("x-idempotency-key") || body.idempotencyKey || null;

    const authResult = await requireAuthenticatedBusiness(body?.email);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    // Support both industry-standard multi-item `items[]` and legacy single-item `product`
    const rawLines: RawLinePayload[] = Array.isArray(bodyItems) && bodyItems.length > 0
      ? bodyItems
      : product
        ? [{ ...product, gstRate: meta?.gstRate ?? product.gstRate ?? 0 }]
        : [];

    if (!transaction?.date || rawLines.length === 0) {
      return NextResponse.json({ error: "INVALID_PAYLOAD" }, { status: 400 });
    }

    const normalizedLines: InvoiceLineInput[] = [];
    for (const line of rawLines) {
      const qty = Number(line.quantity);
      const rate = Number(line.rate);
      if (
        !line.name?.trim() ||
        !line.unit?.trim() ||
        !Number.isFinite(qty) ||
        qty <= 0 ||
        !Number.isFinite(rate) ||
        rate < 0
      ) {
        return NextResponse.json(
          { error: "Each line item requires a valid product name, unit, positive quantity, and non-negative rate." },
          { status: 400 }
        );
      }

      normalizedLines.push({
        name: line.name.trim(),
        unit: line.unit.trim(),
        uqc: line.uqc ? String(line.uqc).trim().toUpperCase() : normalizeUQC(line.unit),
        hsnCode: line.hsnCode ? String(line.hsnCode).trim() : "",
        isService: Boolean(line.isService),
        quantity: qty,
        rate: roundMoney(rate),
        discount: Number(line.discount || 0),
        gstRate: Number(line.gstRate ?? meta?.gstRate ?? 0),
        cessRate: Number(line.cessRate || 0),
      });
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

    const { data: companyRaw } = await getOrSetCache(
      CACHE_KEYS.companyProfile(email),
      CACHE_TTL.companyProfile,
      async () => (await CompanyProfile.findOne({ email }).lean()) ?? null
    );
    const company = companyRaw as CompanyProfileLean | null;

    const sellerStateCode = resolveStateCode({
      stateCode: company?.stateCode,
      gstin: company?.gstin,
      stateName: company?.state,
    });
    const partyGstin = (party?.taxId || party?.gstin || "").trim().toUpperCase() || undefined;
    const partyStateCode = resolveStateCode({
      stateCode: party?.stateCode,
      gstin: partyGstin,
      stateName: party?.state,
    });
    const posCode =
      resolveStateCode({
        stateCode: meta?.placeOfSupply || partyStateCode || sellerStateCode,
      }) || undefined;
    const posName = posCode ? resolveStateByCode(posCode)?.name : party?.state;

    const supplyType: SupplyType =
      meta?.supplyType || (partyGstin ? "B2B" : "B2C");
    const isGstRegistered = company
      ? (company.gstRegistered ?? Boolean(company.gstin || normalizedLines.some((l) => l.gstRate > 0)))
      : true;

    const totals = computeInvoiceTotals({
      lines: normalizedLines,
      companyState: company?.state,
      companyStateCode: sellerStateCode || undefined,
      companyGSTIN: company?.gstin,
      partyState: party?.state,
      partyStateCode: partyStateCode || undefined,
      partyGSTIN: partyGstin,
      placeOfSupply: posCode,
      supplyType,
      otherCharges: Number(meta?.otherCharges || 0),
      applyRoundOff: meta?.applyRoundOff !== false,
      isGstRegistered,
    });

    const isEInvoiceEligible =
      isGstRegistered &&
      ["B2B", "SEZWP", "SEZWOP", "EXPWP", "EXPWOP"].includes(supplyType);
    const generateEInvoice = Boolean(
      isEInvoiceEligible &&
      (typeof meta?.generateEInvoice === "boolean"
        ? meta.generateEInvoice
        : company?.eInvoiceEnabled)
    );
    const eInvoiceStatus = !isEInvoiceEligible
      ? "NOT_APPLICABLE"
      : generateEInvoice
        ? "READY"
        : "SKIPPED";

    session.startTransaction();

    const txDate = new Date(transaction.date);
    const voucherNo = await generateVoucherNo({
      email,
      series: "SAL",
      date: txDate,
      session,
    });

    const partyName = party?.name?.trim() || "Cash";

    for (let idx = 0; idx < totals.items.length; idx++) {
      const line = totals.items[idx];
      const soldQty = line.quantity;

      const dbProduct = await Products.findOne(
        { email, name: line.name, unit: line.unit },
        null,
        { session }
      ).lean();

      if (!dbProduct) {
        await session.abortTransaction();
        return NextResponse.json(
          { error: `Product not found: ${line.name}` },
          { status: 404 }
        );
      }

      if (dbProduct.productType === "composite") {
        const maxQty = await calculateCompositeStock(dbProduct, session);
        if (soldQty > maxQty) {
          await session.abortTransaction();
          return NextResponse.json(
            { error: `Insufficient ingredient stock for ${line.name}` },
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
          { email, name: line.name, unit: line.unit },
          { $set: { lastSaleAt: txDate, lastMovedAt: txDate } },
          { session }
        );
      } else {
        const layers = await StockLayer.find(
          {
            email,
            productName: line.name,
            unit: line.unit,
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
          { email, name: line.name, unit: line.unit },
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
        { email, name: line.name, unit: line.unit },
        {
          $inc: { quantity: -soldQty, price: -cogsTotal },
          $set: { updatedAt: txDate },
        },
        { session }
      );

      await Stock.create(
        [
          {
            email,
            name: line.name,
            unit: line.unit,
            quantity: soldQty,
            price: line.rate,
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
            idempotencyKey: idx === 0 ? idempotencyKey : null,
            partyName,
            partyType: "Customer",
            itemName: line.name,
            unit: line.unit,
            debitQty: 0,
            creditQty: soldQty,
            rate: line.rate,
            amount: line.taxableAmount,
            costAmount: cogsTotal,
            fifoBreakup,
            narration: meta?.notes || "",
          },
        ],
        { session }
      );
    }

    const firstItem = totals.items[0];
    await Document.create(
      [
        {
          email,
          type: "Invoice",
          docType: meta?.docType || "INV",
          voucherNo,
          date: txDate,
          supplyType,
          reverseCharge: meta?.reverseCharge === "Y" ? "Y" : "N",
          placeOfSupply: posCode,
          placeOfSupplyName: posName,
          notes: meta?.notes || "",
          party: {
            type: "Customer",
            category: party?.category || (partyGstin ? "Company" : "Individual"),
            name: partyName,
            legalName: party?.legalName || partyName,
            taxId: partyGstin,
            address: party?.address,
            addressLine2: party?.addressLine2,
            city: party?.city,
            state: party?.state || posName,
            stateCode: partyStateCode || undefined,
            pincode: party?.pincode,
            phone: party?.phone,
            emailAddress: party?.emailAddress,
            paymentTerms: party?.paymentTerms,
          },
          company: {
            name: company?.name,
            legalName: company?.legalName || company?.name,
            gstin: company?.gstin,
            gstRegistered: Boolean(company?.gstRegistered),
            state: company?.state,
            stateCode: sellerStateCode || undefined,
            city: company?.city,
            pincode: company?.pincode,
            address: company?.address,
            addressLine2: company?.addressLine2,
            phone: company?.phone,
            contactEmail: company?.contactEmail,
            logoUrl: company?.logoUrl,
            authorizedSignatory: company?.authorizedSignatory,
            bankDetails: company?.bankDetails,
          },
          item: {
            name: firstItem.name,
            unit: firstItem.unit,
            uqc: firstItem.uqc,
            hsnCode: firstItem.hsnCode,
            quantity: firstItem.quantity,
            rate: firstItem.rate,
            amount: firstItem.taxableAmount,
            gstRate: firstItem.gstRate,
          },
          items: totals.items,
          hsnSummary: totals.hsnSummary,
          grossSubtotal: totals.grossSubtotal,
          discountTotal: totals.discountTotal,
          subtotal: totals.subtotal,
          otherCharges: totals.otherCharges,
          roundOff: totals.roundOff,
          tax: totals.tax,
          taxBreakup: totals.taxBreakup,
          total: totals.total,
          eInvoice: {
            requested: generateEInvoice,
            status: eInvoiceStatus,
          },
          sourceVoucher: "Sale",
        },
      ],
      { session }
    );

    if (partyName !== "Cash") {
      const isImmediate = party?.paymentTerms === "IMMEDIATE";
      const receivableDelta = isImmediate ? 0 : totals.total;

      await Party.findOneAndUpdate(
        { email, name: partyName },
        {
          $setOnInsert: {
            email,
            name: partyName,
            legalName: party?.legalName || partyName,
            type: "Customer",
            category: party?.category || (partyGstin ? "Company" : "Individual"),
            buyerType: supplyType,
            gstin: partyGstin,
            state: party?.state || posName,
            stateCode: partyStateCode || undefined,
            placeOfSupply: posCode,
            address: party?.address,
            city: party?.city,
            pincode: party?.pincode,
            paymentTerms: party?.paymentTerms,
          },
          $inc: {
            totalSales: totals.total,
            ...(isImmediate ? { totalReceived: totals.total } : {}),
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
              partyName,
              type: "RECEIVE",
              amount: totals.total,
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
    if (partyName !== "Cash") {
      keysToInvalidate.push(CACHE_KEYS.parties(email));
    }
    await Promise.all([
      invalidateCache(...keysToInvalidate),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({
      success: true,
      voucherNo,
      total: totals.total,
      eInvoiceStatus,
    });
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

const _GET = withTelemetry(async function GET(request: NextRequest) {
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

export const POST = withTraceDock(_POST, { route: "/api/sellStock" });
export const GET = withTraceDock(_GET, { route: "/api/sellStock" });
