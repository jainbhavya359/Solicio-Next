import crypto from "crypto";
import { addMoney, roundMoney } from "@/src/utils/money";
import {
  isValidGSTIN,
  isValidHSN,
  isValidPincode,
  normalizeUQC,
  resolveStateCode,
} from "@/src/utils/gstCodes";

export interface EInvoiceValidationIssue {
  code: string;
  field: string;
  message: string;
}

export interface EInvoiceSchemaV11 {
  Version: "1.1";
  TranDtls: {
    TaxSch: "GST";
    SupTyp: "B2B" | "SEZWP" | "SEZWOP" | "EXPWP" | "EXPWOP" | "DEXP";
    RegRev: "Y" | "N";
    IgstOnIntra: "Y" | "N";
  };
  DocDtls: {
    Typ: "INV" | "CRN" | "DBN";
    No: string;
    Dt: string; // DD/MM/YYYY
  };
  SellerDtls: {
    Gstin: string;
    LglNm: string;
    TrdNm?: string;
    Addr1: string;
    Addr2?: string;
    Loc: string;
    Pin: number;
    Stcd: string;
    Ph?: string;
    Em?: string;
  };
  BuyerDtls: {
    Gstin: string;
    LglNm: string;
    TrdNm?: string;
    Pos: string;
    Addr1: string;
    Addr2?: string;
    Loc: string;
    Pin: number;
    Stcd: string;
    Ph?: string;
    Em?: string;
  };
  ItemList: Array<{
    SlNo: string;
    PrdDesc: string;
    IsServc: "Y" | "N";
    HsnCd: string;
    Qty: number;
    Unit: string;
    UnitPrice: number;
    TotAmt: number;
    Discount: number;
    AssAmt: number;
    GstRt: number;
    IgstAmt: number;
    CgstAmt: number;
    SgstAmt: number;
    CesRt: number;
    CesAmt: number;
    OthChrg: number;
    TotItemVal: number;
  }>;
  ValDtls: {
    AssVal: number;
    CgstVal: number;
    SgstVal: number;
    IgstVal: number;
    CesVal: number;
    StCesVal: number;
    Discount: number;
    OthChrg: number;
    RndOffAmt: number;
    TotInvVal: number;
  };
}

export interface DocumentForEInvoice {
  voucherNo: string;
  date: Date | string;
  type: "Invoice" | "Bill";
  docType?: "INV" | "CRN" | "DBN" | string;
  supplyType?: string;
  reverseCharge?: string;
  placeOfSupply?: string;
  company?: {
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
  };
  party?: {
    name?: string;
    legalName?: string;
    taxId?: string;
    state?: string;
    stateCode?: string;
    city?: string;
    pincode?: string;
    address?: string;
    addressLine2?: string;
    phone?: string;
    emailAddress?: string;
  };
  item?: {
    name?: string;
    unit?: string;
    uqc?: string;
    hsnCode?: string;
    isService?: boolean;
    quantity?: number;
    rate?: number;
    amount?: number;
    gstRate?: number;
  };
  items?: Array<{
    name?: string;
    unit?: string;
    uqc?: string;
    hsnCode?: string;
    isService?: boolean;
    quantity?: number;
    rate?: number;
    grossAmount?: number;
    discount?: number;
    taxableAmount?: number;
    amount?: number;
    gstRate?: number;
    cessRate?: number;
    cgstAmount?: number;
    sgstAmount?: number;
    igstAmount?: number;
    cessAmount?: number;
    totalItemValue?: number;
  }>;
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
}

