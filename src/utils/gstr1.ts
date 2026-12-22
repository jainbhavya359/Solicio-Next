import { addMoney, roundMoney } from "./money";
import { isValidGSTIN, resolveStateCode } from "./gstCodes";
import type { BookDocumentInput } from "./books";

export interface Gstr1B2BInvoice {
  inum: string;
  idt: string; // DD-MM-YYYY
  val: number;
  pos: string; // 2-digit state code
  rchrg: "Y" | "N";
  inv_typ: "R" | "SEWP" | "SEWOP" | "DE";
  irn?: string;
  itms: Array<{
    num: number;
    itm_det: {
      rt: number;
      txval: number;
      iamt: number;
      camt: number;
      samt: number;
      csamt: number;
    };
  }>;
}

export interface Gstr1JsonPayload {
  gstin: string;
  fp: string; // MMYYYY
  gt: number;
  cur_gt: number;
  mode: "SOLICIO_OFFLINE_EXPORT";
  generatedAt: string;
  b2b: Array<{
    ctin: string;
    inv: Gstr1B2BInvoice[];
  }>;
  b2cs: Array<{
    sply_ty: "INTRA" | "INTER";
    pos: string;
    typ: "OE";
    rt: number;
    txval: number;
    iamt: number;
    camt: number;
    samt: number;
    csamt: number;
  }>;
  hsn: {
    data: Array<{
      num: number;
      hsn_sc: string;
      uqc: string;
      qty: number;
      val: number;
      txval: number;
      iamt: number;
      camt: number;
      samt: number;
      csamt: number;
      rt: number;
    }>;
  };
  doc_issue: {
    totalIssued: number;
    cancelled: number;
    netIssued: number;
  };
}

