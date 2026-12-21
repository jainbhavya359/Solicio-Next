import { addMoney, roundMoney } from "./money";
import { isValidGSTIN, resolveStateByCode } from "./gstCodes";

export type Gstr2bReadiness = "READY_TO_MATCH" | "INVALID_GSTIN" | "NO_GSTIN_NO_ITC" | "RCM_APPLICABLE";

export interface BookItem {
  name?: string;
  hsnCode?: string;
  uqc?: string;
  unit?: string;
  quantity?: number;
  rate?: number;
  taxableAmount?: number;
  amount?: number;
  gstRate?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  cessAmount?: number;
  totalItemValue?: number;
}

export interface BookHSNRow {
  hsnCode: string;
  gstRate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  cessAmount: number;
  totalTax: number;
}

export interface BookDocumentInput {
  _id?: unknown;
  voucherNo: string;
  date: Date | string;
  type: "Invoice" | "Bill";
  docType?: string;
  supplyType?: string;
  reverseCharge?: string;
  placeOfSupply?: string;
  placeOfSupplyName?: string;
  party?: {
    name?: string;
    legalName?: string;
    taxId?: string;
    state?: string;
    stateCode?: string;
  };
  item?: BookItem;
  items?: BookItem[];
  hsnSummary?: BookHSNRow[];
  grossSubtotal?: number;
  discountTotal?: number;
  subtotal?: number;
  otherCharges?: number;
  roundOff?: number;
  tax?: number;
  taxBreakup?: {
    type?: string;
    cgst?: { amount?: number };
    sgst?: { amount?: number };
    igst?: { amount?: number };
    cess?: { amount?: number };
  };
  total?: number;
  eInvoice?: {
    requested?: boolean;
    status?: string;
    irn?: string;
  };
}

export interface PurchaseRegisterRow {
  id: string;
  voucherNo: string;
  date: string;
  supplierName: string;
  supplierGstin: string;
  supplyType: string;
  placeOfSupply: string;
  reverseCharge: "Y" | "N";
  itemCount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  invoiceTotal: number;
  gstr2bReadiness: Gstr2bReadiness;
  eligibleForItc: boolean;
}

export interface SalesRegisterRow {
  id: string;
  voucherNo: string;
  date: string;
  buyerName: string;
  buyerGstin: string;
  supplyType: string;
  placeOfSupply: string;
  reverseCharge: "Y" | "N";
  itemCount: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  invoiceTotal: number;
  eInvoiceStatus: string;
  irn: string;
}

export interface TaxSummaryBucket {
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  invoiceTotal: number;
  count: number;
}

function emptyBucket(): TaxSummaryBucket {
  return {
    taxableValue: 0,
    cgst: 0,
    sgst: 0,
    igst: 0,
    cess: 0,
    totalTax: 0,
    invoiceTotal: 0,
    count: 0,
  };
}

function formatPos(code?: string, name?: string): string {
  if (code) {
    const resolved = resolveStateByCode(code)?.name || name || "";
    return resolved ? `${code} — ${resolved}` : code;
  }
  return name || "—";
}

function extractTaxComponents(doc: BookDocumentInput) {
  const cgst = roundMoney(Number(doc.taxBreakup?.cgst?.amount || 0));
  const sgst = roundMoney(Number(doc.taxBreakup?.sgst?.amount || 0));
  const igst = roundMoney(Number(doc.taxBreakup?.igst?.amount || 0));
  const cess = roundMoney(Number(doc.taxBreakup?.cess?.amount || 0));
  const breakupSum = addMoney(addMoney(cgst, sgst), addMoney(igst, cess));
  const fallbackTax = roundMoney(Number(doc.tax || 0));
  const totalTax = breakupSum > 0 ? breakupSum : fallbackTax;
  return { cgst, sgst, igst, cess, totalTax };
}

export function classifyGstr2bReadiness({
  supplierGstin,
  reverseCharge,
  totalTax,
}: {
  supplierGstin?: string;
  reverseCharge?: string;
  totalTax: number;
}): { readiness: Gstr2bReadiness; eligibleForItc: boolean } {
  const cleanGstin = (supplierGstin || "").trim().toUpperCase();
  if (reverseCharge === "Y") {
    return { readiness: "RCM_APPLICABLE", eligibleForItc: Boolean(cleanGstin && isValidGSTIN(cleanGstin)) };
  }
  if (!cleanGstin) {
    return { readiness: "NO_GSTIN_NO_ITC", eligibleForItc: false };
  }
  if (!isValidGSTIN(cleanGstin)) {
    return { readiness: "INVALID_GSTIN", eligibleForItc: false };
  }
  return { readiness: "READY_TO_MATCH", eligibleForItc: totalTax > 0 };
}

