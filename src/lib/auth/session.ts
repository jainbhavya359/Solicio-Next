import { auth, currentUser } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";

export type AuthenticatedBusinessResult =
  | { ok: true; email: string; userId: string }
  | { ok: false; response: NextResponse };

/**
 * Resolves the authenticated Clerk user's primary email on the server.
 * Never trusts client-supplied `email` as authorization; if a `claimedEmail`
 * is provided and does not match the authenticated user's email, returns 403.
 */
export async function requireAuthenticatedBusiness(
  claimedEmail?: string | null
): Promise<AuthenticatedBusinessResult> {
  const { userId } = await auth();
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = await currentUser();
  const primaryEmail =
    user?.primaryEmailAddress?.emailAddress ??
    user?.emailAddresses?.[0]?.emailAddress;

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
