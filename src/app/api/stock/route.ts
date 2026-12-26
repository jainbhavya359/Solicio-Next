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

async function _POST(req: NextRequest) {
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
    const supplierInvoiceNo =
      typeof meta?.supplierInvoiceNo === "string" && meta.supplierInvoiceNo.trim()
        ? meta.supplierInvoiceNo.trim()
        : undefined;

    if (partyGstin && supplierInvoiceNo) {
      const existingSupplierBill = await Document.findOne(
        {
          email,
          type: "Bill",
          sourceVoucher: "Purchase",
          "party.taxId": partyGstin,
          supplierInvoiceNo,
        },
        { voucherNo: 1 }
      ).lean();

      if (existingSupplierBill) {
        return NextResponse.json(
          {
            error: `Duplicate seller bill detected: invoice "${supplierInvoiceNo}" from ${partyGstin} is already recorded as ${existingSupplierBill.voucherNo}.`,
            errorCode: "DUPLICATE_SUPPLIER_BILL",
          },
          { status: 409 }
        );
      }
    }
    const partyStateCode = resolveStateCode({
      stateCode: party?.stateCode,
      gstin: partyGstin,
      stateName: party?.state,
    });
    const posCode =
      resolveStateCode({
        stateCode: meta?.placeOfSupply || sellerStateCode || partyStateCode,
      }) || undefined;
    const posName = posCode ? resolveStateByCode(posCode)?.name : company?.state;

    const supplyType: SupplyType =
      meta?.supplyType || (partyGstin ? "B2B" : "B2C");
    const isGstBill = company ? (company.gstRegistered ?? Boolean(company.gstin || normalizedLines.some((l) => l.gstRate > 0))) : true;

    // For Purchase bills, the SUPPLIER is the origin state and the Place of Supply / buyer is the destination.
    const totals = computeInvoiceTotals({
      lines: normalizedLines,
      companyState: party?.state || company?.state,
      companyStateCode: (partyStateCode || sellerStateCode) || undefined,
      companyGSTIN: partyGstin || company?.gstin,
      partyState: company?.state,
      partyStateCode: sellerStateCode || undefined,
      partyGSTIN: company?.gstin,
      placeOfSupply: posCode,
      supplyType,
      otherCharges: Number(meta?.otherCharges || 0),
      applyRoundOff: meta?.applyRoundOff !== false,
      isGstRegistered: isGstBill,
    });

    session.startTransaction();

    const txDate = new Date(transaction.date);
    const voucherNo = await generateVoucherNo({
      email,
      series: "PUR",
      date: txDate,
      session,
    });

    const partyName = party?.name?.trim() || "Cash";

    for (let idx = 0; idx < totals.items.length; idx++) {
      const line = totals.items[idx];
      const effectiveUnitCost = line.quantity > 0 ? roundMoney(line.taxableAmount / line.quantity) : line.rate;

      await Stock.create(
        [
          {
            email,
            name: line.name,
            unit: line.unit,
            quantity: line.quantity,
            price: effectiveUnitCost,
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
            // Put idempotency key on the first line so multi-line bills stay uniquely idempotent.
            idempotencyKey: idx === 0 ? idempotencyKey : null,
            partyName,
            partyType: "Supplier",
            itemName: line.name,
            unit: line.unit,
            debitQty: line.quantity,
            creditQty: 0,
            rate: effectiveUnitCost,
            amount: line.taxableAmount,
            costAmount: 0,
            narration: meta?.notes || "",
          },
        ],
        { session }
      );

      await StockLayer.create(
        [
          {
            email,
            productName: line.name,
            unit: line.unit,
            sourceLedgerId: ledger._id,
            qtyIn: line.quantity,
            qtyRemaining: line.quantity,
            rate: effectiveUnitCost,
            date: txDate,
          },
        ],
        { session }
      );

      await Products.updateOne(
        { email, name: line.name, unit: line.unit },
        {
          $inc: { quantity: line.quantity },
          $set: {
            purchasePrice: effectiveUnitCost,
            ...(line.hsnCode ? { hsnCode: line.hsnCode } : {}),
            ...(line.uqc ? { uqc: line.uqc } : {}),
          },
        },
        { session }
      );

      await TotalStock.findOneAndUpdate(
        { email, name: line.name, unit: line.unit },
        {
          $inc: { quantity: line.quantity, price: line.taxableAmount },
          $set: { updatedAt: txDate },
        },
        { upsert: true, session }
      );
    }

    const firstItem = totals.items[0];
    await Document.create(
      [
        {
          email,
          type: "Bill",
          docType: meta?.docType || "INV",
          voucherNo,
          ...(supplierInvoiceNo ? { supplierInvoiceNo } : {}),
          date: txDate,
          supplyType,
          reverseCharge: meta?.reverseCharge === "Y" ? "Y" : "N",
          placeOfSupply: posCode,
          placeOfSupplyName: posName,
          notes: meta?.notes || "",
          party: {
            type: "Supplier",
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
          eInvoice: { requested: false, status: "NOT_APPLICABLE" },
          sourceVoucher: "Purchase",
        },
      ],
      { session }
    );

    if (partyName !== "Cash") {
      const isImmediate = party?.paymentTerms === "IMMEDIATE";
      const payableDelta = isImmediate ? 0 : -totals.total;

      await Party.findOneAndUpdate(
        { email, name: partyName },
        {
          $setOnInsert: {
            email,
            name: partyName,
            legalName: party?.legalName || partyName,
            type: "Supplier",
            category: party?.category || (partyGstin ? "Company" : "Individual"),
            gstin: partyGstin,
            state: party?.state || posName,
            stateCode: partyStateCode || undefined,
            address: party?.address,
            city: party?.city,
            pincode: party?.pincode,
            paymentTerms: party?.paymentTerms,
          },
          $inc: {
            totalPurchases: totals.total,
            ...(isImmediate ? { totalPaid: totals.total } : {}),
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
              partyName,
              type: "PAY",
              amount: totals.total,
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
    if (partyName !== "Cash") {
      keysToInvalidate.push(CACHE_KEYS.parties(email));
    }
    await Promise.all([
      invalidateCache(...keysToInvalidate),
      bumpLedgerCacheVersion(email),
    ]);

    return NextResponse.json({ success: true, voucherNo, total: totals.total });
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

async function _GET(request: NextRequest) {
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

export const POST = withTraceDock(_POST, { route: "/api/stock" });
export const GET = withTraceDock(_GET, { route: "/api/stock" });
