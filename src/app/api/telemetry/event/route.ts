import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { after, NextResponse } from "next/server";

async function _POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // Load Pino and Mongoose after acknowledgement and keep the runtime
    // alive until the event write settles.
    after(async () => {
      const { logger } = await import("@/src/lib/telemetry/logger");
      const eventType = body.event_type || "custom_event";
      await logger.info({ ...body, event_type: eventType }, `Frontend Event: ${eventType}`);
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const POST = withTraceDock(_POST, { route: "/api/telemetry/event" });
