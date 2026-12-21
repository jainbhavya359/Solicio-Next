import { addMoney, mulMoney, roundMoney } from "./money";
import { normalizeUQC, resolveStateCode, type SupplyType } from "./gstCodes";

export type GSTTaxType = "NONE" | "IGST" | "CGST_SGST";

export interface GSTBreakup {
  cgst?: { rate: number; amount: number };
  sgst?: { rate: number; amount: number };
  igst?: { rate: number; amount: number };
  cess?: { rate: number; amount: number };
}

type GSTInput = {
  amount: number;
  rate: number; // 0 | 5 | 12 | 18 | 28
  companyState?: string;
  companyStateCode?: string;
  companyGSTIN?: string;
  partyState?: string;
  partyStateCode?: string;
  partyGSTIN?: string;
  placeOfSupply?: string;
  supplyType?: SupplyType;
  cessRate?: number;
};

export function computeGST({
  amount,
  rate,
  companyState,
  companyStateCode,
  companyGSTIN,
  partyState,
  partyStateCode,
  partyGSTIN,
  placeOfSupply,
  supplyType,
  cessRate = 0,
}: GSTInput): {
  type: GSTTaxType;
  tax: number;
  total: number;
  breakup: GSTBreakup | null;
} {
  const safeAmount = roundMoney(amount);

  // Zero-rated supplies without payment (SEZWOP / EXPWOP) or 0% rate carry no tax
  const isZeroRatedWithoutPayment = supplyType === "SEZWOP" || supplyType === "EXPWOP";
  if (rate === 0 || isZeroRatedWithoutPayment) {
    return {
      type: "NONE",
      tax: 0,
      total: safeAmount,
      breakup: null,
    };
  }

  const taxAmount = roundMoney((safeAmount * rate) / 100);
  const cessAmount = cessRate > 0 ? roundMoney((safeAmount * cessRate) / 100) : 0;
  const totalTax = addMoney(taxAmount, cessAmount);

  // SEZ and Export with payment are always inter-state (IGST)
  const forceInterState = supplyType === "SEZWP" || supplyType === "EXPWP";

  let isIntraState = false;
  if (!forceInterState) {
    const sellerCode = resolveStateCode({
      stateCode: companyStateCode,
      gstin: companyGSTIN,
      stateName: companyState,
    });
    const posCode = resolveStateCode({
      stateCode: placeOfSupply || partyStateCode,
      gstin: partyGSTIN,
      stateName: partyState,
    });

    if (sellerCode && posCode) {
      isIntraState = sellerCode === posCode;
    } else if (companyState && partyState) {
      isIntraState =
        companyState.trim().toLowerCase() === partyState.trim().toLowerCase();
    }
  }

  if (isIntraState) {
    const cgstAmount = roundMoney(taxAmount / 2);
    // Ensure cgst + sgst === taxAmount without 1-paise rounding loss
    const sgstAmount = roundMoney(taxAmount - cgstAmount);

    return {
      type: "CGST_SGST",
      tax: totalTax,
      total: addMoney(safeAmount, totalTax),
      breakup: {
        cgst: { rate: rate / 2, amount: cgstAmount },
        sgst: { rate: rate / 2, amount: sgstAmount },
        ...(cessAmount > 0 ? { cess: { rate: cessRate, amount: cessAmount } } : {}),
      },
    };
  }

  // Default to IGST (Inter-state)
  return {
    type: "IGST",
    tax: totalTax,
    total: addMoney(safeAmount, totalTax),
    breakup: {
      igst: { rate, amount: taxAmount },
      ...(cessAmount > 0 ? { cess: { rate: cessRate, amount: cessAmount } } : {}),
    },
  };
}

export interface InvoiceLineInput {
  name: string;
  unit: string;
  uqc?: string;
  hsnCode?: string;
  isService?: boolean;
  quantity: number;
  rate: number;
  discount?: number; // absolute INR line discount
  gstRate: number;
  cessRate?: number;
}

export interface ComputedInvoiceLine {
  name: string;
  unit: string;
  uqc: string;
  hsnCode: string;
  isService: boolean;
  quantity: number;
  rate: number;
  grossAmount: number;
  discount: number;
  taxableAmount: number;
  amount: number; // alias for taxableAmount for compatibility
  gstRate: number;
  cessRate: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  cessAmount: number;
  taxAmount: number;
  totalItemValue: number;
}

export interface HSNSummaryRow {
  hsnCode: string;
  gstRate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalTax: number;
}

export interface ComputedInvoiceTotals {
  items: ComputedInvoiceLine[];
  taxType: GSTTaxType;
  grossSubtotal: number;
  discountTotal: number;
  subtotal: number; // total taxable value (AssVal)
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  cessTotal: number;
  tax: number;
  otherCharges: number;
  preRoundTotal: number;
  roundOff: number;
  total: number;
  taxBreakup: GSTBreakup & { type: GSTTaxType };
  hsnSummary: HSNSummaryRow[];
}

