import { describe, expect, it } from "vitest";
import { calculateEMI } from "@/src/utils/emiCal";

describe("EMI calculation", () => {
  it("handles zero interest rate with simple principal division", () => {
    const res = calculateEMI({ principal: 12000, annualRate: 0, tenureMonths: 12 });
    expect(res.emi).toBe(1000);
    expect(res.totalPayable).toBe(12000);
    expect(res.totalInterest).toBe(0);
  });

  it("calculates reducing-balance EMI and preserves totalPayable - principal = totalInterest", () => {
    const res = calculateEMI({ principal: 100000, annualRate: 12, tenureMonths: 12 });
    expect(res.emi).toBe(8884.88);
    expect(res.totalPayable).toBe(106618.56);
    expect(res.totalInterest).toBe(6618.56);
    expect(Number((res.totalPayable - 100000).toFixed(2))).toBe(res.totalInterest);
  });

  it("returns zeroes for non-positive principal or tenure", () => {
    expect(calculateEMI({ principal: 0, annualRate: 10, tenureMonths: 12 })).toEqual({
      emi: 0,
      totalPayable: 0,
      totalInterest: 0,
    });
    expect(calculateEMI({ principal: 5000, annualRate: 10, tenureMonths: 0 })).toEqual({
      emi: 0,
      totalPayable: 0,
      totalInterest: 0,
    });
  });
});
