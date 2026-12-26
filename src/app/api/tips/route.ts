import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import connect from "@/src/dbConfig/dbConnection";
import { CACHE_KEYS, CACHE_TTL, cacheHeaders, getOrSetCache } from "@/src/lib/cache/redis";
import Tips from "@/src/models/TipsModel";
import { NextResponse } from "next/server";

async function _GET() {
  try {
    const { data: allTips, cacheStatus, cacheReason } = await getOrSetCache(
      CACHE_KEYS.tips(),
      CACHE_TTL.tips,
      async () => {
        await connect();
        return Tips.find({}).lean();
      }
    );

    const headers = cacheHeaders(cacheStatus, cacheReason);

    if (!allTips || allTips.length === 0) {
      return NextResponse.json({ error: "Invalid Tip" }, { status: 400, headers });
    }

    const randomTip = allTips[Math.floor(Math.random() * allTips.length)];

    return NextResponse.json(
      {
        message: "Tip send",
        success: true,
        data: [randomTip],
      },
      { headers }
    );
  } catch (err) {
    console.error("Tips API error:", err);
    return NextResponse.json({ error: "Tips api failed" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/tips" });
