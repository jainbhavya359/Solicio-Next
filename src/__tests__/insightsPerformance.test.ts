import { beforeEach, describe, expect, it, vi } from "vitest";
import { after, NextRequest } from "next/server";
import { GET as valuation } from "@/src/app/api/stock-valuation/route";
import { POST as telemetry } from "@/src/app/api/telemetry/event/route";
import { fetchValuationComparison } from "@/src/lib/api/businessInsights";

const { aggregate, info } = vi.hoisted(() => ({ aggregate: vi.fn(), info: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: vi.fn(),
}));
vi.mock("@tracedock-dev/nextjs", () => ({ withTelemetry: (handler: unknown) => handler }));
vi.mock("@/src/dbConfig/dbConnection", () => ({ default: vi.fn() }));
vi.mock("@/src/lib/auth/session", () => ({
  requireAuthenticatedBusiness: async () => ({ ok: true, email: "shop@example.com" }),
}));
vi.mock("@/src/models/StockLayerModel", () => ({ StockLayer: { aggregate } }));
vi.mock("@/src/lib/telemetry/logger", () => ({ logger: { info } }));

describe("dashboard request performance", () => {
  beforeEach(() => vi.clearAllMocks());

  it("gets two valuations in one tenant-scoped query and excludes later products from opening", async () => {
    aggregate.mockReturnValueOnce({
      option: async () => [
        { _id: { product: "Rice", unit: "kg" }, quantity: 3, totalValue: 25,
          comparisonQty: 1, comparisonValue: 5 },
        { _id: { product: "Oil", unit: "L" }, quantity: 1, totalValue: 90,
          comparisonQty: 0, comparisonValue: 0 },
      ],
    });
    const res = await valuation(new NextRequest(
      "http://localhost/api/stock-valuation?date=2026-12-27&compareDate=2026-11-27"
    ));
    expect(aggregate).toHaveBeenCalledTimes(1);
    const [pipeline] = aggregate.mock.calls[0];
    expect(pipeline[0].$match).toEqual({
      email: "shop@example.com", qtyRemaining: { $gt: 0 },
      date: { $lt: new Date("2026-12-27T18:30:00Z") },
    });
    expect(pipeline[1].$group.comparisonQuantities.$push.$cond[0]).toEqual({
      $lt: ["$date", new Date("2026-11-27T18:30:00Z")],
    });
    const result = await res.json();
    expect(result.count).toBe(2);
    expect(result.items[0]).toMatchObject({ quantity: 3, rate: 8.33, value: 25 });
    expect(result.comparison).toEqual({
      asOf: "2026-11-27", count: 1,
      items: [{ product: "Rice", unit: "kg", quantity: 1, rate: 5, value: 5 }],
    });
  });

  it("rejects invalid comparison dates before reading layers", async () => {
    const res = await valuation(new NextRequest(
      "http://localhost/api/stock-valuation?date=2026-12-27&compareDate=invalid"
    ));
    expect(res.status).toBe(400);
    expect(aggregate).not.toHaveBeenCalled();
  });

  it("uses one cancellable request and reuses equal-date results", async () => {
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items: [] }) });
    vi.stubGlobal("fetch", fetch);
    try {
      const signal = new AbortController().signal;
      const data = await fetchValuationComparison("shop@example.com", "2026-12-27", "2026-12-27", signal);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch.mock.calls[0][0]).not.toContain("compareDate");
      expect(fetch.mock.calls[0][1].signal).toBe(signal);
      expect(data.opening).toBe(data.closing);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("validates telemetry before scheduling one post-response write", async () => {
    const post = (body: string) => telemetry(new Request("http://localhost/api/telemetry/event", {
      method: "POST", body,
    }));
    expect((await post("{")).status).toBe(400);
    expect(after).not.toHaveBeenCalled();
    expect((await post(JSON.stringify({ event_type: "page_view" }))).status).toBe(200);
    expect(info).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
    const [write] = vi.mocked(after).mock.calls[0];
    if (typeof write === "function") await write();
    expect(info).toHaveBeenCalledWith({ event_type: "page_view" }, "Frontend Event: page_view");
  });
});
