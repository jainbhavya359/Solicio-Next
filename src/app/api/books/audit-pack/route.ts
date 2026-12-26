import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { loadAuditPackData, validateAuditDateRange } from "@/src/lib/services/auditPack";
import {
  buildAuditPackArtifacts,
  createAuditPackZip,
  getDefaultIndianFyRange,
} from "@/src/utils/auditPack";

export const dynamic = "force-dynamic";

async function _GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authResult = await requireAuthenticatedBusiness(searchParams.get("email"));
    if (!authResult.ok) return authResult.response;

    const defaults = getDefaultIndianFyRange();
    const from = (searchParams.get("from") || defaults.from).trim();
    const to = (searchParams.get("to") || defaults.to).trim();

    const dateError = validateAuditDateRange(from, to);
    if (dateError) {
      return NextResponse.json({ error: dateError }, { status: 400 });
    }

    const input = await loadAuditPackData(authResult.email, from, to);
    const { files } = buildAuditPackArtifacts(input);
    const zipBytes = createAuditPackZip(files);
    const filename = `solicio-audit-pack-${from}-to-${to}.zip`;

    return new NextResponse(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Audit pack generation error:", error);
    return NextResponse.json(
      { error: "Failed to generate audit pack" },
      { status: 500 }
    );
  }
}

export const GET = withTraceDock(_GET, { route: "/api/books/audit-pack" });
