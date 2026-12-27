import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockAuth, mockCurrentUser, mockRedis } = vi.hoisted(() => ({
  mockAuth: vi.fn(),
  mockCurrentUser: vi.fn(),
  mockRedis: {
    get: vi.fn(),
    mget: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
    incr: vi.fn(),
  },
}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: mockAuth,
  currentUser: mockCurrentUser,
}));

vi.mock("@upstash/redis", () => ({
  Redis: vi.fn(() => mockRedis),
}));

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  after: vi.fn(),
}));

import { after } from "next/server";

vi.mock("@/src/dbConfig/dbConnection", () => ({
  default: vi.fn(),
}));

import {
  requireAuthenticatedBusiness,
  resetAuthEmailCacheForTests,
  resolveAuthenticatedEmail,
} from "@/src/lib/auth/session";
import {
  bumpLedgerCacheVersion,
  CACHE_KEYS,
  getOrSetCache,
  resetRedisClientForTests,
} from "@/src/lib/cache/redis";
import {
  aggregatePnlTotals,
  buildSalesTrendPayload,
  percentChange,
} from "@/src/lib/services/overview";
import { formatBusinessDateYMD } from "@/src/utils/dates";

describe("overview optimization helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAuthEmailCacheForTests();
    resetRedisClientForTests();
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "test-token";
  });

  it("formats IST business dates across UTC midnight boundaries", () => {
    // 2026-12-22 19:00 UTC === 2026-12-23 00:30 IST
    const lateUtc = new Date("2026-12-22T19:00:00.000Z");
    expect(formatBusinessDateYMD(lateUtc)).toBe("2026-12-23");
  });

  it("computes KPI percent changes safely for zero and positive baselines", () => {
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(500, 0)).toBe(100);
    expect(percentChange(150, 100)).toBe(50);
    expect(percentChange(80, 100)).toBe(-20);
  });

  it("builds accurate sales trend timelines, margins, and empty fallbacks", () => {
    const empty = buildSalesTrendPayload({
      effectiveFrom: "2026-12-15",
      effectiveTo: "2026-12-17",
      dayCount: 3,
      rawDaily: [],
      topProducts: [],
      stockValue: 0,
    });
    expect(empty.timeline).toHaveLength(3);
    expect(empty.summary?.totalSales).toBe(0);
    expect(empty.summary?.orderCount).toBe(0);

    const populated = buildSalesTrendPayload({
      effectiveFrom: "2026-12-15",
      effectiveTo: "2026-12-16",
      dayCount: 2,
      rawDaily: [
        { _id: { day: "2026-12-15" }, sales: 1000, qty: 2, cost: 600, orders: 1 },
        { _id: { day: "2026-12-16" }, sales: 2000, qty: 4, cost: 1200, orders: 2 },
      ],
      topProducts: [{ _id: "Widget", sales: 3000, qty: 6 }],
      stockValue: 5000,
    });

    expect(populated.summary?.totalSales).toBe(3000);
    expect(populated.summary?.totalProfit).toBe(1200);
    expect(populated.summary?.orderCount).toBe(3);
    expect(populated.summary?.avgDailySales).toBe(1500);
    expect(populated.growth).toEqual({ percentage: 100, direction: "up" });
    expect(populated.profitability).toEqual({ grossMargin: 40, profitPerUnit: 200 });
    expect(populated.risks).toContain("Revenue depends on one product");
  });

  it("accumulates P&L ledger rows consistently with reversals and returns", () => {
    const totals = aggregatePnlTotals([
      { _id: { voucherType: "Sale", isReversal: false }, amount: 10000, costAmount: 6000 },
      { _id: { voucherType: "SaleReturn", isReversal: false }, amount: 1000, costAmount: 600 },
      { _id: { voucherType: "SaleReturn", isReversal: true }, amount: -500, costAmount: -300 },
      { _id: { voucherType: "Purchase", isReversal: false }, amount: 8000, costAmount: 0 },
      { _id: { voucherType: "PurchaseReturn", isReversal: true }, amount: -400, costAmount: 0 },
      { _id: { voucherType: "Expense", isReversal: false }, amount: 500, costAmount: 0 },
      { _id: { voucherType: "TaxPayment", isReversal: false }, amount: 200, costAmount: 0 },
      { _id: { voucherType: "StockWriteOff", isReversal: false }, amount: 100, costAmount: 0 },
    ]);

    expect(totals.sales).toBe(10000);
    expect(totals.salesReturns).toBe(1500);
    expect(totals.cogsSales).toBe(6000);
    expect(totals.cogsReturns).toBe(900);
    expect(totals.purchases).toBe(8000);
    expect(totals.purchaseReturns).toBe(400);
    expect(totals.expenses).toBe(500);
    expect(totals.taxesPaid).toBe(200);
    expect(totals.inventoryWriteDowns).toBe(100);
  });

  it("reads email directly from verified Clerk sessionClaims without calling currentUser", async () => {
    mockAuth.mockResolvedValue({
      userId: "user_1",
      sessionClaims: { email: "Owner@Example.com" },
    });

    const resolved = await resolveAuthenticatedEmail();
    expect(resolved).toEqual({ userId: "user_1", email: "Owner@Example.com" });
    expect(mockCurrentUser).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent currentUser lookups and preserves tenant isolation", async () => {
    mockAuth.mockResolvedValue({ userId: "user_2", sessionClaims: {} });
    mockCurrentUser.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                primaryEmailAddress: { emailAddress: "biz@example.com" },
              }),
            15
          )
        )
    );

    const results = await Promise.all(
      Array.from({ length: 8 }, () => requireAuthenticatedBusiness("biz@example.com"))
    );

    expect(results.every((r) => r.ok)).toBe(true);
    expect(mockCurrentUser).toHaveBeenCalledTimes(1);

    const forbidden = await requireAuthenticatedBusiness("other@example.com");
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) {
      expect(forbidden.response.status).toBe(403);
    }
    // Cached result reused for subsequent check too
    expect(mockCurrentUser).toHaveBeenCalledTimes(1);
  });

  it("isolates versioned overview cache keys by business, revision, range, and IST day", async () => {
    mockRedis.mget.mockResolvedValueOnce(["4", { revision: 4, data: { total: 10 } }]);
    mockRedis.incr.mockResolvedValue(5);

    const keyA = CACHE_KEYS.overview("BizA@Example.com", "2026-12-15", "2026-12-22", "2026-12-22");
    const keyB = CACHE_KEYS.overview("BizB@Example.com", "2026-12-15", "2026-12-22", "2026-12-22");
    expect(keyA.key).not.toBe(keyB.key);
    expect(keyA.key).toContain(":overview:2026-12-15:2026-12-22:2026-12-22");
    const load = vi.fn().mockResolvedValue({ total: 20 });
    expect(await getOrSetCache(keyA, 180, load)).toEqual({ cacheStatus: "HIT", data: { total: 10 } });
    expect(mockRedis.mget).toHaveBeenCalledWith(CACHE_KEYS.ledgerVersion("biza@example.com"), keyA.key);
    expect(mockRedis.get).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();

    await bumpLedgerCacheVersion("BizA@Example.com");
    expect(mockRedis.incr).toHaveBeenCalledWith(
      "solicio:biz:biza@example.com:ledger-rev"
    );
    mockRedis.mget.mockResolvedValueOnce([5, { revision: 4, data: { total: 10 } }]);
    expect(await getOrSetCache(keyA, 180, load)).toEqual({ cacheStatus: "MISS", data: { total: 20 } });
    expect(mockRedis.set).not.toHaveBeenCalled();
    const [store] = vi.mocked(after).mock.calls[0];
    if (typeof store === "function") await store();
    expect(mockRedis.set).toHaveBeenCalledWith(keyA.key, { revision: 5, data: { total: 20 } }, { ex: 180 });
  });

  it("falls back to fresh data when Redis stalls without writing a stale revision", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      mockRedis.mget.mockReturnValueOnce(new Promise(() => {}));
      const result = getOrSetCache(CACHE_KEYS.cashFlow("a@example.com", "2026-12-22"), 180, async () => 10);
      await vi.advanceTimersByTimeAsync(200);
      expect(await result).toEqual({ cacheStatus: "BYPASS", cacheReason: "get-error:TimeoutError", data: 10 });
      expect(after).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      vi.useRealTimers();
    }
  });
});
