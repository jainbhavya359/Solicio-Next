import {
  isValidGSTIN,
  isValidHSN,
  isValidPincode,
  normalizeUQC,
  resolveStateCode,
  type SupplyType,
} from "@/src/utils/gstCodes";
import { roundMoney } from "@/src/utils/money";

export interface RawExtractedBillItem {
  name?: string | null;
  hsnCode?: string | null;
  quantity?: number | null;
  uqc?: string | null;
  rate?: number | null;
  discount?: number | null;
  taxableAmount?: number | null;
  gstRate?: number | null;
  cessRate?: number | null;
}

export interface RawExtractedSellerBill {
  supplier?: {
    name?: string | null;
    gstin?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    stateCode?: string | null;
    pincode?: string | null;
  } | null;
  invoice?: {
    supplierInvoiceNo?: string | null;
    date?: string | null;
    supplyType?: string | null;
    placeOfSupply?: string | null;
    reverseCharge?: string | null;
  } | null;
  items?: RawExtractedBillItem[] | null;
  totals?: {
    subtotal?: number | null;
    cgst?: number | null;
    sgst?: number | null;
    igst?: number | null;
    cess?: number | null;
    otherCharges?: number | null;
    roundOff?: number | null;
    total?: number | null;
  } | null;
}

export interface ExistingPartyLite {
  _id?: unknown;
  name: string;
  gstin?: string;
  stateCode?: string;
  state?: string;
  address?: string;
  city?: string;
  pincode?: string;
}

export interface ExistingProductLite {
  _id?: unknown;
  name: string;
  unit: string;
  hsnCode?: string;
  uqc?: string;
  gstRate?: number;
  cessRate?: number;
  purchasePrice?: number;
  sellingPrice?: number;
}

export interface BillParseIssue {
  code: string;
  field: string;
  title: string;
  explanation: string;
  suggestedFix: string;
  severity: "warning" | "error";
}

export interface NormalizedParsedItem {
  extractedName: string;
  hsnCode: string;
  quantity: number;
  uqc: string;
  rate: number;
  discount: number;
  taxableAmount: number;
  gstRate: number;
  cessRate: number;
  matchedProduct: ExistingProductLite | null;
  matchType: "exact" | "fuzzy" | "hsn" | "none";
}

export interface NormalizedSellerBill {
  supplier: {
    name: string;
    gstin: string;
    address: string;
    city: string;
    stateCode: string;
    pincode: string;
  };
  invoice: {
    supplierInvoiceNo: string;
    date: string;
    supplyType: SupplyType;
    placeOfSupply: string;
    reverseCharge: "Y" | "N";
  };
  items: NormalizedParsedItem[];
  totals: {
    subtotal: number;
    cgst: number;
    sgst: number;
    igst: number;
    cess: number;
    otherCharges: number;
    roundOff: number;
    total: number;
  };
  matchedParty: ExistingPartyLite | null;
  duplicateBill: {
    voucherNo: string;
    date?: string;
  } | null;
  warnings: BillParseIssue[];
}

