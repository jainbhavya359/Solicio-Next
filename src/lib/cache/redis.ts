import { Redis } from "@upstash/redis";

/**
 * Shared Upstash Redis client (HTTP REST — safe for serverless / Edge / Next.js Route Handlers).
 *
 * Returns `null` when `UPSTASH_REDIS_REST_URL` or `UPSTASH_REDIS_REST_TOKEN` is not configured,
 * so the app seamlessly falls back to MongoDB without crashing in local dev, CI, or tests.
 */
let cachedClient: Redis | null | undefined;

export function getRedis(): Redis | null {
  if (cachedClient !== undefined) return cachedClient;

  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) {
    cachedClient = null;
    return null;
  }

  cachedClient = new Redis({ url, token });
  return cachedClient;
}

export function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  );
}

/** Test helper to clear the memoized client when env vars change between tests. */
export function resetRedisClientForTests(): void {
  cachedClient = undefined;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Centralized, tenant-isolated cache keys.
 * Every business-scoped key includes the normalized business email so tenants never share entries.
 */
export const CACHE_KEYS = {
  companyProfile: (email: string) => `solicio:biz:${normalizeEmail(email)}:company-profile`,
  products: (email: string) => `solicio:biz:${normalizeEmail(email)}:products`,
  parties: (email: string) => `solicio:biz:${normalizeEmail(email)}:parties`,
  licenses: (email: string) => `solicio:biz:${normalizeEmail(email)}:licenses`,
  loans: (email: string) => `solicio:biz:${normalizeEmail(email)}:loans`,
  inventory: (email: string) => `solicio:biz:${normalizeEmail(email)}:inventory`,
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
  tips: 3600, // 1 hour — static global tips pool
} as const;

export type CacheStatus = "HIT" | "MISS" | "BYPASS";

export interface CachedResult<T> {
  data: T;
  cacheStatus: CacheStatus;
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
  const redis = getRedis();
  if (!redis) {
    const data = await loader();
    return { data, cacheStatus: "BYPASS" };
  }

  try {
    const cached = await redis.get<T>(key);
    if (cached !== null && cached !== undefined) {
      return { data: cached, cacheStatus: "HIT" };
    }
  } catch (err) {
    console.warn(`[cache] GET failed for key "${key}", falling back to DB:`, err);
    const data = await loader();
    return { data, cacheStatus: "BYPASS" };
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
