import { describe, expect, it } from "vitest";
import {
  buildBooksSummary,
  classifyGstr2bReadiness,
  escapeCsvCell,
} from "@/src/utils/books";

describe("Books of accounts & GSTR-2B readiness", () => {
  it("classifies purchase bills for GSTR-2B matching and ITC eligibility", () => {
    expect(
      classifyGstr2bReadiness({ supplierGstin: "27AAPFU0939F1ZV", reverseCharge: "N", totalTax: 180 })
    ).toEqual({ readiness: "READY_TO_MATCH", eligibleForItc: true });

    expect(
      classifyGstr2bReadiness({ supplierGstin: "", reverseCharge: "N", totalTax: 180 })
    ).toEqual({ readiness: "NO_GSTIN_NO_ITC", eligibleForItc: false });

    expect(
      classifyGstr2bReadiness({ supplierGstin: "27AAPFU0939F1Z0", reverseCharge: "N", totalTax: 180 })
    ).toEqual({ readiness: "INVALID_GSTIN", eligibleForItc: false });

    expect(
      classifyGstr2bReadiness({ supplierGstin: "27AAPFU0939F1ZV", reverseCharge: "Y", totalTax: 180 })
    ).toEqual({ readiness: "RCM_APPLICABLE", eligibleForItc: true });
  });

  it("handles empty books gracefully", () => {
    const res = buildBooksSummary({ purchaseDocs: [], salesDocs: [] });
    expect(res.purchaseRegister).toHaveLength(0);
    expect(res.salesRegister).toHaveLength(0);
    expect(res.gstSummary.netGst.total).toBe(0);
    expect(res.hsnSummary.sales).toHaveLength(0);
  });

  it("computes eligible ITC, output GST, net payable, and HSN summary accurately", () => {
    const res = buildBooksSummary({
      purchaseDocs: [
        {
          voucherNo: "PUR-1",
          date: "2026-12-10",
          type: "Bill",
          supplyType: "B2B",
          placeOfSupply: "27",
          party: { name: "Alpha Supplies", taxId: "27AAPFU0939F1ZV" },
          subtotal: 1000,
          tax: 180,
          taxBreakup: { type: "CGST_SGST", cgst: { amount: 90 }, sgst: { amount: 90 } },
          total: 1180,
          hsnSummary: [
            { hsnCode: "8517", gstRate: 18, taxableAmount: 1000, cgstAmount: 90, sgstAmount: 90, igstAmount: 0, cessAmount: 0, totalTax: 180 },
          ],
        },
        {
          voucherNo: "PUR-2",
          date: "2026-12-11",
          type: "Bill",
          supplyType: "B2C",
          party: { name: "Local Unregistered" },
          subtotal: 500,
          tax: 90,
          taxBreakup: { type: "CGST_SGST", cgst: { amount: 45 }, sgst: { amount: 45 } },
          total: 590,
        },
      ],
      salesDocs: [
        {
          voucherNo: "SAL-1",
          date: "2026-12-12",
          type: "Invoice",
          supplyType: "B2B",
          placeOfSupply: "27",
          party: { name: "Beta Corp", taxId: "27AAPFU0939F1ZV" },
          subtotal: 2000,
          tax: 360,
          taxBreakup: { type: "CGST_SGST", cgst: { amount: 180 }, sgst: { amount: 180 } },
          total: 2360,
          eInvoice: { requested: true, status: "READY" },
          hsnSummary: [
            { hsnCode: "8517", gstRate: 18, taxableAmount: 2000, cgstAmount: 180, sgstAmount: 180, igstAmount: 0, cessAmount: 0, totalTax: 360 },
          ],
        },
      ],
    });

    // Only registered B2B bill PUR-1 counts toward eligible ITC (180, NOT 270)
    expect(res.gstSummary.eligibleItc.totalTax).toBe(180);
    expect(res.gstSummary.ineligibleItc.count).toBe(1);
    expect(res.gstSummary.outputTax.totalTax).toBe(360);
    expect(res.gstSummary.netGst.total).toBe(180);
    expect(res.gstSummary.netGst.cgst).toBe(90);
    expect(res.gstSummary.netGst.sgst).toBe(90);
    expect(res.gstSummary.b2bSalesCount).toBe(1);
    expect(res.gstSummary.eInvoiceReadyCount).toBe(1);
    expect(res.hsnSummary.sales[0].hsnCode).toBe("8517");
    expect(res.hsnSummary.purchases[0].hsnCode).toBe("8517");
  });

  it("escapes CSV cells and prevents spreadsheet formula injection", () => {
    expect(escapeCsvCell('Hello, "World"')).toBe('"Hello, ""World"""');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe('"\'=SUM(A1:A2)"');
    expect(escapeCsvCell(1250.5)).toBe('"1250.5"');
  });
});
