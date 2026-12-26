import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import connect from "@/src/dbConfig/dbConnection";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import path from "path";

async function _POST(req: NextRequest) {
  try {
    const { email: claimedEmail, query } = await req.json();

    const authResult = await requireAuthenticatedBusiness(claimedEmail);
    if (!authResult.ok) return authResult.response;
    const email = authResult.email;

    if (!query || typeof query !== "string" || !query.trim()) {
      return NextResponse.json(
        { error: "Search query required" },
        { status: 400 }
      );
    }

    await connect();

    const rows = await LedgerEntry.find({ email })
      .sort({ date: -1 })
      .limit(5000)
      .lean();

    const docs = rows.map((r) => ({
      id: r._id.toString(),
      partyName: r.partyName || "",
      itemName: r.itemName || "",
      date: r.date ? new Date(r.date).toISOString().slice(0, 10) : "",
      voucherType: r.voucherType || "",
    }));

    const payload = JSON.stringify({ query: query.trim(), docs });

    const enginePath = path.join(
      process.cwd(),
      "cpp",
      "ledger_search_engine.exe"
    );

    const engine = spawn(enginePath);

    let stdout = "";
    let stderr = "";

    const exitPromise = new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        engine.kill();
        reject(new Error("C++ search engine timed out"));
      }, 2000);

      engine.on("error", (err) => {
        clearTimeout(timeout);
        reject(new Error("Failed to start C++ engine: " + err.message));
      });

      engine.stdout.on("data", (d) => {
        stdout += d.toString();
      });

      engine.stderr.on("data", (d) => {
        stderr += d.toString();
      });

      engine.on("close", (code) => {
        clearTimeout(timeout);
        if (code !== 0 || stderr) {
          reject(new Error(stderr || "C++ engine failed"));
        } else {
          resolve();
        }
      });
    });

    engine.stdin.write(payload);
    engine.stdin.end();

    await exitPromise;

    const parsed = JSON.parse(stdout) as {
      results?: Array<{ id: string; score: number }>;
    };
    const results = parsed.results || [];

    const scoreMap = new Map<string, number>(
      results.map((r) => [r.id, r.score])
    );

    const finalResults = rows
      .filter((r) => scoreMap.has(r._id.toString()))
      .map((r) => ({
        ...r,
        score: scoreMap.get(r._id.toString()) ?? 0,
      }))
      .sort((a, b) => b.score - a.score);

    return NextResponse.json({
      query,
      results: finalResults,
    });
  } catch (err) {
    console.error("Search error:", err);
    return NextResponse.json(
      { error: "Search failed" },
      { status: 500 }
    );
  }
}

export const POST = withTraceDock(_POST, { route: "/api/search" });
