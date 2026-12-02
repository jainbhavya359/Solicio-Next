import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { calculateFIFO, FIFOLayer } from "@/src/utils/fifo";

function makeLayer(qtyRemaining: number, rate: number): FIFOLayer {
  return {
    _id: new Types.ObjectId(),
    qtyRemaining,
    rate,
  };
}

describe("FIFO costing", () => {
  it("consumes oldest layers first and builds accurate update ops", () => {
    const l1 = makeLayer(5, 100);
    const l2 = makeLayer(10, 120);
    const res = calculateFIFO([l1, l2], 8);

    expect(res.cogs).toBe(5 * 100 + 3 * 120);
    expect(res.breakup).toEqual([
      { layerId: l1._id, qty: 5, rate: 100 },
      { layerId: l2._id, qty: 3, rate: 120 },
    ]);
    expect(res.updates).toHaveLength(2);
    expect(res.updates[0].updateOne.update.$inc.qtyRemaining).toBe(-5);
    expect(res.updates[1].updateOne.update.$inc.qtyRemaining).toBe(-3);
  });

  it("skips empty layers without touching them", () => {
    const empty = makeLayer(0, 999);
    const l1 = makeLayer(4, 50);
    const res = calculateFIFO([empty, l1], 4);

    expect(res.cogs).toBe(200);
    expect(res.updates).toHaveLength(1);
    expect(res.updates[0].updateOne.filter._id).toBe(l1._id);
  });

  it("throws INSUFFICIENT_STOCK when available qty is short", () => {
    const l1 = makeLayer(3, 100);
    expect(() => calculateFIFO([l1], 5)).toThrow("INSUFFICIENT_STOCK");
  });
});
