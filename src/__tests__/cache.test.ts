import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGet, mockSet, mockDel, mockRedisConstructor } = vi.hoisted(() => {
  const get = vi.fn();
  const set = vi.fn();
  const del = vi.fn();
  const ctor = vi.fn().mockImplementation(() => ({ get, set, del }));
  return { mockGet: get, mockSet: set, mockDel: del, mockRedisConstructor: ctor };
});

vi.mock("@upstash/redis", () => ({
  Redis: mockRedisConstructor,
}));

import {
  CACHE_KEYS,
  cacheHeaders,
  getOrSetCache,
  invalidateCache,
  isRedisConfigured,
  resetRedisClientForTests,
} from "@/src/lib/cache/redis";

describe("Upstash Redis cache layer", () => {
  const originalUrl = process.env.UPSTASH_REDIS_REST_URL;
  const originalToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  beforeEach(() => {
    vi.clearAllMocks();
    resetRedisClientForTests();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  afterEach(() => {
    resetRedisClientForTests();
    if (originalUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = originalUrl;
    if (originalToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = originalToken;
  });

  it("normalizes business emails and isolates tenant cache keys", () => {
    const a = CACHE_KEYS.products("  ShopA@Example.com ");
    const b = CACHE_KEYS.products("shopb@example.com");

    expect(a).toBe("solicio:biz:shopa@example.com:products");
    expect(b).toBe("solicio:biz:shopb@example.com:products");
    expect(a).not.toBe(b);
  });

  it("bypasses cache gracefully when Upstash credentials are missing", async () => {
    expect(isRedisConfigured()).toBe(false);
    const loader = vi.fn().mockResolvedValue({ name: "Solicio" });

    const res = await getOrSetCache("solicio:biz:a@b.com:company-profile", 60, loader);

    expect(res).toEqual({
      data: { name: "Solicio" },
      cacheStatus: "BYPASS",
      cacheReason: "missing-both",
    });
    expect(loader).toHaveBeenCalledTimes(1);
    expect(mockGet).not.toHaveBeenCalled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("strips accidental wrapping quotes and whitespace from Upstash env vars", async () => {
    process.env.UPSTASH_REDIS_REST_URL = '  "https://example.upstash.io"  ';
    process.env.UPSTASH_REDIS_REST_TOKEN = '  "my-token"  ';
    mockGet.mockResolvedValueOnce(["cached"]);

    const res = await getOrSetCache(CACHE_KEYS.tips(), 3600, vi.fn());

    expect(mockRedisConstructor).toHaveBeenCalledWith({
      url: "https://example.upstash.io",
      token: "my-token",
    });
    expect(res).toEqual({ data: ["cached"], cacheStatus: "HIT" });
  });

  it("builds safe cache headers with X-Cache-Reason on bypass", () => {
    expect(cacheHeaders("HIT")).toEqual({ "X-Cache": "HIT" });
    expect(cacheHeaders("BYPASS", "missing-token")).toEqual({
      "X-Cache": "BYPASS",
      "X-Cache-Reason": "missing-token",
    });
  });

  it("returns HIT without calling loader when key exists in Redis", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockGet.mockResolvedValueOnce([{ name: "Rice" }]);
    const loader = vi.fn();

    const res = await getOrSetCache(CACHE_KEYS.products("a@b.com"), 300, loader);

    expect(res).toEqual({ data: [{ name: "Rice" }], cacheStatus: "HIT" });
    expect(loader).not.toHaveBeenCalled();
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("loads from DB and stores in Redis on MISS, and skips caching null", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockGet.mockResolvedValueOnce(null).mockResolvedValueOnce(null);

    const hitLoader = vi.fn().mockResolvedValue({ name: "Acme" });
    const res1 = await getOrSetCache(CACHE_KEYS.companyProfile("a@b.com"), 3600, hitLoader);

    expect(res1).toEqual({ data: { name: "Acme" }, cacheStatus: "MISS" });
    expect(mockSet).toHaveBeenCalledWith(
      "solicio:biz:a@b.com:company-profile",
      { name: "Acme" },
      { ex: 3600 }
    );

    mockSet.mockClear();
    const nullLoader = vi.fn().mockResolvedValue(null);
    const res2 = await getOrSetCache(CACHE_KEYS.companyProfile("new@b.com"), 3600, nullLoader);
    expect(res2).toEqual({ data: null, cacheStatus: "MISS" });
    expect(mockSet).not.toHaveBeenCalled();
  });

  it("falls back to DB if Redis throws during GET", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";
    mockGet.mockRejectedValueOnce(new Error("timeout"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const loader = vi.fn().mockResolvedValue({ ok: true });

    const res = await getOrSetCache("solicio:biz:a@b.com:loans", 300, loader);

    expect(res).toEqual({
      data: { ok: true },
      cacheStatus: "BYPASS",
      cacheReason: "get-error:Error",
    });
    expect(loader).toHaveBeenCalledTimes(1);
    warnSpy.mockRestore();
  });

  it("reports wrongpass safely without leaking token on auth failures", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "bad-token";
    mockGet.mockRejectedValueOnce(new Error("WRONGPASS invalid or missing auth token"));
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const loader = vi.fn().mockResolvedValue({ ok: true });

    const res = await getOrSetCache("solicio:biz:a@b.com:loans", 300, loader);

    expect(res).toEqual({
      data: { ok: true },
      cacheStatus: "BYPASS",
      cacheReason: "get-error:wrongpass",
    });
    warnSpy.mockRestore();
  });

  it("deduplicates keys on invalidateCache", async () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "token";

    await invalidateCache(
      CACHE_KEYS.products("a@b.com"),
      CACHE_KEYS.products("a@b.com"),
      CACHE_KEYS.inventory("a@b.com")
    );

    expect(mockDel).toHaveBeenCalledWith(
      "solicio:biz:a@b.com:products",
      "solicio:biz:a@b.com:inventory"
    );
  });
});
