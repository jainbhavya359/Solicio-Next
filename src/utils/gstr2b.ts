import { addMoney, roundMoney } from "./money";
import type { PurchaseRegisterRow } from "./books";

export type Gstr2bDocType = "INV" | "CRN" | "DBN";
export type Gstr2bDecisionStatus = "NONE" | "ACCEPTED" | "HOLD_ITC" | "DISPUTED";

export interface Gstr2bPortalInvoice {
  supplierGstin: string;
  invoiceNo: string;
  invoiceDate: string;
  docType?: Gstr2bDocType;
  pos?: string;
  reverseCharge?: "Y" | "N";
  itcAvailable?: "Y" | "N";
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  invoiceTotal: number;
}

export type ReconStatus =
  | "MATCHED"
  | "PROBABLE_MATCH"
  | "MISMATCHED"
  | "MISSING_IN_2B"
  | "MISSING_IN_BOOKS";

export interface Gstr2bDecisionRecord {
  key: string;
  status: Gstr2bDecisionStatus;
  note?: string;
  updatedAt?: string | Date;
}

export interface Gstr2bReconRow {
  key: string;
  status: ReconStatus;
  docType: Gstr2bDocType;
  supplierGstin: string;
  invoiceNo: string;
  matchedBookInvoiceNo?: string;
  supplierName: string;
  bookDate: string;
  portalDate: string;
  bookTaxable: number;
  portalTaxable: number;
  bookTax: number;
  portalTax: number;
  taxDiff: number; // bookTax - portalTax
  reverseCharge: "Y" | "N";
  itcAvailable: "Y" | "N";
  crossPeriod: boolean;
  decision: Gstr2bDecisionStatus;
  decisionNote?: string;
  note: string;
}

export interface Gstr2bReconSummary {
  rows: Gstr2bReconRow[];
  counts: {
    matched: number;
    probableMatch: number;
    mismatched: number;
    missingIn2b: number;
    missingInBooks: number;
    creditDebitNotes: number;
  };
  totals: {
    matchedItc: number;
    atRiskItc: number; // mismatched + missingIn2b
    unclaimedPortalItc: number; // missingInBooks (excluding ineligible ITC)
    ineligiblePortalItc: number;
  };
}

export function normalizeInvoiceKey(gstin: string, invoiceNo: string): string {
  const g = (gstin || "").trim().toUpperCase();
  const n = (invoiceNo || "").trim().toUpperCase().replace(/\s+/g, "");
  return `${g}|${n}`;
}

/**
 * Aggressive invoice-number normalization for fuzzy matching:
 * strips separators (`/`, `-`, `_`, spaces) and leading zeros inside numeric segments.
 * Example: "PUR/2026-27/001" -> "PUR2026271"
 */
export function normalizeFuzzyInvoiceNo(invoiceNo: string): string {
  return (invoiceNo || "")
    .trim()
    .toUpperCase()
    // Strip leading zeros inside each numeric segment BEFORE removing separators
    .replace(/\d+/g, (digits) => String(Number(digits)))
    .replace(/[^A-Z0-9]/g, "");
}

export function normalizeFuzzyKey(gstin: string, invoiceNo: string): string {
  const g = (gstin || "").trim().toUpperCase();
  return `${g}|${normalizeFuzzyInvoiceNo(invoiceNo)}`;
}

function parseDocType(raw: unknown): Gstr2bDocType {
  const v = String(raw || "INV").trim().toUpperCase();
  if (v === "C" || v === "CRN" || v === "CREDIT" || v === "CREDIT NOTE") return "CRN";
  if (v === "D" || v === "DBN" || v === "DEBIT" || v === "DEBIT NOTE") return "DBN";
  return "INV";
}

function parseYesNo(raw: unknown, defaultVal: "Y" | "N"): "Y" | "N" {
  if (raw === undefined || raw === null || raw === "") return defaultVal;
  const v = String(raw).trim().toUpperCase();
  if (v === "Y" || v === "YES" || v === "TRUE" || v === "1") return "Y";
  if (v === "N" || v === "NO" || v === "FALSE" || v === "0") return "N";
  return defaultVal;
}

