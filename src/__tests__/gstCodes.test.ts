import { describe, expect, it } from "vitest";
import {
  isValidGSTIN,
  isValidHSN,
  isValidPincode,
  normalizeUQC,
  numberToIndianWords,
  resolveStateCode,
} from "@/src/utils/gstCodes";
import { computeInvoiceTotals } from "@/src/utils/gst";

describe("GST codes & Rule 46 helpers", () => {
  it("resolves 2-digit state codes with proper priority", () => {
    expect(resolveStateCode({ stateCode: "29", gstin: "27AAAAA0000A1Z5", stateName: "Delhi" })).toBe("29");
    expect(resolveStateCode({ gstin: "27AAAAA0000A1Z5", stateName: "Delhi" })).toBe("27");
    expect(resolveStateCode({ stateName: "  maharashtra " })).toBe("27");
    expect(resolveStateCode({ stateName: "MH" })).toBe("27");
    expect(resolveStateCode({ stateName: "07 - Delhi" })).toBe("07");
  });

  it("normalizes units to NIC 3-letter UQC codes", () => {
    expect(normalizeUQC("Pcs")).toBe("PCS");
    expect(normalizeUQC("kg")).toBe("KGS");
    expect(normalizeUQC("Litre")).toBe("LTR");
    expect(normalizeUQC("boxes")).toBe("BOX");
    expect(normalizeUQC("mystery-unit")).toBe("OTH");
  });

  it("validates GSTIN checksum, pincode, and HSN codes", () => {
    // Valid sample GSTIN (mod-36 checksum verified)
    expect(isValidGSTIN("27AAPFU0939F1ZV")).toBe(true);
    expect(isValidGSTIN("27AAPFU0939F1Z0")).toBe(false);
    expect(isValidGSTIN("INVALID")).toBe(false);
    expect(isValidPincode("400001")).toBe(true);
    expect(isValidPincode("000001")).toBe(false);
    expect(isValidHSN("8517")).toBe(true);
    expect(isValidHSN("85171300")).toBe(true);
    expect(isValidHSN("123")).toBe(false);
  });

  it("converts INR amounts to Indian numbering words", () => {
    expect(numberToIndianWords(0)).toBe("INR Zero Only");
    expect(numberToIndianWords(1250)).toBe("INR One Thousand Two Hundred Fifty Only");
    expect(numberToIndianWords(125000.5)).toBe("INR One Lakh Twenty Five Thousand and Fifty Paise Only");
  });

  it("computes multi-item invoice totals, HSN summary, discount, and round-off", () => {
    const res = computeInvoiceTotals({
      lines: [
        { name: "Phone", unit: "Pcs", hsnCode: "8517", quantity: 2, rate: 1000, discount: 100, gstRate: 18 },
        { name: "Case", unit: "Pcs", hsnCode: "3926", quantity: 1, rate: 250.3, discount: 0, gstRate: 18 },
      ],
      companyStateCode: "27",
      placeOfSupply: "27",
      supplyType: "B2B",
      otherCharges: 0,
      applyRoundOff: true,
      isGstRegistered: true,
    });

    expect(res.taxType).toBe("CGST_SGST");
    expect(res.grossSubtotal).toBe(2250.3);
    expect(res.discountTotal).toBe(100);
    expect(res.subtotal).toBe(2150.3);
    expect(res.hsnSummary).toHaveLength(2);
    expect(res.cgstTotal + res.sgstTotal).toBeCloseTo(res.tax, 2);
    expect(Number.isInteger(res.total)).toBe(true);
    expect(res.total).toBe(Math.round(res.preRoundTotal));
  });

  it("forces zero tax for non-GST sellers and SEZWOP supplies", () => {
    const nonGst = computeInvoiceTotals({
      lines: [{ name: "Item", unit: "Pcs", quantity: 1, rate: 500, gstRate: 18 }],
      isGstRegistered: false,
    });
    expect(nonGst.taxType).toBe("NONE");
    expect(nonGst.tax).toBe(0);
    expect(nonGst.total).toBe(500);

    const sezNoPay = computeInvoiceTotals({
      lines: [{ name: "Export Item", unit: "Pcs", quantity: 1, rate: 500, gstRate: 18 }],
      supplyType: "SEZWOP",
      isGstRegistered: true,
    });
    expect(sezNoPay.taxType).toBe("NONE");
    expect(sezNoPay.tax).toBe(0);
  });
});
