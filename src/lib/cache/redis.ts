import { Redis } from "@upstash/redis";
import { after } from "next/server";

// Cache reads are optional. Don't let network stalls or SDK retries hold up
// the primary DB read. Committed-write invalidations keep their normal retries.
const CACHE_READ_BUDGET_MS = 180;

async function readWithinBudget<T>(read: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DOMException("Cache read timed out", "TimeoutError")), CACHE_READ_BUDGET_MS);
  });
  try {
    return await Promise.race([read, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Clean environment variable values copied from `.env` files or dashboards:
 * trims surrounding whitespace/newlines and strips accidental wrapping quotes.
 */
function cleanEnvValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  const unquoted = trimmed.replace(/^["']+|["']+$/g, "").trim();
  return unquoted || undefined;
}

interface RedisClientState {
  fingerprint: string;
  client: Redis;
}

let cachedState: RedisClientState | null = null;

type RedisLookup =
  | { ok: true; client: Redis }
  | { ok: false; reason: string };

function resolveRedis(): RedisLookup {
  const url = cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL);
  const token = cleanEnvValue(process.env.UPSTASH_REDIS_REST_TOKEN);

  if (!url && !token) return { ok: false, reason: "missing-both" };
  if (!url) return { ok: false, reason: "missing-url" };
  if (!token) return { ok: false, reason: "missing-token" };

  const fingerprint = `${url}|${token}`;
  if (cachedState?.fingerprint === fingerprint) {
    return { ok: true, client: cachedState.client };
  }

  try {
    const client = new Redis({ url, token });
    cachedState = { fingerprint, client };
    return { ok: true, client };
  } catch (err) {
    const errName = err instanceof Error ? err.name : "UnknownError";
    console.warn(`[cache] Redis client init failed (${errName})`);
    return { ok: false, reason: `init-error:${errName}` };
  }
}

/**
 * Shared Upstash Redis client (HTTP REST — safe for serverless / Edge / Next.js Route Handlers).
 *
 * Returns `null` when `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` is not configured
 * or invalid, so the app seamlessly falls back to MongoDB without crashing.
 */
export function getRedis(): Redis | null {
  const result = resolveRedis();
  return result.ok ? result.client : null;
}

export function isRedisConfigured(): boolean {
  return Boolean(
    cleanEnvValue(process.env.UPSTASH_REDIS_REST_URL) &&
      cleanEnvValue(process.env.UPSTASH_REDIS_REST_TOKEN)
  );
}

/** Test helper to clear the memoized client when env vars change between tests. */
export function resetRedisClientForTests(): void {
  cachedState = null;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function formatSafeErrorReason(prefix: string, err: unknown): string {
  if (!(err instanceof Error)) return `${prefix}:unknown`;
  if (err.message.toUpperCase().includes("WRONGPASS")) {
    return `${prefix}:wrongpass`;
  }
  return `${prefix}:${err.name || "Error"}`;
}

// Read the revision and value together. A concurrent write can make a late
// cache fill obsolete, but the next reader will reject its old revision.
function ledgerKey(email: string, suffix: string) {
  const prefix = `solicio:biz:${normalizeEmail(email)}`;
  return { revisionKey: `${prefix}:ledger-rev`, key: `${prefix}:ledger:${suffix}` };
}

/** Centralized, tenant-isolated cache keys. */
export const CACHE_KEYS = {
  companyProfile: (email: string) => `solicio:biz:${normalizeEmail(email)}:company-profile`,
  products: (email: string) => `solicio:biz:${normalizeEmail(email)}:products`,
  parties: (email: string) => `solicio:biz:${normalizeEmail(email)}:parties`,
  licenses: (email: string) => `solicio:biz:${normalizeEmail(email)}:licenses`,
  loans: (email: string) => `solicio:biz:${normalizeEmail(email)}:loans`,
  inventory: (email: string) => `solicio:biz:${normalizeEmail(email)}:inventory`,
  ledgerVersion: (email: string) => `solicio:biz:${normalizeEmail(email)}:ledger-rev`,
  overview: (email: string, from: string, to: string, todayIST: string) =>
    ledgerKey(email, `overview:${from}:${to}:${todayIST}`),
  cashFlow: (email: string, todayIST: string) => ledgerKey(email, `cash-flow:${todayIST}`),
  healthSummary: (email: string, todayIST: string) => ledgerKey(email, `health-summary:${todayIST}`),
  tips: () => "solicio:global:tips",
} as const;

/** Default TTLs in seconds — tuned conservatively for financial/operational freshness. */
export const CACHE_TTL = {
  companyProfile: 3600, // 1 hour — updated rarely
  products: 300, // 5 minutes — invalidated on product/stock/sale/reversal writes
  parties: 300, // 5 minutes — invalidated on party/payment/stock/sale/reversal writes
  licenses: 900, // 15 minutes — invalidated on create/delete
  loans: 300, // 5 minutes — invalidated on create/delete; daysLeft computed live
  inventory: 180, // 3 minutes — invalidated on product/stock/sale/reversal writes
  overview: 180, // 3 minutes — version-invalidated on every ledger write
  cashFlow: 180, // 3 minutes — version-invalidated on every ledger write
  healthSummary: 300, // 5 minutes — version-invalidated on every ledger write
  tips: 3600, // 1 hour — static global tips pool
} as const;

/**
 * Atomically increments the tenant's ledger cache revision AFTER a committed DB write,
 * invalidating all cached overview date ranges, cash flow, and health summary entries in O(1).
 */
export async function bumpLedgerCacheVersion(email: string): Promise<void> {
  const redis = getRedis();
  if (!redis) return;

  try {
    await redis.incr(CACHE_KEYS.ledgerVersion(email));
  } catch (err) {
    console.warn(`[cache] INCR ledger version failed for "${normalizeEmail(email)}":`, err);
  }
}

export type CacheStatus = "HIT" | "MISS" | "BYPASS";

export interface CachedResult<T> {
  data: T;
  cacheStatus: CacheStatus;
  cacheReason?: string;
}

/**
 * Builds response headers showing cache status (and a safe diagnostic reason on BYPASS).
 */
export function cacheHeaders(
  cacheStatus: CacheStatus,
  cacheReason?: string
): Record<string, string> {
  const headers: Record<string, string> = { "X-Cache": cacheStatus };
  if (cacheReason) {
    headers["X-Cache-Reason"] = cacheReason;
  }
  return headers;
}

/**
 * Read-through cache helper backed by Upstash Redis.
 * Falls back cleanly to `loader()` if Redis is not configured or encounters a transient error.
 */
export async function getOrSetCache<T>(
  target: string | ReturnType<typeof ledgerKey>,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<CachedResult<T>> {
  const lookup = resolveRedis();
  if (!lookup.ok) {
    const data = await loader();
    return { data, cacheStatus: "BYPASS", cacheReason: lookup.reason };
  }

  const redis = lookup.client;
  const key = typeof target === "string" ? target : target.key;
  let revision: number | undefined;

  try {
    let cached: T | null;
    if (typeof target === "string") {
      cached = await readWithinBudget(redis.get<T>(key));
    } else {
      const [raw, entry] = await readWithinBudget(redis.mget<[
        number | string | null,
        { revision: number; data: T } | null,
      ]>(target.revisionKey, key));
      revision = Number(raw ?? 0);
      if (!Number.isSafeInteger(revision) || revision < 0) throw new Error("Invalid ledger revision");
      cached = entry?.revision === revision ? entry.data : null;
    }
    if (cached !== null && cached !== undefined) {
      return { data: cached, cacheStatus: "HIT" };
    }
  } catch (err) {
    const reason = formatSafeErrorReason("get-error", err);
    console.warn(`[cache] Read failed (${reason}), falling back to DB`);
    const data = await loader();
    return { data, cacheStatus: "BYPASS", cacheReason: reason };
  }

  const data = await loader();

  // Avoid storing empty/null misses so newly created records never wait on a negative cache entry.
  if (data !== undefined && data !== null) {
    const store = async () => {
      try {
        const value = revision === undefined ? data : { revision, data };
        await redis.set(key, value, { ex: ttlSeconds });
      } catch (err) {
        console.warn("[cache] Write failed", formatSafeErrorReason("set-error", err));
      }
    };
    // Only revision-checked values can safely be populated after a later mutation.
    if (revision !== undefined) after(store);
    else await store();
  }

  return { data, cacheStatus: "MISS" };
}

/**
 * Invalidate one or more cache keys AFTER a successful DB commit.
 * Never throws so a transient cache hiccup cannot fail an already-committed write.
 */
export async function invalidateCache(...keys: string[]): Promise<void> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;

  const redis = getRedis();
  if (!redis) return;

  try {
    await redis.del(...uniqueKeys);
  } catch (err) {
    console.warn(`[cache] DEL failed for keys [${uniqueKeys.join(", ")}]:`, err);
  }
}
