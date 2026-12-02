import { describe, expect, it } from "vitest";
import { computeProfitLossSummary } from "@/src/utils/profitLoss";

describe("Profit & Loss invariants", () => {
  it("maintains openingStock + purchases - closingStock === cogs", () => {
    const summary = computeProfitLossSummary(
      {
        sales: 25000,
        salesReturns: 2000,
        purchases: 15000,
        purchaseReturns: 1000,
        cogsSales: 14000,
        cogsReturns: 1200,
        expenses: 3000,
        taxesPaid: 500,
        inventoryWriteDowns: 200,
      },
      12200
    );

    expect(summary.sales).toBe(23000);
    expect(summary.purchases).toBe(14000);
    expect(summary.cogs).toBe(12800);
    expect(summary.closingStock).toBe(12200);
    // opening = closing + cogs - netPurchases = 12200 + 12800 - 14000 = 11000
    expect(summary.openingStock).toBe(11000);
    expect(
      summary.openingStock + summary.purchases - summary.closingStock
    ).toBe(summary.cogs);

    expect(summary.grossProfit).toBe(10200);
    expect(summary.netProfit).toBe(6500);
    expect(summary.grossMarginPct).toBe(44.35);
  });

  it("handles zero-activity period gracefully", () => {
    const summary = computeProfitLossSummary(
      {
        sales: 0,
        salesReturns: 0,
        purchases: 0,
        purchaseReturns: 0,
        cogsSales: 0,
        cogsReturns: 0,
        expenses: 0,
        taxesPaid: 0,
        inventoryWriteDowns: 0,
      },
      0
    );

    expect(summary).toEqual({
      openingStock: 0,
      purchases: 0,
      closingStock: 0,
      cogs: 0,
      sales: 0,
      grossProfit: 0,
      grossMarginPct: 0,
      expenses: 0,
      taxesPaid: 0,
      inventoryWriteDowns: 0,
      netProfit: 0,
    });
  });
});
