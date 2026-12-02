import connect from "@/src/dbConfig/dbConnection";
import Tips from "@/src/models/TipsModel";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    await connect();
    const randomTip = await Tips.aggregate([{ $sample: { size: 1 } }]);

    if (randomTip.length === 0) {
      return NextResponse.json({ error: "Invalid Tip" }, { status: 400 });
    }

    return NextResponse.json({
      message: "Tip send",
      success: true,
      data: randomTip,
    });
  } catch (err) {
    console.error("Tips API error:", err);
    return NextResponse.json({ error: "Tips api failed" }, { status: 500 });
  }
}