function formatGstrDate(input: Date | string): string {
  const d = new Date(input);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = d.getUTCFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function formatFilingPeriod(fromDate: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(fromDate.trim());
  if (match) return `${match[2]}${match[1]}`;
  const d = new Date(fromDate);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${mm}${d.getFullYear()}`;
}

/**
 * Builds a GST Portal Offline Tool-compatible GSTR-1 JSON payload from Solicio Sales Invoices.
 * Groups registered B2B invoices under `b2b[]`, aggregates unregistered B2C supplies under `b2cs[]`,
 * and rolls up HSN/SAC totals under `hsn.data[]`.
 */
export function buildGstr1Json(params: {
  sellerGstin?: string;
  sellerStateCode?: string;
  fromDate: string;
  salesDocs: BookDocumentInput[];
}): Gstr1JsonPayload {
  const sellerGstin = (params.sellerGstin || "").trim().toUpperCase();
  const sellerState =
    resolveStateCode({ stateCode: params.sellerStateCode, gstin: sellerGstin }) || "";

  const b2bMap = new Map<string, Gstr1B2BInvoice[]>();
  const b2csMap = new Map<
    string,
    {
      sply_ty: "INTRA" | "INTER";
      pos: string;
      rt: number;
      txval: number;
      iamt: number;
      camt: number;
      samt: number;
      csamt: number;
    }
  >();
  const hsnMap = new Map<
    string,
    {
      hsn_sc: string;
      uqc: string;
      qty: number;
      val: number;
      txval: number;
      iamt: number;
      camt: number;
      samt: number;
      csamt: number;
      rt: number;
    }
  >();

  let totalIssued = 0;
  let cancelled = 0;

  for (const doc of params.salesDocs) {
    totalIssued++;
    if (doc.eInvoice?.status === "CANCELLED") {
      cancelled++;
      continue;
    }

    const buyerGstin = (doc.party?.taxId || "").trim().toUpperCase();
    const pos =
      resolveStateCode({
        stateCode: doc.placeOfSupply || doc.party?.stateCode,
        gstin: buyerGstin,
        stateName: doc.placeOfSupplyName || doc.party?.state,
      }) || sellerState || "00";

    const lines =
      Array.isArray(doc.items) && doc.items.length > 0
        ? doc.items
        : doc.item
          ? [doc.item]
          : [];

    const isB2B =
      isValidGSTIN(buyerGstin) &&
      (doc.supplyType === "B2B" ||
        doc.supplyType === "SEZWP" ||
        doc.supplyType === "SEZWOP" ||
        !doc.supplyType);

    // Rate-bucketed item details per invoice (standard GSTR-1 format)
    const rateMap = new Map<
      number,
      { txval: number; iamt: number; camt: number; samt: number; csamt: number }
    >();

    for (const line of lines) {
      const rt = Number(line.gstRate || 0);
      const txval = roundMoney(Number(line.taxableAmount ?? line.amount ?? 0));
      const iamt = roundMoney(Number(line.igstAmount || 0));
      const camt = roundMoney(Number(line.cgstAmount || 0));
      const samt = roundMoney(Number(line.sgstAmount || 0));
      const csamt = roundMoney(Number(line.cessAmount || 0));
      const lineTotal = roundMoney(
        Number(line.totalItemValue ?? txval + iamt + camt + samt + csamt)
      );

      const prevRate = rateMap.get(rt) ?? {
        txval: 0,
        iamt: 0,
        camt: 0,
        samt: 0,
        csamt: 0,
      };
      rateMap.set(rt, {
        txval: addMoney(prevRate.txval, txval),
        iamt: addMoney(prevRate.iamt, iamt),
        camt: addMoney(prevRate.camt, camt),
        samt: addMoney(prevRate.samt, samt),
        csamt: addMoney(prevRate.csamt, csamt),
      });

      const hsnCode = (line.hsnCode || "NA").trim() || "NA";
      const uqc = (line.uqc || "OTH").trim().toUpperCase();
      const hsnKey = `${hsnCode}|${uqc}|${rt}`;
      const prevHsn = hsnMap.get(hsnKey) ?? {
        hsn_sc: hsnCode,
        uqc,
        qty: 0,
        val: 0,
        txval: 0,
        iamt: 0,
        camt: 0,
        samt: 0,
        csamt: 0,
        rt,
      };
      hsnMap.set(hsnKey, {
        ...prevHsn,
        qty: Number((prevHsn.qty + Number(line.quantity || 0)).toFixed(3)),
        val: addMoney(prevHsn.val, lineTotal),
        txval: addMoney(prevHsn.txval, txval),
        iamt: addMoney(prevHsn.iamt, iamt),
        camt: addMoney(prevHsn.camt, camt),
        samt: addMoney(prevHsn.samt, samt),
        csamt: addMoney(prevHsn.csamt, csamt),
      });
    }

    // Fallback if legacy doc had no item-level tax breakup
    if (rateMap.size === 0) {
      const txval = roundMoney(Number(doc.subtotal || 0));
      const iamt = roundMoney(Number(doc.taxBreakup?.igst?.amount || 0));
      const camt = roundMoney(Number(doc.taxBreakup?.cgst?.amount || 0));
      const samt = roundMoney(Number(doc.taxBreakup?.sgst?.amount || 0));
      const csamt = roundMoney(Number(doc.taxBreakup?.cess?.amount || 0));
      rateMap.set(0, { txval, iamt, camt, samt, csamt });
    }

    if (isB2B) {
      const invType =
        doc.supplyType === "SEZWP"
          ? "SEWP"
          : doc.supplyType === "SEZWOP"
            ? "SEWOP"
            : "R";

      const invEntry: Gstr1B2BInvoice = {
        inum: doc.voucherNo,
        idt: formatGstrDate(doc.date),
        val: roundMoney(Number(doc.total || 0)),
        pos,
        rchrg: doc.reverseCharge === "Y" ? "Y" : "N",
        inv_typ: invType,
        ...(doc.eInvoice?.status === "GENERATED" && doc.eInvoice?.irn
          ? { irn: doc.eInvoice.irn }
          : {}),
        itms: Array.from(rateMap.entries()).map(([rt, d], idx) => ({
          num: (idx + 1) * 100 + Math.round(rt),
          itm_det: { rt, ...d },
        })),
      };

      const existing = b2bMap.get(buyerGstin) ?? [];
      existing.push(invEntry);
      b2bMap.set(buyerGstin, existing);
    } else {
      const sply_ty: "INTRA" | "INTER" =
        sellerState && pos === sellerState ? "INTRA" : "INTER";

      for (const [rt, d] of rateMap.entries()) {
        const key = `${sply_ty}|${pos}|${rt}`;
        const prev = b2csMap.get(key) ?? {
          sply_ty,
          pos,
          rt,
          txval: 0,
          iamt: 0,
          camt: 0,
          samt: 0,
          csamt: 0,
        };
        b2csMap.set(key, {
          ...prev,
          txval: addMoney(prev.txval, d.txval),
          iamt: addMoney(prev.iamt, d.iamt),
          camt: addMoney(prev.camt, d.camt),
          samt: addMoney(prev.samt, d.samt),
          csamt: addMoney(prev.csamt, d.csamt),
        });
      }
    }
  }

  return {
    gstin: sellerGstin || "URP",
    fp: formatFilingPeriod(params.fromDate),
    gt: 0,
    cur_gt: 0,
    mode: "SOLICIO_OFFLINE_EXPORT",
    generatedAt: new Date().toISOString(),
    b2b: Array.from(b2bMap.entries()).map(([ctin, inv]) => ({ ctin, inv })),
    b2cs: Array.from(b2csMap.values()).map((r) => ({ ...r, typ: "OE" as const })),
    hsn: {
      data: Array.from(hsnMap.values()).map((h, i) => ({
        num: i + 1,
        ...h,
      })),
    },
    doc_issue: {
      totalIssued,
      cancelled,
      netIssued: Math.max(0, totalIssued - cancelled),
    },
  };
}