export function computeInvoiceTotals({
  lines,
  companyState,
  companyStateCode,
  companyGSTIN,
  partyState,
  partyStateCode,
  partyGSTIN,
  placeOfSupply,
  supplyType,
  otherCharges = 0,
  applyRoundOff = true,
  isGstRegistered = true,
}: {
  lines: InvoiceLineInput[];
  companyState?: string;
  companyStateCode?: string;
  companyGSTIN?: string;
  partyState?: string;
  partyStateCode?: string;
  partyGSTIN?: string;
  placeOfSupply?: string;
  supplyType?: SupplyType;
  otherCharges?: number;
  applyRoundOff?: boolean;
  isGstRegistered?: boolean;
}): ComputedInvoiceTotals {
  let grossSubtotal = 0;
  let discountTotal = 0;
  let subtotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;
  let cessTotal = 0;
  let taxType: GSTTaxType = "NONE";

  const hsnMap = new Map<string, HSNSummaryRow>();

  const computedItems: ComputedInvoiceLine[] = lines.map((line) => {
    const qty = Number(line.quantity || 0);
    const rate = roundMoney(Number(line.rate || 0));
    const grossAmount = mulMoney(qty, rate);
    const discount = Math.min(grossAmount, Math.max(0, roundMoney(Number(line.discount || 0))));
    const taxableAmount = roundMoney(Math.max(0, grossAmount - discount));
    const effectiveGstRate = isGstRegistered ? Number(line.gstRate || 0) : 0;
    const effectiveCessRate = isGstRegistered ? Number(line.cessRate || 0) : 0;

    const gst = computeGST({
      amount: taxableAmount,
      rate: effectiveGstRate,
      companyState,
      companyStateCode,
      companyGSTIN,
      partyState,
      partyStateCode,
      partyGSTIN,
      placeOfSupply,
      supplyType,
      cessRate: effectiveCessRate,
    });

    if (gst.type !== "NONE") taxType = gst.type;

    const cgstRate = gst.breakup?.cgst?.rate ?? 0;
    const cgstAmount = gst.breakup?.cgst?.amount ?? 0;
    const sgstRate = gst.breakup?.sgst?.rate ?? 0;
    const sgstAmount = gst.breakup?.sgst?.amount ?? 0;
    const igstRate = gst.breakup?.igst?.rate ?? 0;
    const igstAmount = gst.breakup?.igst?.amount ?? 0;
    const cessAmount = gst.breakup?.cess?.amount ?? 0;

    grossSubtotal = addMoney(grossSubtotal, grossAmount);
    discountTotal = addMoney(discountTotal, discount);
    subtotal = addMoney(subtotal, taxableAmount);
    cgstTotal = addMoney(cgstTotal, cgstAmount);
    sgstTotal = addMoney(sgstTotal, sgstAmount);
    igstTotal = addMoney(igstTotal, igstAmount);
    cessTotal = addMoney(cessTotal, cessAmount);

    const hsnCode = (line.hsnCode || "").trim();
    const hsnKey = `${hsnCode || "NA"}::${effectiveGstRate}`;
    const existing = hsnMap.get(hsnKey) || {
      hsnCode: hsnCode || "—",
      gstRate: effectiveGstRate,
      taxableAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      cessAmount: 0,
      totalTax: 0,
    };
    existing.taxableAmount = addMoney(existing.taxableAmount, taxableAmount);
    existing.cgstAmount = addMoney(existing.cgstAmount, cgstAmount);
    existing.sgstAmount = addMoney(existing.sgstAmount, sgstAmount);
    existing.igstAmount = addMoney(existing.igstAmount, igstAmount);
    existing.cessAmount = addMoney(existing.cessAmount, cessAmount);
    existing.totalTax = addMoney(existing.totalTax, gst.tax);
    hsnMap.set(hsnKey, existing);

    return {
      name: line.name,
      unit: line.unit,
      uqc: line.uqc || normalizeUQC(line.unit),
      hsnCode,
      isService: Boolean(line.isService),
      quantity: qty,
      rate,
      grossAmount,
      discount,
      taxableAmount,
      amount: taxableAmount,
      gstRate: effectiveGstRate,
      cessRate: effectiveCessRate,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      cessAmount,
      taxAmount: gst.tax,
      totalItemValue: gst.total,
    };
  });

  const tax = addMoney(addMoney(cgstTotal, sgstTotal), addMoney(igstTotal, cessTotal));
  const safeOther = Math.max(0, roundMoney(otherCharges));
  const preRoundTotal = addMoney(addMoney(subtotal, tax), safeOther);
  const roundedTotal = applyRoundOff ? Math.round(preRoundTotal) : preRoundTotal;
  const roundOff = roundMoney(roundedTotal - preRoundTotal);

  const uniqueRates = Array.from(
    new Set(computedItems.filter((i) => i.gstRate > 0).map((i) => i.gstRate))
  );
  const singleRate = uniqueRates.length === 1 ? uniqueRates[0] : 0;

  return {
    items: computedItems,
    taxType,
    grossSubtotal,
    discountTotal,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    cessTotal,
    tax,
    otherCharges: safeOther,
    preRoundTotal,
    roundOff,
    total: roundedTotal,
    taxBreakup: {
      type: taxType,
      ...(cgstTotal > 0 ? { cgst: { rate: singleRate / 2, amount: cgstTotal } } : {}),
      ...(sgstTotal > 0 ? { sgst: { rate: singleRate / 2, amount: sgstTotal } } : {}),
      ...(igstTotal > 0 ? { igst: { rate: singleRate, amount: igstTotal } } : {}),
      ...(cessTotal > 0 ? { cess: { rate: 0, amount: cessTotal } } : {}),
    },
    hsnSummary: Array.from(hsnMap.values()),
  };
}