function toSafeNum(val: unknown, fallback = 0): number {
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeDateYMD(raw?: string | null): string {
  if (!raw) return "";
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return "";
}

function normalizeSupplyType(raw: string | null | undefined, hasGstin: boolean): SupplyType {
  const upper = (raw || "").trim().toUpperCase();
  if (
    upper === "B2B" ||
    upper === "B2C" ||
    upper === "SEZWP" ||
    upper === "SEZWOP" ||
    upper === "EXPWP" ||
    upper === "EXPWOP"
  ) {
    return upper;
  }
  return hasGstin ? "B2B" : "B2C";
}

function matchProduct(
  extractedName: string,
  hsnCode: string,
  products: ExistingProductLite[]
): { product: ExistingProductLite | null; matchType: "exact" | "fuzzy" | "hsn" | "none" } {
  const normName = normalizeText(extractedName);
  if (!normName) return { product: null, matchType: "none" };

  // 1. Exact case-insensitive name match
  const exact = products.find((p) => p.name.trim().toLowerCase() === extractedName.trim().toLowerCase());
  if (exact) return { product: exact, matchType: "exact" };

  // 2. Fuzzy alphanumeric / substring match
  const fuzzy = products.find((p) => {
    const pNorm = normalizeText(p.name);
    if (!pNorm) return false;
    return pNorm === normName || pNorm.includes(normName) || normName.includes(pNorm);
  });
  if (fuzzy) return { product: fuzzy, matchType: "fuzzy" };

  // 3. Unique HSN fallback (only if exactly one catalog product shares the full HSN code)
  if (hsnCode && hsnCode.length >= 4) {
    const hsnMatches = products.filter((p) => (p.hsnCode || "").trim() === hsnCode.trim());
    if (hsnMatches.length === 1) {
      return { product: hsnMatches[0], matchType: "hsn" };
    }
  }

  return { product: null, matchType: "none" };
}

/**
 * Validates raw AI-extracted seller bill JSON, checks GSTIN/HSN/math consistency,
 * and matches the supplier & line items against existing business records.
 */
export function normalizeAndValidateParsedBill(
  raw: RawExtractedSellerBill,
  context: {
    existingParties?: ExistingPartyLite[];
    existingProducts?: ExistingProductLite[];
    duplicateBill?: { voucherNo: string; date?: string } | null;
  } = {}
): NormalizedSellerBill {
  const existingParties = context.existingParties ?? [];
  const existingProducts = context.existingProducts ?? [];
  const warnings: BillParseIssue[] = [];

  const supplierGstin = (raw.supplier?.gstin || "").trim().toUpperCase().replace(/\s+/g, "");
  const supplierName = (raw.supplier?.name || "").trim();
  const supplierAddress = (raw.supplier?.address || "").trim();
  const supplierCity = (raw.supplier?.city || "").trim();
  const supplierPincode = (raw.supplier?.pincode || "").trim().replace(/\s+/g, "");
  const supplierStateCode =
    resolveStateCode({
      stateCode: raw.supplier?.stateCode,
      gstin: supplierGstin,
      stateName: raw.supplier?.state,
    }) || "";

  if (supplierGstin && !isValidGSTIN(supplierGstin)) {
    warnings.push({
      code: "INVALID_GSTIN",
      field: "supplier.gstin",
      title: `Extracted supplier GSTIN looks invalid (${supplierGstin})`,
      explanation: "The 15-character GSTIN failed the official mod-36 checksum. AI Vision can occasionally misread O/0 or I/1.",
      suggestedFix: "Compare against the printed seller bill and correct the GSTIN before saving so ITC stays eligible for GSTR-2B.",
      severity: "warning",
    });
  }

  if (supplierPincode && !isValidPincode(supplierPincode)) {
    warnings.push({
      code: "INVALID_PINCODE",
      field: "supplier.pincode",
      title: `Supplier pincode looks invalid (${supplierPincode})`,
      explanation: "Indian pincodes must be 6 digits and cannot start with 0.",
      suggestedFix: "Verify the supplier pincode in the Party details section.",
      severity: "warning",
    });
  }

  const matchedParty =
    (supplierGstin
      ? existingParties.find((p) => (p.gstin || "").trim().toUpperCase() === supplierGstin)
      : undefined) ??
    (supplierName
      ? existingParties.find((p) => normalizeText(p.name) === normalizeText(supplierName))
      : undefined) ??
    null;

  const supplierInvoiceNo = (raw.invoice?.supplierInvoiceNo || "").trim();
  const invoiceDate = normalizeDateYMD(raw.invoice?.date);
  const placeOfSupply =
    resolveStateCode({
      stateCode: raw.invoice?.placeOfSupply,
      stateName: raw.invoice?.placeOfSupply,
    }) ||
    supplierStateCode ||
    "";
  const reverseCharge: "Y" | "N" =
    (raw.invoice?.reverseCharge || "").trim().toUpperCase() === "Y" ? "Y" : "N";
  const supplyType = normalizeSupplyType(raw.invoice?.supplyType, Boolean(supplierGstin));

  if (context.duplicateBill) {
    warnings.push({
      code: "DUPLICATE_BILL",
      field: "invoice.supplierInvoiceNo",
      title: `Possible duplicate supplier bill (${supplierInvoiceNo})`,
      explanation: `A purchase bill with this seller GSTIN and invoice number is already recorded as ${context.duplicateBill.voucherNo}.`,
      suggestedFix: "Stop and check Books → Purchase register before saving again to avoid double-counting stock and ITC.",
      severity: "error",
    });
  }

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const items: NormalizedParsedItem[] = rawItems.map((it, idx) => {
    const extractedName = (it.name || `Item ${idx + 1}`).trim();
    const hsnCode = (it.hsnCode || "").trim().replace(/\D/g, "");
    const quantity = Math.max(0, toSafeNum(it.quantity, 1));
    const uqc = normalizeUQC(it.uqc);
    const rate = roundMoney(Math.max(0, toSafeNum(it.rate, 0)));
    const discount = roundMoney(Math.max(0, toSafeNum(it.discount, 0)));
    const computedTaxable = roundMoney(Math.max(0, quantity * rate - discount));
    const rawTaxable = toSafeNum(it.taxableAmount, -1);
    const taxableAmount = rawTaxable >= 0 ? roundMoney(rawTaxable) : computedTaxable;
    const gstRate = Math.max(0, toSafeNum(it.gstRate, 0));
    const cessRate = Math.max(0, toSafeNum(it.cessRate, 0));

    if (hsnCode && !isValidHSN(hsnCode)) {
      warnings.push({
        code: "INVALID_HSN",
        field: `items[${idx}].hsnCode`,
        title: `Line #${idx + 1} (${extractedName}) HSN code looks incomplete`,
        explanation: `Extracted "${hsnCode}", but valid HSN/SAC codes must be 4, 6, or 8 digits.`,
        suggestedFix: "Double-check the HSN column on the seller bill and update it on that line.",
        severity: "warning",
      });
    }

    const match = matchProduct(extractedName, hsnCode, existingProducts);
    if (!match.product) {
      warnings.push({
        code: "UNMATCHED_PRODUCT",
        field: `items[${idx}].name`,
        title: `Unmatched product on line #${idx + 1}: "${extractedName}"`,
        explanation: "This item does not match an existing product in your Solicio catalog yet.",
        suggestedFix: "Select an existing product in the picker or click '+ Add new product' on that line before saving.",
        severity: "warning",
      });
    }

    return {
      extractedName,
      hsnCode,
      quantity,
      uqc,
      rate,
      discount,
      taxableAmount,
      gstRate,
      cessRate,
      matchedProduct: match.product,
      matchType: match.matchType,
    };
  });

  if (items.length === 0) {
    warnings.push({
      code: "NO_ITEMS",
      field: "items",
      title: "No line items could be extracted",
      explanation: "Gemini could not detect a clear product table in this uploaded file.",
      suggestedFix: "Try a clearer photo/PDF, or enter the line items manually below.",
      severity: "warning",
    });
  }

  const summedLineTaxable = roundMoney(items.reduce((s, l) => s + l.taxableAmount, 0));
  const summedLineDiscount = roundMoney(items.reduce((s, l) => s + l.discount, 0));
  const rawSubtotal = toSafeNum(raw.totals?.subtotal, summedLineTaxable);
  // If AI picked "Gross Subtotal" (before line discounts) instead of "Taxable Subtotal",
  // normalize it cleanly so valid discounted invoices don't emit false mismatch warnings.
  const looksLikeGrossSubtotal =
    summedLineDiscount > 0 &&
    Math.abs(rawSubtotal - (summedLineTaxable + summedLineDiscount)) <= 2;
  const subtotal = looksLikeGrossSubtotal
    ? summedLineTaxable
    : roundMoney(rawSubtotal);
  const cgst = roundMoney(Math.max(0, toSafeNum(raw.totals?.cgst, 0)));
  const sgst = roundMoney(Math.max(0, toSafeNum(raw.totals?.sgst, 0)));
  const igst = roundMoney(Math.max(0, toSafeNum(raw.totals?.igst, 0)));
  const cess = roundMoney(Math.max(0, toSafeNum(raw.totals?.cess, 0)));
  const otherCharges = roundMoney(Math.max(0, toSafeNum(raw.totals?.otherCharges, 0)));
  const roundOff = roundMoney(toSafeNum(raw.totals?.roundOff, 0));
  const extractedTaxSum = roundMoney(cgst + sgst + igst + cess);
  const expectedTotal = roundMoney(subtotal + extractedTaxSum + otherCharges + roundOff);
  const total = roundMoney(toSafeNum(raw.totals?.total, expectedTotal));

  if (items.length > 0 && Math.abs(summedLineTaxable - subtotal) > 2) {
    warnings.push({
      code: "SUBTOTAL_MISMATCH",
      field: "totals.subtotal",
      title: "Line-item subtotal does not match bill subtotal",
      explanation: `Extracted line items sum to ₹${summedLineTaxable.toLocaleString("en-IN")} while bill subtotal says ₹${subtotal.toLocaleString("en-IN")}.`,
      suggestedFix: "Check quantities, discounts, and rates carefully (watch for tax-inclusive unit rates on seller bills).",
      severity: "warning",
    });
  }

  if (raw.totals?.total !== undefined && raw.totals?.total !== null && Math.abs(expectedTotal - total) > 2) {
    warnings.push({
      code: "TOTAL_MISMATCH",
      field: "totals.total",
      title: "Extracted grand total differs from subtotal + GST",
      explanation: `Computed ₹${expectedTotal.toLocaleString("en-IN")} (subtotal + tax + charges + round-off) vs extracted grand total ₹${total.toLocaleString("en-IN")}.`,
      suggestedFix: "Review GST percentages, freight/other charges, and round-off before saving.",
      severity: "warning",
    });
  }

  return {
    supplier: {
      name: matchedParty?.name || supplierName,
      gstin: supplierGstin,
      address: supplierAddress || matchedParty?.address || "",
      city: supplierCity || matchedParty?.city || "",
      stateCode: supplierStateCode || matchedParty?.stateCode || "",
      pincode: supplierPincode || matchedParty?.pincode || "",
    },
    invoice: {
      supplierInvoiceNo,
      date: invoiceDate,
      supplyType,
      placeOfSupply,
      reverseCharge,
    },
    items,
    totals: {
      subtotal,
      cgst,
      sgst,
      igst,
      cess,
      otherCharges,
      roundOff,
      total,
    },
    matchedParty,
    duplicateBill: context.duplicateBill ?? null,
    warnings,
  };
}