export function aggregateHSN(docs: BookDocumentInput[]): BookHSNRow[] {
  const map = new Map<string, BookHSNRow>();

  for (const doc of docs) {
    const sourceRows: BookHSNRow[] =
      Array.isArray(doc.hsnSummary) && doc.hsnSummary.length > 0
        ? doc.hsnSummary
        : (() => {
            const list = Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : doc.item ? [doc.item] : [];
            const { cgst, sgst, igst, cess, totalTax } = extractTaxComponents(doc);
            return list.map((it, idx) => ({
              hsnCode: (it.hsnCode || "").trim() || "—",
              gstRate: Number(it.gstRate || 0),
              taxableAmount: roundMoney(Number(it.taxableAmount ?? it.amount ?? 0)),
              cgstAmount: idx === 0 ? cgst : 0,
              sgstAmount: idx === 0 ? sgst : 0,
              igstAmount: idx === 0 ? igst : 0,
              cessAmount: idx === 0 ? cess : 0,
              totalTax: idx === 0 ? totalTax : 0,
            }));
          })();

    for (const row of sourceRows) {
      const code = (row.hsnCode || "").trim() || "—";
      const rate = Number(row.gstRate || 0);
      const key = `${code}::${rate}`;
      const existing = map.get(key) || {
        hsnCode: code,
        gstRate: rate,
        taxableAmount: 0,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
        cessAmount: 0,
        totalTax: 0,
      };
      existing.taxableAmount = addMoney(existing.taxableAmount, Number(row.taxableAmount || 0));
      existing.cgstAmount = addMoney(existing.cgstAmount, Number(row.cgstAmount || 0));
      existing.sgstAmount = addMoney(existing.sgstAmount, Number(row.sgstAmount || 0));
      existing.igstAmount = addMoney(existing.igstAmount, Number(row.igstAmount || 0));
      existing.cessAmount = addMoney(existing.cessAmount, Number(row.cessAmount || 0));
      existing.totalTax = addMoney(existing.totalTax, Number(row.totalTax || 0));
      map.set(key, existing);
    }
  }

  return Array.from(map.values()).sort((a, b) => b.taxableAmount - a.taxableAmount);
}

