import { describe, expect, it } from "vitest";
import { calculateCompositeStockFromMap } from "@/src/utils/compositeStock";

describe("composite stock calculation", () => {
  it("computes minimum buildable bundles across recipe ingredients", () => {
    const qtyMap = new Map<string, number>([
      ["ing-1", 25], // enough for 12 (needs 2 each)
      ["ing-2", 9],  // enough for 3 (needs 3 each) -> bottleneck
    ]);

    const available = calculateCompositeStockFromMap(
      {
        recipe: [
          { productId: "ing-1", qtyRequired: 2 },
          { productId: "ing-2", qtyRequired: 3 },
        ],
      },
      qtyMap
    );

    expect(available).toBe(3);
  });

  it("returns 0 when any ingredient is missing or empty recipe", () => {
    const qtyMap = new Map<string, number>([["ing-1", 10]]);

    expect(
      calculateCompositeStockFromMap(
        {
          recipe: [
            { productId: "ing-1", qtyRequired: 1 },
            { productId: "ing-2", qtyRequired: 1 },
          ],
        },
        qtyMap
      )
    ).toBe(0);

    expect(calculateCompositeStockFromMap({ recipe: [] }, qtyMap)).toBe(0);
  });
});
