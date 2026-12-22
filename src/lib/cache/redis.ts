import { Redis } from "@upstash/redis";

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

/**
 * Centralized, tenant-isolated cache keys.
 * Every business-scoped key includes the normalized business email so tenants never share entries.
 *
 * Financial overview / cash-flow / health keys also include a monotonic per-business `ledgerRev`
 * version number so every committed ledger mutation invalidates ALL cached date ranges in O(1)
 * without scanning Redis.
 */
export const CACHE_KEYS = {
  companyProfile: (email: string) => `solicio:biz:${normalizeEmail(email)}:company-profile`,
  products: (email: string) => `solicio:biz:${normalizeEmail(email)}:products`,
  parties: (email: string) => `solicio:biz:${normalizeEmail(email)}:parties`,
  licenses: (email: string) => `solicio:biz:${normalizeEmail(email)}:licenses`,
  loans: (email: string) => `solicio:biz:${normalizeEmail(email)}:loans`,
  inventory: (email: string) => `solicio:biz:${normalizeEmail(email)}:inventory`,
  ledgerVersion: (email: string) => `solicio:biz:${normalizeEmail(email)}:ledger-rev`,
  overview: (email: string, rev: number, from: string, to: string, todayIST: string) =>
    `solicio:biz:${normalizeEmail(email)}:v${rev}:overview:${from}:${to}:${todayIST}`,
  cashFlow: (email: string, rev: number, todayIST: string) =>
    `solicio:biz:${normalizeEmail(email)}:v${rev}:cash-flow:${todayIST}`,
  healthSummary: (email: string, rev: number, todayIST: string) =>
    `solicio:biz:${normalizeEmail(email)}:v${rev}:health-summary:${todayIST}`,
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
 * Reads the tenant's current ledger cache revision (returns 0 when Redis is disabled/unavailable).
 */
export async function getLedgerCacheVersion(email: string): Promise<number> {
  const redis = getRedis();
  if (!redis) return 0;

  try {
    const val = await redis.get<number | string>(CACHE_KEYS.ledgerVersion(email));
    const parsed = Number(val);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch (err) {
    console.warn(`[cache] GET ledger version failed for "${normalizeEmail(email)}":`, err);
    return 0;
  }
}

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
  key: string,
  ttlSeconds: number,
  loader: () => Promise<T>
): Promise<CachedResult<T>> {
  const lookup = resolveRedis();
  if (!lookup.ok) {
    const data = await loader();
    return { data, cacheStatus: "BYPASS", cacheReason: lookup.reason };
  }

  const redis = lookup.client;

  try {
    const cached = await redis.get<T>(key);
    if (cached !== null && cached !== undefined) {
      return { data: cached, cacheStatus: "HIT" };
    }
  } catch (err) {
    const reason = formatSafeErrorReason("get-error", err);
    console.warn(`[cache] GET failed for key "${key}" (${reason}), falling back to DB:`, err);
    const data = await loader();
    return { data, cacheStatus: "BYPASS", cacheReason: reason };
  }

  const data = await loader();

  // Avoid storing empty/null misses so newly created records never wait on a negative cache entry.
  if (data !== undefined && data !== null) {
    try {
      await redis.set(key, data, { ex: ttlSeconds });
    } catch (err) {
      console.warn(`[cache] SET failed for key "${key}":`, err);
    }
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
