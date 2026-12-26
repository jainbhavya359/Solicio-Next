import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { Document } from "@/src/models/DocumentModel";
import { Party } from "@/src/models/PartyModel";
import { Products } from "@/src/models/ProductModel";
import {
  extractBillWithGemini,
  GeminiExtractionError,
} from "@/src/lib/ai/geminiBillExtractor";
import {
  normalizeAndValidateParsedBill,
  type ExistingPartyLite,
  type ExistingProductLite,
} from "@/src/lib/gst/billParser";

export const dynamic = "force-dynamic";

const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

async function _POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const claimedEmail =
      typeof formData.get("email") === "string"
        ? String(formData.get("email"))
        : null;

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a seller bill file (PDF, JPG, PNG, or WebP)." },
        { status: 400 }
      );
    }

    const mimeType = file.type === "image/jpg" ? "image/jpeg" : file.type;
    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          error: `Unsupported file type "${file.type || "unknown"}". Upload a PDF, JPG, PNG, or WebP invoice.`,
        },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        { error: "File must be non-empty and 5 MB or smaller." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const { raw, model } = await extractBillWithGemini({
      buffer,
      mimeType,
    });

    await connect();
    const supplierGstin = (raw.supplier?.gstin || "").trim().toUpperCase().replace(/\s+/g, "");
    const supplierInvoiceNo = (raw.invoice?.supplierInvoiceNo || "").trim();

    const [partiesRaw, productsRaw, existingDoc] = await Promise.all([
      Party.find(
        { email },
        { name: 1, gstin: 1, stateCode: 1, state: 1, address: 1, city: 1, pincode: 1 }
      ).lean(),
      Products.find(
        { email },
        {
          name: 1,
          unit: 1,
          hsnCode: 1,
          uqc: 1,
          gstRate: 1,
          cessRate: 1,
          purchasePrice: 1,
          sellingPrice: 1,
        }
      ).lean(),
      supplierGstin && supplierInvoiceNo
        ? Document.findOne(
            {
              email,
              type: "Bill",
              sourceVoucher: "Purchase",
              "party.taxId": supplierGstin,
              supplierInvoiceNo,
            },
            { voucherNo: 1, date: 1 }
          ).lean()
        : Promise.resolve(null),
    ]);

    const duplicateBill = existingDoc
      ? {
          voucherNo: existingDoc.voucherNo,
          date: existingDoc.date ? new Date(existingDoc.date).toISOString().slice(0, 10) : undefined,
        }
      : null;

    const parsed = normalizeAndValidateParsedBill(raw, {
      existingParties: partiesRaw as unknown as ExistingPartyLite[],
      existingProducts: productsRaw as unknown as ExistingProductLite[],
      duplicateBill,
    });

    return NextResponse.json({
      success: true,
      model,
      fileName: file.name,
      parsed,
    });
  } catch (err) {
    if (err instanceof GeminiExtractionError) {
      return NextResponse.json(
        { error: err.message, errorCode: err.errorCode },
        { status: err.statusCode }
      );
    }
    console.error("Parse seller bill error:", err);
    return NextResponse.json(
      { error: "Failed to parse seller bill. Please retry or enter it manually." },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/stock/parse-bill" });
