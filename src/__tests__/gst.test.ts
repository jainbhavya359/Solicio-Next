import { describe, expect, it } from "vitest";
import { computeGST } from "@/src/utils/gst";

describe("GST calculation", () => {
  it("returns zero tax when rate is 0", () => {
    const res = computeGST({
      amount: 1000,
      rate: 0,
      companyState: "Maharashtra",
      partyState: "Maharashtra",
    });
    expect(res).toEqual({
      type: "NONE",
      tax: 0,
      total: 1000,
      breakup: null,
    });
  });

  it("splits intra-state tax into CGST + SGST with exact sum invariant", () => {
    // 5% of 100.50 = 5.025 -> rounded 5.03 (odd number of paise!)
    const res = computeGST({
      amount: 100.5,
      rate: 5,
      companyState: "  maharashtra ",
      partyState: "Maharashtra",
    });
    expect(res.type).toBe("CGST_SGST");
    expect(res.tax).toBe(5.03);
    expect(res.total).toBe(105.53);
    expect(res.breakup?.cgst?.amount).toBe(2.52);
    expect(res.breakup?.sgst?.amount).toBe(2.51);
    expect(
      Number(
        ((res.breakup?.cgst?.amount ?? 0) + (res.breakup?.sgst?.amount ?? 0)).toFixed(2)
      )
    ).toBe(res.tax);
  });

  it("applies IGST for inter-state or missing party state", () => {
    const interState = computeGST({
      amount: 2000,
      rate: 18,
      companyState: "Delhi",
      partyState: "Karnataka",
    });
    expect(interState.type).toBe("IGST");
    expect(interState.tax).toBe(360);
    expect(interState.total).toBe(2360);
    expect(interState.breakup?.igst?.amount).toBe(360);

    const missingState = computeGST({
      amount: 1000,
      rate: 12,
      companyState: "Delhi",
    });
    expect(missingState.type).toBe("IGST");
    expect(missingState.tax).toBe(120);
  });
});
