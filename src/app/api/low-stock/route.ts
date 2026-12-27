import { withTelemetry as withTraceDock } from "@tracedock-dev/nextjs";
import { NextRequest, NextResponse } from "next/server";
import connect from "@/src/dbConfig/dbConnection";
import { requireAuthenticatedBusiness } from "@/src/lib/auth/session";
import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { Products } from "@/src/models/ProductModel";
import { calculateCompositeStockFromMap } from "@/src/utils/compositeStock";

const DAYS_WINDOW = 30;

type Severity = "LOW" | "MEDIUM" | "CRITICAL" | "OK";

type SeverityResult = {
  severity: Severity;
  reason: string;
  daysLeft: number | null;
  status: string;
};

function evaluateSeverity(
  qty: number,
  avgDailySales: number,
  cfg: {
    minQty: number;
    warningQty: number;
    criticalDays: number;
    warningDays: number;
    lowDays: number;
  }
): SeverityResult {
  let daysLeft: number | null = null;

  if (avgDailySales > 0) {
    daysLeft = Number((qty / avgDailySales).toFixed(1));
  }

  if (qty <= cfg.minQty) {
    return {
      severity: "CRITICAL",
      reason:
        daysLeft !== null
          ? `Stock critical (${qty}), ~${daysLeft} days left`
          : `Stock below minimum threshold (${cfg.minQty})`,
      daysLeft,
      status: "Below Minimum",
    };
  }

  if (qty <= cfg.warningQty) {
    return {
      severity: "MEDIUM",
      reason:
        daysLeft !== null
          ? `Low stock (${qty}), ~${daysLeft} days left`
          : `Low stock (${qty}), refill suggested`,
      daysLeft,
      status: "Low Stock",
    };
  }

  if (daysLeft !== null) {
    if (daysLeft <= cfg.criticalDays) {
      return {
        severity: "CRITICAL",
        reason: `Only ${daysLeft} days of stock left`,
        daysLeft,
        status: "High Movement",
      };
    }

    if (daysLeft <= cfg.warningDays) {
      return {
        severity: "MEDIUM",
        reason: `Stock will run out in ~${daysLeft} days`,
        daysLeft,
        status: "Refill Soon",
      };
    }

    if (daysLeft <= cfg.lowDays) {
      return {
        severity: "LOW",
        reason: `Monitor stock, ${daysLeft} days remaining`,
        daysLeft,
        status: "Monitor",
      };
    }

    return {
      severity: "OK",
      reason: `Healthy stock for ~${daysLeft} days`,
      daysLeft,
      status: "Healthy",
    };
  }

  return {
    severity: "OK",
    reason: "No recent sales and stock above minimum threshold",
    daysLeft: null,
    status: "Healthy",
  };
}

async function _GET(req: NextRequest) {
  try {
    const authResult = await requireAuthenticatedBusiness(
      req.nextUrl.searchParams.get("email")
    );
    if (!authResult.ok) return authResult.response;
    const { email } = authResult;

    await connect();

    const fromDate = new Date();
    fromDate.setDate(fromDate.getDate() - DAYS_WINDOW);

    const [products, salesAgg] = await Promise.all([
      Products.find(
        { email },
        {
          name: 1, unit: 1, productType: 1, quantity: 1, lowStockConfig: 1,
          "recipe.productId": 1, "recipe.qtyRequired": 1,
        }
      ).batchSize(2000).lean(),
      LedgerEntry.aggregate<{ _id: { itemName: string; unit: string }; soldQty: number }>([
        {
          $match: {
            email,
            voucherType: "Sale",
            isReversal: false,
            date: { $gte: fromDate },
          },
        },
        {
          $group: {
            _id: { itemName: "$itemName", unit: "$unit" },
            soldQty: { $sum: { $ifNull: ["$creditQty", 0] } },
          },
        },
      ]).option({ batchSize: 2000 }),
    ]);

    const qtyMap = new Map<string, number>();
    for (const p of products) {
      qtyMap.set(String(p._id), p.quantity ?? 0);
    }

    const salesMap = new Map<string, number>();
    for (const s of salesAgg) {
      salesMap.set(`${s._id.itemName}|${s._id.unit}`, s.soldQty || 0);
    }

    const alerts: Record<string, unknown>[] = [];
    const explanations: Record<string, unknown>[] = [];
    const compact = req.nextUrl.searchParams.get("view") === "alerts";

    const defaults = {
      minQty: 5,
      warningQty: 10,
      criticalDays: 3,
      warningDays: 7,
      lowDays: 14,
    };

    for (const p of products) {
      const key = `${p.name}|${p.unit}`;
      const qty =
        p.productType === "composite"
          ? calculateCompositeStockFromMap(p, qtyMap)
          : p.quantity ?? 0;

      if (qty <= 0 && p.productType !== "composite") {
        alerts.push({
          product: p.name,
          unit: p.unit,
          quantity: 0,
          avgDailySales: 0,
          daysLeft: 0,
          severity: "CRITICAL",
          reason: "Out of stock",
          status: "Out of Stock",
        });
        continue;
      }

      const soldQty = salesMap.get(key) || 0;
      const avgDailySales = soldQty / DAYS_WINDOW;
      const cfg = { ...defaults, ...(p.lowStockConfig || {}) };

      const result = evaluateSeverity(qty, avgDailySales, cfg);

      if (result.severity === "OK") {
        if (compact) continue;
        explanations.push({
          product: p.name,
          unit: p.unit,
          message: result.reason,
          quantity: qty,
          avgDailySales: Number(avgDailySales.toFixed(2)),
          daysLeft: result.daysLeft,
          status: result.status,
        });
        continue;
      }

      alerts.push({
        product: p.name,
        unit: p.unit,
        quantity: qty,
        avgDailySales: Number(avgDailySales.toFixed(2)),
        daysLeft: result.daysLeft,
        severity: result.severity,
        reason: result.reason,
        status: result.status,
      });
    }

    return NextResponse.json({
      alerts: {
        count: alerts.length,
        products: alerts,
      },
      ...(compact ? { noAlertCount: products.length - alerts.length } : { noAlerts: explanations }),
    });
  } catch (err) {
    console.error("Low stock API error:", err);
    return NextResponse.json({ error: "Failed to compute low stock" }, { status: 500 });
  }
}

export const GET = withTraceDock(_GET, { route: "/api/low-stock" });
