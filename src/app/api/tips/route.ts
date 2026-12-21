import connect from "@/src/dbConfig/dbConnection";
import { CACHE_KEYS, CACHE_TTL, getOrSetCache } from "@/src/lib/cache/redis";
import Tips from "@/src/models/TipsModel";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const { data: allTips, cacheStatus } = await getOrSetCache(
      CACHE_KEYS.tips(),
      CACHE_TTL.tips,
      async () => {
        await connect();
        return Tips.find({}).lean();
      }
    );

    if (!allTips || allTips.length === 0) {
      return NextResponse.json({ error: "Invalid Tip" }, { status: 400 });
    }

    const randomTip = allTips[Math.floor(Math.random() * allTips.length)];

    return NextResponse.json(
      {
        message: "Tip send",
        success: true,
        data: [randomTip],
      },
      { headers: { "X-Cache": cacheStatus } }
    );
  } catch (err) {
    console.error("Tips API error:", err);
    return NextResponse.json({ error: "Tips api failed" }, { status: 500 });
  }
}
