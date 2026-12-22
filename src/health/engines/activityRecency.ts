import { LedgerEntry } from "@/src/models/LedgerEntryModel";

/**
 * Convert days inactive → activity recency score (0–20)
 */
function scoreFromDays(days: number): number {
  if (days <= 1) return 20;
  if (days <= 3) return 15;
  if (days <= 7) return 10;
  if (days <= 14) return 5;
  return 0;
}


export async function computeActivityRecency(email: string) {
  const LOOKBACK_DAYS = 30;
  const today = new Date();
  const since30 = new Date(today.getTime() - LOOKBACK_DAYS * 86400000);
  const since7 = new Date(today.getTime() - 7 * 86400000);
  const since14 = new Date(today.getTime() - 14 * 86400000);

  const [facet] = await LedgerEntry.aggregate<{
    summary: Array<{
      lastDate: Date;
      uniqueDays: string[];
      recent7: number;
      prev7: number;
    }>;
    mix: Array<{ _id: string; count: number }>;
  }>([
    {
      $match: {
        email,
        isReversal: false,
        date: { $gte: since30 },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              lastDate: { $max: "$date" },
              uniqueDays: {
                $addToSet: {
                  $dateToString: { format: "%Y-%m-%d", date: "$date" },
                },
              },
              recent7: {
                $sum: { $cond: [{ $gte: ["$date", since7] }, 1, 0] },
              },
              prev7: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $lt: ["$date", since7] },
                        { $gte: ["$date", since14] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
        ],
        mix: [
          {
            $group: {
              _id: "$voucherType",
              count: { $sum: 1 },
            },
          },
        ],
      },
    },
  ]);

  const summary = facet?.summary?.[0];
  if (!summary || !summary.lastDate) {
    return {
      activityHealthScore: 0,
      status: "inactive",
    };
  }

  const lastDate = new Date(summary.lastDate);
  const daysInactive = Math.floor(
    (today.getTime() - lastDate.getTime()) / 86400000
  );

  const uniqueDays = summary.uniqueDays?.length ?? 0;
  const avgGap = LOOKBACK_DAYS / Math.max(1, uniqueDays);

  const recent7 = Number(summary.recent7 || 0);
  const prev7 = Number(summary.prev7 || 0);

  const trend: "up" | "down" | "flat" =
    recent7 > prev7 ? "up" : recent7 < prev7 ? "down" : "flat";

  const typeCounts: Record<string, number> = {};
  for (const m of facet?.mix ?? []) {
    typeCounts[m._id] = m.count;
  }

  const recencyScore = scoreFromDays(daysInactive);
  const consistencyScore =
    uniqueDays >= 20 ? 20 :
    uniqueDays >= 15 ? 15 :
    uniqueDays >= 8  ? 10 :
    uniqueDays >= 4  ? 5  : 0;

  const risk: "normal" | "warning" | "critical" =
    daysInactive <= avgGap * 1.5
      ? "normal"
      : daysInactive <= avgGap * 3
      ? "warning"
      : "critical";

  const activityHealthScore =
    recencyScore * 1.25 +
    consistencyScore +
    (trend === "up" ? 15 : trend === "flat" ? 8 : 0);

  return {
    activityHealthScore: Math.min(100, Math.round(activityHealthScore)),
    lastActivityDate: lastDate,
    daysInactive,
    avgGapDays: Number(avgGap.toFixed(1)),
    activeDays: uniqueDays,
    trend,
    activityMix: typeCounts,
    riskLevel: risk,
  };
}