function normalizeDateToYMD(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // DD-MM-YYYY or DD/MM/YYYY (standard Indian GST portal format)
  const dmy = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return s;
}

function parseNumericCell(raw: unknown): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : 0;
  const cleaned = String(raw || "").replace(/[₹,\s]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Splits a single CSV/TSV line respecting quoted values and escaped quotes ("").
 */
function splitDelimitedLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function normalizeHeaderName(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function pickHeaderIndex(headers: string[], aliases: string[]): number {
  const normalized = headers.map(normalizeHeaderName);
  for (const alias of aliases) {
    const idx = normalized.indexOf(normalizeHeaderName(alias));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parses CSV or TSV (e.g., exported from GST Portal Excel, Tally, Zoho, or copy-pasted directly from Excel).
 */
export function parseGstr2bCsv(text: string): Gstr2bPortalInvoice[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length < 2) return [];

  const firstLine = lines[0];
  const tabCount = (firstLine.match(/\t/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = tabCount >= commaCount && tabCount > 0 ? "\t" : ",";

  const headers = splitDelimitedLine(firstLine, delimiter);
  const idxGstin = pickHeaderIndex(headers, [
    "Supplier GSTIN",
    "GSTIN of supplier",
    "GSTIN",
    "CTIN",
    "Party GSTIN",
  ]);
  const idxInvNo = pickHeaderIndex(headers, [
    "Invoice No",
    "Invoice number",
    "Bill No",
    "Voucher No",
    "inum",
    "ntnum",
    "Note No",
  ]);
  const idxDate = pickHeaderIndex(headers, [
    "Invoice Date",
    "Bill Date",
    "Date",
    "dt",
    "ntdt",
  ]);
  const idxDocType = pickHeaderIndex(headers, ["Doc Type", "Note Type", "nttyp", "Type"]);
  const idxPos = pickHeaderIndex(headers, ["Place of Supply", "POS"]);
  const idxRcm = pickHeaderIndex(headers, ["RCM", "Reverse Charge", "Supply Attract Reverse Charge", "rev"]);
  const idxItc = pickHeaderIndex(headers, ["ITC Available", "ITC Eligibility", "itcavl"]);
  const idxTaxable = pickHeaderIndex(headers, ["Taxable Value", "Taxable", "txval", "Assessable Value"]);
  const idxCgst = pickHeaderIndex(headers, ["CGST", "Central Tax", "camt"]);
  const idxSgst = pickHeaderIndex(headers, ["SGST", "State/UT Tax", "UTGST", "samt"]);
  const idxIgst = pickHeaderIndex(headers, ["IGST", "Integrated Tax", "iamt"]);
  const idxCess = pickHeaderIndex(headers, ["Cess", "csamt"]);
  const idxTotal = pickHeaderIndex(headers, ["Invoice Total", "Invoice Value", "Total", "val"]);

  if (idxGstin === -1 || idxInvNo === -1) return [];

  const invoices: Gstr2bPortalInvoice[] = [];

  for (let i = 1; i < lines.length; i++) {
    const row = splitDelimitedLine(lines[i], delimiter);
    const supplierGstin = (row[idxGstin] || "").trim().toUpperCase();
    const invoiceNo = (row[idxInvNo] || "").trim();
    if (!supplierGstin || !invoiceNo) continue;

    const docType = idxDocType !== -1 ? parseDocType(row[idxDocType]) : "INV";
    const sign = docType === "CRN" ? -1 : 1;

    const taxableValue = roundMoney(Math.abs(idxTaxable !== -1 ? parseNumericCell(row[idxTaxable]) : 0) * sign);
    const cgst = roundMoney(Math.abs(idxCgst !== -1 ? parseNumericCell(row[idxCgst]) : 0) * sign);
    const sgst = roundMoney(Math.abs(idxSgst !== -1 ? parseNumericCell(row[idxSgst]) : 0) * sign);
    const igst = roundMoney(Math.abs(idxIgst !== -1 ? parseNumericCell(row[idxIgst]) : 0) * sign);
    const cess = roundMoney(Math.abs(idxCess !== -1 ? parseNumericCell(row[idxCess]) : 0) * sign);
    const totalTax = addMoney(addMoney(cgst, sgst), addMoney(igst, cess));
    const rawTotal = idxTotal !== -1 ? parseNumericCell(row[idxTotal]) : 0;
    const invoiceTotal =
      rawTotal !== 0
        ? roundMoney(Math.abs(rawTotal) * sign)
        : roundMoney(taxableValue + totalTax);

    invoices.push({
      supplierGstin,
      invoiceNo,
      invoiceDate: idxDate !== -1 ? normalizeDateToYMD(row[idxDate]) : "",
      docType,
      pos: idxPos !== -1 ? String(row[idxPos] || "").trim() : "",
      reverseCharge: idxRcm !== -1 ? parseYesNo(row[idxRcm], "N") : "N",
      itcAvailable: idxItc !== -1 ? parseYesNo(row[idxItc], "Y") : "Y",
      taxableValue,
      cgst,
      sgst,
      igst,
      cess,
      totalTax,
      invoiceTotal,
    });
  }

  return invoices;
}

/**
 * Parses either:
 *  1. Official GST Portal GSTR-2B JSON (`docdata.b2b` AND `docdata.cdnr` credit/debit notes), OR
 *  2. Simplified array of `{ supplierGstin, invoiceNo, invoiceDate, taxableValue, cgst, sgst, igst, cess }`
 */
export function parseGstr2bJson(raw: unknown): Gstr2bPortalInvoice[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === "object"))
      .map((r) => {
        const docType = parseDocType(r.docType ?? r.nttyp);
        const sign = docType === "CRN" ? -1 : 1;
        const taxableValue = roundMoney(Math.abs(Number(r.taxableValue ?? r.txval ?? 0)) * sign);
        const cgst = roundMoney(Math.abs(Number(r.cgst ?? r.camt ?? 0)) * sign);
        const sgst = roundMoney(Math.abs(Number(r.sgst ?? r.samt ?? 0)) * sign);
        const igst = roundMoney(Math.abs(Number(r.igst ?? r.iamt ?? 0)) * sign);
        const cess = roundMoney(Math.abs(Number(r.cess ?? r.csamt ?? 0)) * sign);
        const totalTax = addMoney(addMoney(cgst, sgst), addMoney(igst, cess));
        return {
          supplierGstin: String(r.supplierGstin ?? r.ctin ?? "").trim().toUpperCase(),
          invoiceNo: String(r.invoiceNo ?? r.inum ?? r.ntnum ?? "").trim(),
          invoiceDate: normalizeDateToYMD(r.invoiceDate ?? r.dt ?? r.ntdt),
          docType,
          pos: String(r.pos ?? "").trim(),
          reverseCharge: parseYesNo(r.reverseCharge ?? r.rev, "N"),
          itcAvailable: parseYesNo(r.itcAvailable ?? r.itcavl, "Y"),
          taxableValue,
          cgst,
          sgst,
          igst,
          cess,
          totalTax,
          invoiceTotal: roundMoney(
            Number(r.invoiceTotal ?? r.val ?? Math.abs(taxableValue + totalTax)) *
              (r.invoiceTotal !== undefined || r.val !== undefined ? sign : 1)
          ),
        };
      })
      .filter((r) => r.supplierGstin && r.invoiceNo);
  }

  if (raw && typeof raw === "object") {
    const root = raw as Record<string, unknown>;
    const dataObj = (root.data && typeof root.data === "object"
      ? root.data
      : root) as Record<string, unknown>;
    const docData = (dataObj.docdata && typeof dataObj.docdata === "object"
      ? dataObj.docdata
      : dataObj) as Record<string, unknown>;

    const invoices: Gstr2bPortalInvoice[] = [];

    // 1. Parse B2B invoices (`docdata.b2b`)
    const b2bList = Array.isArray(docData.b2b) ? docData.b2b : [];
    for (const supplier of b2bList) {
      if (!supplier || typeof supplier !== "object") continue;
      const s = supplier as Record<string, unknown>;
      const ctin = String(s.ctin || "").trim().toUpperCase();
      const invs = Array.isArray(s.inv) ? s.inv : [];

      for (const inv of invs) {
        if (!inv || typeof inv !== "object") continue;
        const i = inv as Record<string, unknown>;
        const items = Array.isArray(i.items) ? i.items : [];
        let taxableValue = 0;
        let cgst = 0;
        let sgst = 0;
        let igst = 0;
        let cess = 0;

        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const it = item as Record<string, unknown>;
          taxableValue = addMoney(taxableValue, Number(it.txval || 0));
          cgst = addMoney(cgst, Number(it.cgst ?? it.camt ?? 0));
          sgst = addMoney(sgst, Number(it.sgst ?? it.samt ?? 0));
          igst = addMoney(igst, Number(it.igst ?? it.iamt ?? 0));
          cess = addMoney(cess, Number(it.cess ?? it.csamt ?? 0));
        }

        const totalTax = addMoney(addMoney(cgst, sgst), addMoney(igst, cess));
        invoices.push({
          supplierGstin: ctin,
          invoiceNo: String(i.inum || "").trim(),
          invoiceDate: normalizeDateToYMD(i.dt),
          docType: "INV",
          pos: String(i.pos || "").trim(),
          reverseCharge: parseYesNo(i.rev, "N"),
          itcAvailable: parseYesNo(i.itcavl, "Y"),
          taxableValue,
          cgst,
          sgst,
          igst,
          cess,
          totalTax,
          invoiceTotal: roundMoney(Number(i.val ?? taxableValue + totalTax)),
        });
      }
    }

    // 2. Parse Credit & Debit Notes (`docdata.cdnr`)
    const cdnrList = Array.isArray(docData.cdnr) ? docData.cdnr : [];
    for (const supplier of cdnrList) {
      if (!supplier || typeof supplier !== "object") continue;
      const s = supplier as Record<string, unknown>;
      const ctin = String(s.ctin || "").trim().toUpperCase();
      const notes = Array.isArray(s.nt) ? s.nt : [];

      for (const note of notes) {
        if (!note || typeof note !== "object") continue;
        const n = note as Record<string, unknown>;
        const docType = parseDocType(n.typ ?? n.nttyp ?? "CRN");
        const sign = docType === "CRN" ? -1 : 1;
        const items = Array.isArray(n.items) ? n.items : [];
        let taxableValue = 0;
        let cgst = 0;
        let sgst = 0;
        let igst = 0;
        let cess = 0;

        for (const item of items) {
          if (!item || typeof item !== "object") continue;
          const it = item as Record<string, unknown>;
          taxableValue = addMoney(taxableValue, Number(it.txval || 0) * sign);
          cgst = addMoney(cgst, Number(it.cgst ?? it.camt ?? 0) * sign);
          sgst = addMoney(sgst, Number(it.sgst ?? it.samt ?? 0) * sign);
          igst = addMoney(igst, Number(it.igst ?? it.iamt ?? 0) * sign);
          cess = addMoney(cess, Number(it.cess ?? it.csamt ?? 0) * sign);
        }

        const totalTax = addMoney(addMoney(cgst, sgst), addMoney(igst, cess));
        invoices.push({
          supplierGstin: ctin,
          invoiceNo: String(n.ntnum || n.inum || "").trim(),
          invoiceDate: normalizeDateToYMD(n.dt ?? n.ntdt),
          docType,
          pos: String(n.pos || "").trim(),
          reverseCharge: parseYesNo(n.rev, "N"),
          itcAvailable: parseYesNo(n.itcavl, "Y"),
          taxableValue,
          cgst,
          sgst,
          igst,
          cess,
          totalTax,
          invoiceTotal: roundMoney(
            n.val !== undefined ? Math.abs(Number(n.val)) * sign : taxableValue + totalTax
          ),
        });
      }
    }

    return invoices;
  }

  return [];
}

/**
 * Generates a realistic sample GSTR-2B dataset from the user's current Purchase Register
 * demonstrating matched, mismatched, fuzzy match, ineligible ITC, credit note, and missing-in-books.
 */
export function buildSampleGstr2b(purchases: PurchaseRegisterRow[]): Gstr2bPortalInvoice[] {
  const b2b = purchases.filter((p) => p.gstr2bReadiness === "READY_TO_MATCH");
  const sample: Gstr2bPortalInvoice[] = b2b.map((p, idx) => {
    const taxOffset = idx === 1 ? 500 : 0;
    const adjustedIgst = p.igst > 0 ? p.igst + taxOffset : 0;
    const adjustedCgst = p.igst === 0 && p.cgst > 0 ? p.cgst + taxOffset / 2 : p.cgst;
    const adjustedSgst = p.igst === 0 && p.sgst > 0 ? p.sgst + taxOffset / 2 : p.sgst;
    const totalTax = addMoney(
      addMoney(adjustedCgst, adjustedSgst),
      addMoney(adjustedIgst, p.cess)
    );

    // Format 3rd bill slightly differently to demonstrate fuzzy matching
    const formattedNo =
      idx === 2 ? p.voucherNo.replaceAll("-", "/") : p.voucherNo;

    return {
      supplierGstin: p.supplierGstin,
      invoiceNo: formattedNo,
      invoiceDate: p.date.slice(0, 10),
      docType: "INV",
      reverseCharge: p.reverseCharge,
      itcAvailable: "Y",
      taxableValue: p.taxableValue,
      cgst: adjustedCgst,
      sgst: adjustedSgst,
      igst: adjustedIgst,
      cess: p.cess,
      totalTax,
      invoiceTotal: roundMoney(p.taxableValue + totalTax),
    };
  });

  // Extra portal-only invoice for MISSING_IN_BOOKS + one-click Record Bill demo
  sample.push({
    supplierGstin: "27AABCU9603R1ZN",
    invoiceNo: "DEMO-2B-ONLY-01",
    invoiceDate: new Date().toISOString().slice(0, 10),
    docType: "INV",
    pos: "27",
    reverseCharge: "N",
    itcAvailable: "Y",
    taxableValue: 10000,
    cgst: 0,
    sgst: 0,
    igst: 1800,
    cess: 0,
    totalTax: 1800,
    invoiceTotal: 11800,
  });

  return sample;
}

/**
 * Reconciles Solicio B2B Purchase Register rows (supports ±1 month cross-period window)
 * against GSTR-2B supplier filings including exact match, fuzzy probable match,
 * credit/debit notes (`cdnr`), RCM/ineligible ITC flags, and saved user decisions.
 */
export function reconcilePurchaseBooksWithGstr2b(
  purchases: PurchaseRegisterRow[],
  portalInvoices: Gstr2bPortalInvoice[],
  tolerance = 1,
  options?: {
    targetPeriod?: string; // YYYY-MM (used to flag cross-period matches)
    decisions?: Gstr2bDecisionRecord[];
  }
): Gstr2bReconSummary {
  const b2bBooks = purchases.filter((p) => p.gstr2bReadiness === "READY_TO_MATCH");
  const targetPeriod = options?.targetPeriod;

  const decisionMap = new Map<string, Gstr2bDecisionRecord>();
  for (const d of options?.decisions ?? []) {
    decisionMap.set(d.key, d);
  }

  const exactPortalMap = new Map<string, Gstr2bPortalInvoice>();
  const fuzzyPortalMap = new Map<string, Gstr2bPortalInvoice[]>();

  for (const inv of portalInvoices) {
    const exactKey = normalizeInvoiceKey(inv.supplierGstin, inv.invoiceNo);
    exactPortalMap.set(exactKey, inv);

    const fuzzyKey = normalizeFuzzyKey(inv.supplierGstin, inv.invoiceNo);
    const list = fuzzyPortalMap.get(fuzzyKey) ?? [];
    list.push(inv);
    fuzzyPortalMap.set(fuzzyKey, list);
  }

  const matchedPortalExactKeys = new Set<string>();
  const rows: Gstr2bReconRow[] = [];

  let matched = 0;
  let probableMatch = 0;
  let mismatched = 0;
  let missingIn2b = 0;
  let missingInBooks = 0;
  let creditDebitNotes = 0;
  let matchedItc = 0;
  let atRiskItc = 0;
  let unclaimedPortalItc = 0;
  let ineligiblePortalItc = 0;

  for (const book of b2bBooks) {
    const bookDate = book.date.slice(0, 10);
    const bookExactKey = normalizeInvoiceKey(book.supplierGstin, book.voucherNo);
    const exactPortal = exactPortalMap.get(bookExactKey);

    let portal: Gstr2bPortalInvoice | undefined = exactPortal;
    let isFuzzy = false;

    if (!portal) {
      const candidates = (fuzzyPortalMap.get(normalizeFuzzyKey(book.supplierGstin, book.voucherNo)) ?? [])
        .filter((c) => !matchedPortalExactKeys.has(normalizeInvoiceKey(c.supplierGstin, c.invoiceNo)));
      if (candidates.length === 1) {
        portal = candidates[0];
        isFuzzy = true;
      }
    }

    if (!portal) {
      // Only flag book bills from the target period as MISSING_IN_2B when a targetPeriod is specified;
      // adjacent-month bills without a portal match belong to their own month's reconciliation.
      if (targetPeriod && !bookDate.startsWith(targetPeriod)) continue;

      missingIn2b++;
      atRiskItc = addMoney(atRiskItc, book.totalTax);
      const saved = decisionMap.get(bookExactKey);
      rows.push({
        key: bookExactKey,
        status: "MISSING_IN_2B",
        docType: "INV",
        supplierGstin: book.supplierGstin,
        invoiceNo: book.voucherNo,
        supplierName: book.supplierName,
        bookDate,
        portalDate: "—",
        bookTaxable: book.taxableValue,
        portalTaxable: 0,
        bookTax: book.totalTax,
        portalTax: 0,
        taxDiff: book.totalTax,
        reverseCharge: book.reverseCharge,
        itcAvailable: "Y",
        crossPeriod: false,
        decision: saved?.status ?? "NONE",
        decisionNote: saved?.note,
        note: "Supplier has not reported this bill in GSTR-2B yet. Follow up before claiming ITC.",
      });
      continue;
    }

    const portalExactKey = normalizeInvoiceKey(portal.supplierGstin, portal.invoiceNo);
    matchedPortalExactKeys.add(portalExactKey);

    const docType = portal.docType ?? "INV";
    if (docType !== "INV") creditDebitNotes++;

    const crossPeriod = Boolean(
      targetPeriod &&
        (!bookDate.startsWith(targetPeriod) ||
          (portal.invoiceDate && !portal.invoiceDate.startsWith(targetPeriod)))
    );

    const taxableDiff = roundMoney(book.taxableValue - portal.taxableValue);
    const taxDiff = roundMoney(book.totalTax - portal.totalTax);
    const saved = decisionMap.get(bookExactKey);
    const flags: string[] = [];
    if (portal.reverseCharge === "Y") flags.push("RCM");
    if (portal.itcAvailable === "N") flags.push("ITC Ineligible in 2B");
    if (crossPeriod) flags.push("Cross-period match");
    const flagSuffix = flags.length ? ` [${flags.join(" · ")}]` : "";

    const amountsMatch =
      Math.abs(taxableDiff) <= tolerance && Math.abs(taxDiff) <= tolerance;

    if (isFuzzy && amountsMatch) {
      probableMatch++;
      matchedItc = addMoney(matchedItc, portal.itcAvailable === "N" ? 0 : book.totalTax);
      rows.push({
        key: bookExactKey,
        status: "PROBABLE_MATCH",
        docType,
        supplierGstin: book.supplierGstin,
        invoiceNo: portal.invoiceNo,
        matchedBookInvoiceNo: book.voucherNo,
        supplierName: book.supplierName,
        bookDate,
        portalDate: portal.invoiceDate,
        bookTaxable: book.taxableValue,
        portalTaxable: portal.taxableValue,
        bookTax: book.totalTax,
        portalTax: portal.totalTax,
        taxDiff,
        reverseCharge: portal.reverseCharge ?? book.reverseCharge,
        itcAvailable: portal.itcAvailable ?? "Y",
        crossPeriod,
        decision: saved?.status ?? "NONE",
        decisionNote: saved?.note,
        note: `Matched ${book.voucherNo} ↔ ${portal.invoiceNo} after ignoring separators/leading zeros. Please verify.${flagSuffix}`,
      });
    } else if (amountsMatch) {
      matched++;
      matchedItc = addMoney(matchedItc, portal.itcAvailable === "N" ? 0 : book.totalTax);
      rows.push({
        key: bookExactKey,
        status: "MATCHED",
        docType,
        supplierGstin: book.supplierGstin,
        invoiceNo: book.voucherNo,
        supplierName: book.supplierName,
        bookDate,
        portalDate: portal.invoiceDate,
        bookTaxable: book.taxableValue,
        portalTaxable: portal.taxableValue,
        bookTax: book.totalTax,
        portalTax: portal.totalTax,
        taxDiff,
        reverseCharge: portal.reverseCharge ?? book.reverseCharge,
        itcAvailable: portal.itcAvailable ?? "Y",
        crossPeriod,
        decision: saved?.status ?? "NONE",
        decisionNote: saved?.note,
        note: `Matched within ₹${tolerance} tolerance.${flagSuffix}`,
      });
    } else {
      mismatched++;
      atRiskItc = addMoney(atRiskItc, Math.abs(taxDiff));
      rows.push({
        key: bookExactKey,
        status: "MISMATCHED",
        docType,
        supplierGstin: book.supplierGstin,
        invoiceNo: book.voucherNo,
        matchedBookInvoiceNo: isFuzzy ? book.voucherNo : undefined,
        supplierName: book.supplierName,
        bookDate,
        portalDate: portal.invoiceDate,
        bookTaxable: book.taxableValue,
        portalTaxable: portal.taxableValue,
        bookTax: book.totalTax,
        portalTax: portal.totalTax,
        taxDiff,
        reverseCharge: portal.reverseCharge ?? book.reverseCharge,
        itcAvailable: portal.itcAvailable ?? "Y",
        crossPeriod,
        decision: saved?.status ?? "NONE",
        decisionNote: saved?.note,
        note: `Difference of ₹${Math.abs(taxDiff).toLocaleString("en-IN")} in tax. Verify invoice with supplier.${flagSuffix}`,
      });
    }
  }

  for (const portal of portalInvoices) {
    const portalKey = normalizeInvoiceKey(portal.supplierGstin, portal.invoiceNo);
    if (matchedPortalExactKeys.has(portalKey)) continue;

    const docType = portal.docType ?? "INV";
    if (docType !== "INV") creditDebitNotes++;

    missingInBooks++;
    if (portal.itcAvailable === "N") {
      ineligiblePortalItc = addMoney(ineligiblePortalItc, portal.totalTax);
    } else {
      unclaimedPortalItc = addMoney(unclaimedPortalItc, portal.totalTax);
    }

    const saved = decisionMap.get(portalKey);
    const note =
      docType === "CRN"
        ? "Supplier Credit Note in GSTR-2B reduces eligible ITC. Record Purchase Return in Solicio."
        : docType === "DBN"
          ? "Supplier Debit Note in GSTR-2B adds ITC. Record debit adjustment in Solicio."
          : portal.itcAvailable === "N"
            ? "Marked ITC Ineligible in GSTR-2B (blocked credit / late filing)."
            : "Present in GSTR-2B but missing in your Purchase Register. Click Record bill to claim ITC.";

    rows.push({
      key: portalKey,
      status: "MISSING_IN_BOOKS",
      docType,
      supplierGstin: portal.supplierGstin,
      invoiceNo: portal.invoiceNo,
      supplierName: "— (Not in Solicio)",
      bookDate: "—",
      portalDate: portal.invoiceDate,
      bookTaxable: 0,
      portalTaxable: portal.taxableValue,
      bookTax: 0,
      portalTax: portal.totalTax,
      taxDiff: roundMoney(-portal.totalTax),
      reverseCharge: portal.reverseCharge ?? "N",
      itcAvailable: portal.itcAvailable ?? "Y",
      crossPeriod: false,
      decision: saved?.status ?? "NONE",
      decisionNote: saved?.note,
      note,
    });
  }

  return {
    rows,
    counts: {
      matched,
      probableMatch,
      mismatched,
      missingIn2b,
      missingInBooks,
      creditDebitNotes,
    },
    totals: {
      matchedItc,
      atRiskItc,
      unclaimedPortalItc,
      ineligiblePortalItc,
    },
  };
}
