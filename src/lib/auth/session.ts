import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export type AuthenticatedBusinessResult =
  | { ok: true; email: string; userId: string }
  | { ok: false; response: NextResponse };

const EMAIL_CACHE_TTL_MS = 5 * 60_000; // 5 minutes per verified Clerk userId
const EMAIL_CACHE_MAX_ENTRIES = 500;

interface CachedEmailEntry {
  email: string;
  expiresAt: number;
}

// Next can evaluate this module separately for SSR and individual route bundles.
// Share only the verified userId lookup within this server process.
const authGlobal = globalThis as typeof globalThis & {
  solicioEmailLookups?: {
    userEmailCache: Map<string, CachedEmailEntry>;
    inFlightEmailLookups: Map<string, Promise<string | null>>;
  };
};
const { userEmailCache, inFlightEmailLookups } = (authGlobal.solicioEmailLookups ??= {
  userEmailCache: new Map<string, CachedEmailEntry>(),
  inFlightEmailLookups: new Map<string, Promise<string | null>>(),
});

function extractEmailFromClaims(claims: unknown): string | null {
  if (!claims || typeof claims !== "object") return null;
  const c = claims as Record<string, unknown>;
  const candidates = [c.email, c.primary_email, c.primary_email_address];
  for (const val of candidates) {
    if (typeof val === "string" && val.includes("@")) {
      return val.trim();
    }
  }
  return null;
}

function getCachedEmail(userId: string): string | null {
  const entry = userEmailCache.get(userId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    userEmailCache.delete(userId);
    return null;
  }
  return entry.email;
}

function setCachedEmail(userId: string, email: string): void {
  if (userEmailCache.size >= EMAIL_CACHE_MAX_ENTRIES) {
    const oldestKey = userEmailCache.keys().next().value;
    if (oldestKey) userEmailCache.delete(oldestKey);
  }
  userEmailCache.set(userId, {
    email,
    expiresAt: Date.now() + EMAIL_CACHE_TTL_MS,
  });
}

/**
 * Resolves the authenticated Clerk user's verified email on the server without
 * issuing duplicate external `currentUser()` calls for parallel requests.
 *
 * Resolution order:
 *  1. Verified JWT session claims (zero network calls if configured in Clerk)
 *  2. Bounded in-memory cache keyed by verified Clerk `userId` (5 min TTL)
 *  3. Deduplicated in-flight `currentUser()` lookup (8 parallel routes -> 1 call)
 */
async function fetchAndCacheUserEmail(userId: string): Promise<string | null> {
  let lookup = inFlightEmailLookups.get(userId);
  if (!lookup) {
    lookup = currentUser()
      .then((user) => {
        const primary =
          user?.primaryEmailAddress?.emailAddress ??
          user?.emailAddresses?.[0]?.emailAddress ??
          null;
        if (primary) {
          setCachedEmail(userId, primary);
        }
        return primary;
      })
      .finally(() => {
        inFlightEmailLookups.delete(userId);
      });
    inFlightEmailLookups.set(userId, lookup);
  }
  return lookup;
}

export async function resolveAuthenticatedEmail(): Promise<
  { userId: string; email: string } | null
> {
  const { userId, sessionClaims } = await auth();
  if (!userId) return null;

  const claimEmail = extractEmailFromClaims(sessionClaims);
  if (claimEmail) {
    setCachedEmail(userId, claimEmail);
    return { userId, email: claimEmail };
  }

  const cached = getCachedEmail(userId);
  if (cached) {
    return { userId, email: cached };
  }

  const email = await fetchAndCacheUserEmail(userId);
  if (!email) return null;
  return { userId, email };
}

/** Test helper to reset cached auth email entries. */
export function resetAuthEmailCacheForTests(): void {
  userEmailCache.clear();
  inFlightEmailLookups.clear();
}

/**
 * Resolves the authenticated Clerk user's primary email on the server.
 * Never trusts client-supplied `email` as authorization; if a `claimedEmail`
 * is provided and does not match the authenticated user's email, returns 403.
 */
export async function requireAuthenticatedBusiness(
  claimedEmail?: string | null
): Promise<AuthenticatedBusinessResult> {
  const { userId, sessionClaims } = await auth();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  let primaryEmail = extractEmailFromClaims(sessionClaims);
  if (primaryEmail) {
    setCachedEmail(userId, primaryEmail);
  } else {
    primaryEmail = getCachedEmail(userId);
  }

  if (!primaryEmail) {
    primaryEmail = await fetchAndCacheUserEmail(userId);
  }

  if (!primaryEmail) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authenticated user has no email address" },
        { status: 403 }
      ),
    };
  }

  const normalizedAuthEmail = primaryEmail.trim().toLowerCase();

  if (
    claimedEmail &&
    claimedEmail.trim().toLowerCase() !== normalizedAuthEmail
  ) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return {
    ok: true,
    email: primaryEmail,
    userId,
  };
}