export function buildBooksSummary({
  purchaseDocs,
  salesDocs,
}: {
  purchaseDocs: BookDocumentInput[];
  salesDocs: BookDocumentInput[];
}) {
  const purchaseTotals = emptyBucket();
  const eligibleItc = emptyBucket();
  const ineligibleItc = emptyBucket();
  let rcmCount = 0;
  let rcmTax = 0;

  const purchaseRegister: PurchaseRegisterRow[] = purchaseDocs.map((doc) => {
    const supplierGstin = (doc.party?.taxId || "").trim().toUpperCase();
    const reverseCharge: "Y" | "N" = doc.reverseCharge === "Y" ? "Y" : "N";
    const { cgst, sgst, igst, cess, totalTax } = extractTaxComponents(doc);
    const taxableValue = roundMoney(Number(doc.subtotal || 0));
    const invoiceTotal = roundMoney(Number(doc.total || 0));
    const { readiness, eligibleForItc } = classifyGstr2bReadiness({
      supplierGstin,
      reverseCharge,
      totalTax,
    });

    purchaseTotals.taxableValue = addMoney(purchaseTotals.taxableValue, taxableValue);
    purchaseTotals.cgst = addMoney(purchaseTotals.cgst, cgst);
    purchaseTotals.sgst = addMoney(purchaseTotals.sgst, sgst);
    purchaseTotals.igst = addMoney(purchaseTotals.igst, igst);
    purchaseTotals.cess = addMoney(purchaseTotals.cess, cess);
    purchaseTotals.totalTax = addMoney(purchaseTotals.totalTax, totalTax);
    purchaseTotals.invoiceTotal = addMoney(purchaseTotals.invoiceTotal, invoiceTotal);
    purchaseTotals.count += 1;

    const target = eligibleForItc ? eligibleItc : ineligibleItc;
    target.taxableValue = addMoney(target.taxableValue, taxableValue);
    target.cgst = addMoney(target.cgst, cgst);
    target.sgst = addMoney(target.sgst, sgst);
    target.igst = addMoney(target.igst, igst);
    target.cess = addMoney(target.cess, cess);
    target.totalTax = addMoney(target.totalTax, totalTax);
    target.invoiceTotal = addMoney(target.invoiceTotal, invoiceTotal);
    target.count += 1;

    if (reverseCharge === "Y") {
      rcmCount += 1;
      rcmTax = addMoney(rcmTax, totalTax);
    }

    const itemCount =
      Array.isArray(doc.items) && doc.items.length > 0 ? doc.items.length : doc.item ? 1 : 0;

    return {
      id: String(doc._id || doc.voucherNo),
      voucherNo: doc.voucherNo,
      date: new Date(doc.date).toISOString(),
      supplierName: doc.party?.legalName || doc.party?.name || "Cash",
      supplierGstin,
      supplyType: doc.supplyType || (supplierGstin ? "B2B" : "B2C"),
      placeOfSupply: formatPos(doc.placeOfSupply, doc.placeOfSupplyName || doc.party?.state),
      reverseCharge,
      itemCount,
      taxableValue,
      cgst,
      sgst,
      igst,
      cess,
      totalTax,
      invoiceTotal,
      gstr2bReadiness: readiness,
      eligibleForItc,
    };
  });

  const salesTotals = emptyBucket();
  let b2bSalesCount = 0;
  let eInvoiceReadyCount = 0;

  const salesRegister: SalesRegisterRow[] = salesDocs.map((doc) => {
    const buyerGstin = (doc.party?.taxId || "").trim().toUpperCase();
    const reverseCharge: "Y" | "N" = doc.reverseCharge === "Y" ? "Y" : "N";
    const { cgst, sgst, igst, cess, totalTax } = extractTaxComponents(doc);
    const taxableValue = roundMoney(Number(doc.subtotal || 0));
    const invoiceTotal = roundMoney(Number(doc.total || 0));
    const supplyType = doc.supplyType || (buyerGstin ? "B2B" : "B2C");
    const eInvoiceStatus = doc.eInvoice?.status || "NOT_APPLICABLE";

    salesTotals.taxableValue = addMoney(salesTotals.taxableValue, taxableValue);
    salesTotals.cgst = addMoney(salesTotals.cgst, cgst);
    salesTotals.sgst = addMoney(salesTotals.sgst, sgst);
    salesTotals.igst = addMoney(salesTotals.igst, igst);
    salesTotals.cess = addMoney(salesTotals.cess, cess);
    salesTotals.totalTax = addMoney(salesTotals.totalTax, totalTax);
    salesTotals.invoiceTotal = addMoney(salesTotals.invoiceTotal, invoiceTotal);
    salesTotals.count += 1;

    if (supplyType === "B2B" || buyerGstin) b2bSalesCount += 1;
    if (eInvoiceStatus === "READY") eInvoiceReadyCount += 1;

    const itemCount =
      Array.isArray(doc.items) && doc.items.length > 0 ? doc.items.length : doc.item ? 1 : 0;

    return {
      id: String(doc._id || doc.voucherNo),
      voucherNo: doc.voucherNo,
      date: new Date(doc.date).toISOString(),
      buyerName: doc.party?.legalName || doc.party?.name || "Cash",
      buyerGstin,
      supplyType,
      placeOfSupply: formatPos(doc.placeOfSupply, doc.placeOfSupplyName || doc.party?.state),
      reverseCharge,
      itemCount,
      taxableValue,
      cgst,
      sgst,
      igst,
      cess,
      totalTax,
      invoiceTotal,
      eInvoiceStatus,
      irn: doc.eInvoice?.irn || "",
    };
  });

  const netGst = {
    cgst: roundMoney(salesTotals.cgst - eligibleItc.cgst),
    sgst: roundMoney(salesTotals.sgst - eligibleItc.sgst),
    igst: roundMoney(salesTotals.igst - eligibleItc.igst),
    cess: roundMoney(salesTotals.cess - eligibleItc.cess),
    total: roundMoney(salesTotals.totalTax - eligibleItc.totalTax),
  };

  return {
    purchaseRegister,
    salesRegister,
    gstSummary: {
      outputTax: salesTotals,
      inputTaxTotal: purchaseTotals,
      eligibleItc,
      ineligibleItc,
      rcm: { count: rcmCount, tax: rcmTax },
      b2bSalesCount,
      eInvoiceReadyCount,
      netGst,
    },
    hsnSummary: {
      sales: aggregateHSN(salesDocs),
      purchases: aggregateHSN(purchaseDocs),
    },
  };
}

/** Escapes CSV cell values safely (prevents formula injection & handles commas/quotes). */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}
