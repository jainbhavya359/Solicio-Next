import { describe, expect, it } from "vitest";
import {
  normalizeFuzzyInvoiceNo,
  parseGstr2bCsv,
  parseGstr2bJson,
  reconcilePurchaseBooksWithGstr2b,
} from "@/src/utils/gstr2b";
import type { PurchaseRegisterRow } from "@/src/utils/books";

function makeBook(overrides: Partial<PurchaseRegisterRow>): PurchaseRegisterRow {
  return {
    id: "1",
    voucherNo: "PUR-2026-001",
    date: "2026-12-10T00:00:00Z",
    supplierName: "Acme Supplies",
    supplierGstin: "27AAPFU0939F1ZV",
    supplyType: "B2B",
    placeOfSupply: "27 — Maharashtra",
    reverseCharge: "N",
    itemCount: 1,
    taxableValue: 10000,
    cgst: 900,
    sgst: 900,
    igst: 0,
    cess: 0,
    totalTax: 1800,
    invoiceTotal: 11800,
    gstr2bReadiness: "READY_TO_MATCH",
    eligibleForItc: true,
    ...overrides,
  };
}

describe("Optimized GSTR-2B parsing, fuzzy matching & reconciliation", () => {
  it("normalizes invoice numbers for fuzzy matching", () => {
    expect(normalizeFuzzyInvoiceNo("PUR/2026-27/0001")).toBe("PUR2026271");
    expect(normalizeFuzzyInvoiceNo("pur 2026 27 1")).toBe("PUR2026271");
  });

  it("parses CSV and TSV (pasted from Excel) including quoted numbers and DD-MM-YYYY dates", () => {
    const csv = [
      'Supplier GSTIN,Invoice No,Invoice Date,Taxable Value,CGST,SGST,IGST,RCM,ITC Available',
      '"27AAPFU0939F1ZV","INV/001","15-12-2026","10,000.00","900","900","0","N","Y"',
      '"29AABCU9603R1ZJ","CRN-01","16/12/2026","2000","0","0","360","N","N"',
    ].join("\n");

    const parsed = parseGstr2bCsv(csv);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].invoiceDate).toBe("2026-12-15");
    expect(parsed[0].taxableValue).toBe(10000);
    expect(parsed[0].totalTax).toBe(1800);
    expect(parsed[1].itcAvailable).toBe("N");

    const tsv = [
      "CTIN\tinum\tdt\tDoc Type\ttxval\tiamt",
      "27AAPFU0939F1ZV\tCN-9\t18-12-2026\tCRN\t1000\t180",
    ].join("\n");
    const parsedTsv = parseGstr2bCsv(tsv);
    expect(parsedTsv).toHaveLength(1);
    expect(parsedTsv[0].docType).toBe("CRN");
    expect(parsedTsv[0].totalTax).toBe(-180);
  });

  it("parses official GST Portal JSON with both docdata.b2b and docdata.cdnr", () => {
    const parsed = parseGstr2bJson({
      data: {
        docdata: {
          b2b: [
            {
              ctin: "27AAPFU0939F1ZV",
              inv: [
                {
                  inum: "PUR/2026/001",
                  dt: "12-12-2026",
                  rev: "Y",
                  itcavl: "Y",
                  val: 11800,
                  items: [{ txval: 10000, cgst: 900, sgst: 900, igst: 0, cess: 0 }],
                },
              ],
            },
          ],
          cdnr: [
            {
              ctin: "27AAPFU0939F1ZV",
              nt: [
                {
                  ntnum: "CN-100",
                  typ: "C",
                  dt: "14-12-2026",
                  val: 2360,
                  items: [{ txval: 2000, cgst: 0, sgst: 0, igst: 360, cess: 0 }],
                },
              ],
            },
          ],
        },
      },
    });

    expect(parsed).toHaveLength(2);
    expect(parsed[0].reverseCharge).toBe("Y");
    expect(parsed[1].docType).toBe("CRN");
    expect(parsed[1].totalTax).toBe(-360);
    expect(parsed[1].invoiceTotal).toBe(-2360);
  });

  it("detects PROBABLE_MATCH, cross-period matches, ineligible ITC, CRN, and applies saved decisions", () => {
    const books: PurchaseRegisterRow[] = [
      // Fuzzy match (PUR-2026-001 vs PUR/2026/1)
      makeBook({ id: "1", voucherNo: "PUR-2026-001", date: "2026-12-10T00:00:00Z" }),
      // Cross-period match: booked in Nov, reported in Dec GSTR-2B
      makeBook({ id: "2", voucherNo: "NOV-99", date: "2026-11-30T00:00:00Z" }),
      // Adjacent-month unmatched bill -> should NOT pollute Dec's MISSING_IN_2B count
      makeBook({ id: "3", voucherNo: "NOV-OTHER", date: "2026-11-05T00:00:00Z" }),
    ];

    const portal = [
      {
        supplierGstin: "27AAPFU0939F1ZV",
        invoiceNo: "PUR/2026/1",
        invoiceDate: "2026-12-10",
        docType: "INV" as const,
        reverseCharge: "N" as const,
        itcAvailable: "Y" as const,
        taxableValue: 10000,
        cgst: 900,
        sgst: 900,
        igst: 0,
        cess: 0,
        totalTax: 1800,
        invoiceTotal: 11800,
      },
      {
        supplierGstin: "27AAPFU0939F1ZV",
        invoiceNo: "NOV-99",
        invoiceDate: "2026-12-05",
        docType: "INV" as const,
        reverseCharge: "N" as const,
        itcAvailable: "Y" as const,
        taxableValue: 10000,
        cgst: 900,
        sgst: 900,
        igst: 0,
        cess: 0,
        totalTax: 1800,
        invoiceTotal: 11800,
      },
      {
        supplierGstin: "27AAPFU0939F1ZV",
        invoiceNo: "CN-100",
        invoiceDate: "2026-12-14",
        docType: "CRN" as const,
        reverseCharge: "N" as const,
        itcAvailable: "Y" as const,
        taxableValue: -2000,
        cgst: 0,
        sgst: 0,
        igst: -360,
        cess: 0,
        totalTax: -360,
        invoiceTotal: -2360,
      },
      {
        supplierGstin: "29AABCU9603R1ZJ",
        invoiceNo: "BLOCKED-1",
        invoiceDate: "2026-12-15",
        docType: "INV" as const,
        reverseCharge: "N" as const,
        itcAvailable: "N" as const,
        taxableValue: 5000,
        cgst: 450,
        sgst: 450,
        igst: 0,
        cess: 0,
        totalTax: 900,
        invoiceTotal: 5900,
      },
    ];

    const recon = reconcilePurchaseBooksWithGstr2b(books, portal, 1, {
      targetPeriod: "2026-12",
      decisions: [{ key: "27AAPFU0939F1ZV|PUR-2026-001", status: "ACCEPTED" }],
    });

    expect(recon.counts).toEqual({
      matched: 1,
      probableMatch: 1,
      mismatched: 0,
      missingIn2b: 0,
      missingInBooks: 2,
      creditDebitNotes: 1,
    });
    expect(recon.totals.matchedItc).toBe(3600);
    expect(recon.totals.ineligiblePortalItc).toBe(900);
    expect(recon.totals.unclaimedPortalItc).toBe(-360);

    const fuzzyRow = recon.rows.find((r) => r.status === "PROBABLE_MATCH");
    expect(fuzzyRow?.decision).toBe("ACCEPTED");
    expect(fuzzyRow?.matchedBookInvoiceNo).toBe("PUR-2026-001");

    const crossRow = recon.rows.find((r) => r.invoiceNo === "NOV-99");
    expect(crossRow?.crossPeriod).toBe(true);
  });
});