/** Returns Indian financial year string (e.g., "2026-27") for a given date. */
export function getIndianFinancialYear(dateInput: Date | string): string {
  const d = new Date(dateInput);
  const year = d.getUTCFullYear();
  const month = d.getUTCMonth(); // 0-indexed (3 = April)
  const startYear = month >= 3 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

/** Formats Date to NIC-required DD/MM/YYYY. */
export function formatNicDate(dateInput: Date | string): string {
  const d = new Date(dateInput);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/**
 * Deterministic 64-char SHA-256 IRN hash matching NIC's official formula:
 * `SHA256(SellerGSTIN + FinancialYear + DocType + DocNo)`
 */
export function computeDeterministicIrn({
  sellerGstin,
  financialYear,
  docType,
  docNo,
}: {
  sellerGstin: string;
  financialYear: string;
  docType: string;
  docNo: string;
}): string {
  const canonical = `${sellerGstin.trim().toUpperCase()}${financialYear}${docType.trim().toUpperCase()}${docNo.trim().toUpperCase()}`;
  return crypto.createHash("sha256").update(canonical, "utf8").digest("hex");
}

const VALID_SUP_TYPES = new Set(["B2B", "SEZWP", "SEZWOP", "EXPWP", "EXPWOP", "DEXP"]);
const DOC_NO_REGEX = /^[A-Z0-9][A-Z0-9/-]{0,15}$/;

/**
 * Transforms a Solicio Document into official NIC e-Invoice Schema v1.1 JSON
 * and returns every validation error before any IRP submission happens.
 */
export function buildEInvoiceSchemaV11(doc: DocumentForEInvoice): {
  valid: boolean;
  payload: EInvoiceSchemaV11;
  issues: EInvoiceValidationIssue[];
  financialYear: string;
} {
  const issues: EInvoiceValidationIssue[] = [];
  const company = doc.company || {};
  const party = doc.party || {};

  const docType = (doc.docType === "CRN" || doc.docType === "DBN" ? doc.docType : "INV") as
    | "INV"
    | "CRN"
    | "DBN";
  const docNo = (doc.voucherNo || "").trim().toUpperCase();
  const financialYear = getIndianFinancialYear(doc.date);

  if (!docNo || docNo.length > 16 || !DOC_NO_REGEX.test(docNo)) {
    issues.push({
      code: "3029",
      field: "DocDtls.No",
      message: "Document number must be 1–16 characters (A–Z, 0–9, /, -) and cannot start with a symbol.",
    });
  }

  const rawSupTyp = (doc.supplyType || "B2B").toUpperCase();
  if (!VALID_SUP_TYPES.has(rawSupTyp)) {
    issues.push({
      code: "3014",
      field: "TranDtls.SupTyp",
      message: `e-Invoice is only applicable for B2B, SEZ, Export, or Deemed Export (got "${rawSupTyp}").`,
    });
  }
  const supTyp = (VALID_SUP_TYPES.has(rawSupTyp) ? rawSupTyp : "B2B") as EInvoiceSchemaV11["TranDtls"]["SupTyp"];
  const isExport = supTyp === "EXPWP" || supTyp === "EXPWOP";

  // Seller validation
  const sellerGstin = (company.gstin || "").trim().toUpperCase();
  if (!sellerGstin || !isValidGSTIN(sellerGstin)) {
    issues.push({
      code: "3028",
      field: "SellerDtls.Gstin",
      message: "Seller GSTIN is missing or fails checksum validation.",
    });
  }
  const sellerStcd =
    resolveStateCode({
      stateCode: company.stateCode,
      gstin: sellerGstin,
      stateName: company.state,
    }) || "00";
  if (sellerStcd === "00") {
    issues.push({
      code: "2172",
      field: "SellerDtls.Stcd",
      message: "Seller 2-digit GST state code is required.",
    });
  }
  const sellerPin = (company.pincode || "").trim();
  if (!isValidPincode(sellerPin)) {
    issues.push({
      code: "2172",
      field: "SellerDtls.Pin",
      message: "Seller 6-digit Indian pincode is required.",
    });
  }
  const sellerLegalName = (company.legalName || company.name || "").trim();
  if (sellerLegalName.length < 3) {
    issues.push({
      code: "2172",
      field: "SellerDtls.LglNm",
      message: "Seller legal name must be at least 3 characters.",
    });
  }
  const sellerAddr1 = (company.address || "").trim();
  if (sellerAddr1.length < 3) {
    issues.push({
      code: "2172",
      field: "SellerDtls.Addr1",
      message: "Seller address line 1 is required in Settings.",
    });
  }
  const sellerLoc = (company.city || "").trim();
  if (sellerLoc.length < 3) {
    issues.push({
      code: "2172",
      field: "SellerDtls.Loc",
      message: "Seller city / location is required in Settings.",
    });
  }

  // Buyer validation
  const buyerGstin = isExport ? "URP" : (party.taxId || "").trim().toUpperCase();
  if (!isExport && (!buyerGstin || !isValidGSTIN(buyerGstin))) {
    issues.push({
      code: "3030",
      field: "BuyerDtls.Gstin",
      message: "Buyer GSTIN is required and must pass checksum validation for domestic B2B/SEZ e-Invoices.",
    });
  }
  const buyerStcd = isExport
    ? "96"
    : resolveStateCode({
        stateCode: party.stateCode,
        gstin: buyerGstin,
        stateName: party.state,
      }) || "00";
  const pos = isExport
    ? "96"
    : resolveStateCode({
        stateCode: doc.placeOfSupply,
        gstin: buyerGstin,
        stateName: party.state,
      }) || buyerStcd;
  if (!isExport && (buyerStcd === "00" || pos === "00")) {
    issues.push({
      code: "2172",
      field: "BuyerDtls.Pos",
      message: "Buyer state code and Place of Supply are required.",
    });
  }
  const buyerPin = isExport ? "999999" : (party.pincode || "").trim();
  if (!isExport && !isValidPincode(buyerPin)) {
    issues.push({
      code: "2172",
      field: "BuyerDtls.Pin",
      message: "Buyer 6-digit pincode is required.",
    });
  }
  const buyerLegalName = (party.legalName || party.name || "").trim();
  if (buyerLegalName.length < 3) {
    issues.push({
      code: "2172",
      field: "BuyerDtls.LglNm",
      message: "Buyer legal name must be at least 3 characters.",
    });
  }
  const buyerAddr1 = (party.address || "").trim();
  if (buyerAddr1.length < 3) {
    issues.push({
      code: "2172",
      field: "BuyerDtls.Addr1",
      message: "Buyer address line 1 is required.",
    });
  }
  const buyerLoc = (party.city || "").trim();
  if (buyerLoc.length < 3) {
    issues.push({
      code: "2172",
      field: "BuyerDtls.Loc",
      message: "Buyer city / location is required.",
    });
  }

  // Line items
  const sourceItems =
    Array.isArray(doc.items) && doc.items.length > 0 ? doc.items : doc.item ? [doc.item] : [];
  if (sourceItems.length === 0) {
    issues.push({
      code: "2154",
      field: "ItemList",
      message: "Invoice must contain at least one line item.",
    });
  }

  let assVal = 0;
  let cgstVal = 0;
  let sgstVal = 0;
  let igstVal = 0;
  let cesVal = 0;

  const itemList: EInvoiceSchemaV11["ItemList"] = sourceItems.map((it, idx) => {
    const qty = Number(it.quantity || 0);
    const rate = roundMoney(Number(it.rate || 0));
    const totAmt = roundMoney(
      "grossAmount" in it && it.grossAmount !== undefined ? Number(it.grossAmount) : qty * rate
    );
    const discount = roundMoney("discount" in it && it.discount !== undefined ? Number(it.discount) : 0);
    const assAmt = roundMoney(
      "taxableAmount" in it && it.taxableAmount !== undefined
        ? Number(it.taxableAmount)
        : it.amount ?? totAmt - discount
    );
    const gstRt = Number(it.gstRate || 0);
    const cesRt = Number("cessRate" in it ? it.cessRate || 0 : 0);
    const cgstAmt = roundMoney("cgstAmount" in it ? Number(it.cgstAmount || 0) : 0);
    const sgstAmt = roundMoney("sgstAmount" in it ? Number(it.sgstAmount || 0) : 0);
    const igstAmt = roundMoney("igstAmount" in it ? Number(it.igstAmount || 0) : 0);
    const cesAmt = roundMoney("cessAmount" in it ? Number(it.cessAmount || 0) : 0);
    const totItemVal = roundMoney(
      "totalItemValue" in it && it.totalItemValue !== undefined
        ? Number(it.totalItemValue)
        : addMoney(assAmt, addMoney(addMoney(cgstAmt, sgstAmt), addMoney(igstAmt, cesAmt)))
    );

    const hsnCd = (it.hsnCode || "").trim();
    if (!isValidHSN(hsnCd)) {
      issues.push({
        code: "2148",
        field: `ItemList[${idx}].HsnCd`,
        message: `Line #${idx + 1} (${it.name || "item"}) requires a valid 4, 6, or 8-digit HSN/SAC code.`,
      });
    }

    assVal = addMoney(assVal, assAmt);
    cgstVal = addMoney(cgstVal, cgstAmt);
    sgstVal = addMoney(sgstVal, sgstAmt);
    igstVal = addMoney(igstVal, igstAmt);
    cesVal = addMoney(cesVal, cesAmt);

    return {
      SlNo: String(idx + 1),
      PrdDesc: (it.name || `Item ${idx + 1}`).slice(0, 300),
      IsServc: it.isService ? "Y" : "N",
      HsnCd: hsnCd,
      Qty: qty,
      Unit: it.uqc || normalizeUQC(it.unit),
      UnitPrice: rate,
      TotAmt: totAmt,
      Discount: discount,
      AssAmt: assAmt,
      GstRt: gstRt,
      IgstAmt: igstAmt,
      CgstAmt: cgstAmt,
      SgstAmt: sgstAmt,
      CesRt: cesRt,
      CesAmt: cesAmt,
      OthChrg: 0,
      TotItemVal: totItemVal,
    };
  });

  const othChrg = roundMoney(Number(doc.otherCharges || 0));
  const rndOffAmt = roundMoney(Number(doc.roundOff || 0));
  const computedInvVal = roundMoney(
    assVal + cgstVal + sgstVal + igstVal + cesVal + othChrg + rndOffAmt
  );
  const totInvVal = doc.total !== undefined ? roundMoney(Number(doc.total)) : computedInvVal;

  if (Math.abs(totInvVal - computedInvVal) > 0.05) {
    issues.push({
      code: "2176",
      field: "ValDtls.TotInvVal",
      message: `Invoice total (₹${totInvVal}) does not match sum of lines + tax + round-off (₹${computedInvVal}).`,
    });
  }

  const payload: EInvoiceSchemaV11 = {
    Version: "1.1",
    TranDtls: {
      TaxSch: "GST",
      SupTyp: supTyp,
      RegRev: doc.reverseCharge === "Y" ? "Y" : "N",
      IgstOnIntra: "N",
    },
    DocDtls: {
      Typ: docType,
      No: docNo,
      Dt: formatNicDate(doc.date),
    },
    SellerDtls: {
      Gstin: sellerGstin,
      LglNm: sellerLegalName,
      ...(company.name && company.name !== sellerLegalName ? { TrdNm: company.name.trim() } : {}),
      Addr1: sellerAddr1,
      ...(company.addressLine2 ? { Addr2: company.addressLine2.trim() } : {}),
      Loc: sellerLoc,
      Pin: sellerPin ? Number(sellerPin) : 0,
      Stcd: sellerStcd,
      ...(company.phone ? { Ph: company.phone.trim() } : {}),
      ...(company.contactEmail ? { Em: company.contactEmail.trim() } : {}),
    },
    BuyerDtls: {
      Gstin: buyerGstin,
      LglNm: buyerLegalName,
      ...(party.name && party.name !== buyerLegalName ? { TrdNm: party.name.trim() } : {}),
      Pos: pos,
      Addr1: buyerAddr1,
      ...(party.addressLine2 ? { Addr2: party.addressLine2.trim() } : {}),
      Loc: buyerLoc,
      Pin: buyerPin ? Number(buyerPin) : 0,
      Stcd: buyerStcd,
      ...(party.phone ? { Ph: party.phone.trim() } : {}),
      ...(party.emailAddress ? { Em: party.emailAddress.trim() } : {}),
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: assVal,
      CgstVal: cgstVal,
      SgstVal: sgstVal,
      IgstVal: igstVal,
      CesVal: cesVal,
      StCesVal: 0,
      Discount: 0,
      OthChrg: othChrg,
      RndOffAmt: rndOffAmt,
      TotInvVal: totInvVal,
    },
  };

  return {
    valid: issues.length === 0,
    payload,
    issues,
    financialYear,
  };
}
