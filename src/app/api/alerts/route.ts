import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { briefing } from "@/src/lib/alerts/engines";
import { DAY } from "@/src/lib/alerts/analyse";
import { reasons, validSettings } from "@/src/lib/alerts/types";
import { AlertActivity } from "@/src/models/AlertActivityModel";

async function _GET(req: NextRequest) {
  try {
    const auth = await requireAuthenticatedBusiness(req.nextUrl.searchParams.get("email"));
    if (!auth.ok) return auth.response;
    await connect();
    const { report } = await briefing(auth.email);
    return NextResponse.json(report, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ error: "Unable to analyse alerts." }, { status: 500 });
  }
}

async function _PATCH(req: NextRequest) {
  const invalid = () => NextResponse.json({ error: "Invalid alert action." }, { status: 400 });
  try {
    const input = await req.json().catch(() => null);
    if (!input || typeof input.email !== "string") return invalid();
    const auth = await requireAuthenticatedBusiness(input.email);
    if (!auth.ok) return auth.response;
    const { email } = auth;
    const { state, days, reason, id, settings } = input;
    const at = new Date();
    if (settings !== undefined) {
      if (!validSettings(settings)) return invalid();
      await connect();
      await AlertActivity.updateOne({ email, key: "settings" }, { $set: { settings, at } }, { upsert: true });
    } else {
      if (typeof id !== "string" || id.length > 2048 || id === "settings" ||
        !["open","snoozed","reviewed","dismissed","followed"].includes(state) ||
        (state === "snoozed" && ![1,3,7].includes(days)) ||
        (state === "dismissed" && !reasons.includes(reason))) return invalid();
      await connect();
      if (state === "open") {
        await AlertActivity.updateOne({ email, key: id }, { $set: { state, at } });
      } else {
        // Persist only server-computed evidence for the authenticated business.
        const { signals } = await briefing(email, at);
        const signal = signals.find(s => s.id === id);
        if (!signal) return NextResponse.json({ error: "This alert changed. Refresh to check again." }, { status: 409 });
        const ttl = state === "snoozed" ? days : state === "dismissed" ? 30 : 7;
        await AlertActivity.updateOne({ email, key: id }, {
          $set: { state, signal, at, until: new Date(+at + ttl * DAY), reason: state === "dismissed" ? reason : "",
            ...(state === "followed" ? { followedAt: at } : {}) },
        }, { upsert: true });
      }
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to save alert changes." }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/alerts" });
export const PATCH = withTraceDock(_PATCH, { route: "/api/alerts" });
