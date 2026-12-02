import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { Payment } from "@/src/models/PaymentModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { roundMoney, subMoney } from "@/src/utils/money";

export interface AlertPayload {
  type: "danger" | "warning" | "info";
  title: string;
  why: string;
  impact: string;
  action: string;
  priority: number;
  entity?: { type: string; name: string };
  metric?: number;
  meta?: Record<string, unknown>;
}

export interface AlertEvaluationResult {
  triggered: boolean;
  domain?: string;
  status?: string;
  summary?: string;
  checkedWindow?: string;
  reason?: string;
  alert?: AlertPayload;
  meta?: Record<string, unknown>;
  [key: string]: unknown;
}

export async function computeHighMarginAlert(
  email: string
): Promise<AlertEvaluationResult> {
  const MIN_MARGIN_PERCENT = 25;
  const MIN_UNITS_SOLD = 3;

  const fromDate = new Date();
  fromDate.setDate(fromDate.getDate() - 30);

  const sales = await LedgerEntry.find({
    email,
    voucherType: "Sale",
    isReversal: false,
    date: { $gte: fromDate },
  })
    .select("itemName amount costAmount creditQty rate")
    .lean();

  if (sales.length === 0) {
    return {
      triggered: false,
      domain: "high-margin",
      summary: "No recent sales",
      checkedWindow: "Last 30 days",
      reason: "No recent sales",
    };
  }

  const productMap = new Map<
    string,
    { revenue: number; cost: number; qty: number; sellTotal: number; sellCount: number }
  >();

  for (const s of sales) {
    const name = s.itemName || "Unknown";
    const qty = s.creditQty || 0;
    const revenue = s.amount || 0;
    const cost = s.costAmount || 0;

    const prev = productMap.get(name);
    if (!prev) {
      productMap.set(name, {
        revenue,
        cost,
        qty,
        sellTotal: s.rate || 0,
        sellCount: 1,
      });
    } else {
      prev.revenue += revenue;
      prev.cost += cost;
      prev.qty += qty;
      prev.sellTotal += s.rate || 0;
      prev.sellCount++;
    }
  }

  let bestProduct: {
    itemName: string;
    margin: number;
    avgSellPrice: number;
    avgCostPrice: number;
    unitsSold: number;
  } | null = null;
  let maxMarginFound = 0;

  for (const [itemName, p] of productMap.entries()) {
    if (p.qty < MIN_UNITS_SOLD) continue;
    const margin =
      p.revenue <= 0 ? 0 : ((p.revenue - p.cost) / p.revenue) * 100;
    if (margin > maxMarginFound) {
      maxMarginFound = margin;
    }

    if (
      margin >= MIN_MARGIN_PERCENT &&
      (!bestProduct || margin > bestProduct.margin)
    ) {
      bestProduct = {
        itemName,
        margin,
        avgSellPrice: p.sellTotal / p.sellCount,
        avgCostPrice: p.cost / Math.max(p.qty, 1),
        unitsSold: p.qty,
      };
    }
  }

  if (!bestProduct) {
    return {
      triggered: false,
      domain: "high-margin",
      status: "healthy",
      summary: "No product exceeds margin threshold",
      checkedWindow: "Last 30 days",
      meta: {
        maxMarginFound: Number(maxMarginFound.toFixed(1)),
        threshold: MIN_MARGIN_PERCENT,
      },
    };
  }

  return {
    triggered: true,
    domain: "high-margin",
    alert: {
      type: "info",
      title: "High margin product opportunity",
      why: `${bestProduct.itemName} has highest margin (${bestProduct.margin.toFixed(1)}%)`,
      impact: "Every unit sold gives strong profit leverage",
      action: "Consider restocking or promoting this product to increase profit",
      priority: 60,
      meta: {
        itemName: bestProduct.itemName,
        marginPercent: Number(bestProduct.margin.toFixed(1)),
        avgSellPrice: Math.round(bestProduct.avgSellPrice),
        avgCostPrice: Math.round(bestProduct.avgCostPrice),
        unitsSold: bestProduct.unitsSold,
      },
    },
  };
}

export async function computeReceivablesAlert(
  email: string
): Promise<AlertEvaluationResult> {
  const MIN_PENDING_AMOUNT = 10000;
  const MIN_OLDEST_DAYS = 14;

  const [ledgerRows, receivedPayments] = await Promise.all([
    LedgerEntry.find({
      email,
      voucherType: { $in: ["Sale", "SaleReturn"] },
      isReversal: false,
      partyType: "Customer",
    })
      .select("partyName voucherType amount date")
      .lean(),
    Payment.aggregate<{ _id: string; totalReceived: number }>([
      { $match: { email, type: "RECEIVE" } },
      { $group: { _id: "$partyName", totalReceived: { $sum: "$amount" } } },
    ]),
  ]);

  if (ledgerRows.length === 0) {
    return {
      triggered: false,
      domain: "receivables",
      summary: "No customer sales found",
      checkedWindow: "All time",
      reason: "No customer sales found",
    };
  }

  const receivedByCustomer = new Map<string, number>();
  for (const p of receivedPayments) {
    if (p._id) receivedByCustomer.set(p._id, p.totalReceived || 0);
  }

  const customerMap = new Map<string, { gross: number; oldestDate: Date }>();
  for (const row of ledgerRows) {
    const name = row.partyName || "Unknown";
    if (name === "Cash") continue;
    const signedAmount =
      row.voucherType === "SaleReturn" ? -(row.amount || 0) : row.amount || 0;
    const prev = customerMap.get(name);
    if (!prev) {
      customerMap.set(name, { gross: signedAmount, oldestDate: row.date });
    } else {
      prev.gross += signedAmount;
      if (row.voucherType === "Sale" && row.date < prev.oldestDate) {
        prev.oldestDate = row.date;
      }
    }
  }

  const now = Date.now();
  let totalPending = 0;
  let oldestDays = 0;
  const defaulters: { partyName: string; amount: number; daysPending: number }[] = [];

  for (const [partyName, data] of customerMap.entries()) {
    const netPending = roundMoney(
      Math.max(0, subMoney(data.gross, receivedByCustomer.get(partyName) || 0))
    );
    if (netPending <= 0) continue;

    const daysPending = Math.max(
      0,
      Math.floor((now - new Date(data.oldestDate).getTime()) / 86_400_000)
    );

    totalPending = roundMoney(totalPending + netPending);
    oldestDays = Math.max(oldestDays, daysPending);
    defaulters.push({ partyName, amount: netPending, daysPending });
  }

  if (totalPending < MIN_PENDING_AMOUNT || oldestDays < MIN_OLDEST_DAYS) {
    return {
      triggered: false,
      domain: "receivables",
      summary: "Receivables within healthy range",
      checkedWindow: "All time",
      totalPending,
      oldestDays,
    };
  }

  defaulters.sort((a, b) => b.amount - a.amount);

  return {
    triggered: true,
    domain: "receivables",
    alert: {
      type: "danger",
      title: "Pending receivables blocking cash",
      why: `₹${totalPending.toLocaleString()} pending from ${defaulters.length} customers`,
      impact: `Oldest payment pending for ${oldestDays} days`,
      action:
        "Call top defaulters, offer early payment discount, or pause credit sales",
      priority: 100,
      meta: {
        totalPending,
        customerCount: defaulters.length,
        oldestDays,
        topDefaulters: defaulters.slice(0, 3),
      },
    },
  };
}

export async function computeSalesDropAlert(
  email: string
): Promise<AlertEvaluationResult> {
  const DROP_THRESHOLD_PERCENT = 15;
  const MIN_LAST_WEEK_SALES = 5000;

  const today = new Date();
  const startThisWeek = new Date(today);
  startThisWeek.setDate(today.getDate() - 7);
  const startLastWeek = new Date(today);
  startLastWeek.setDate(today.getDate() - 14);

  const sales = await LedgerEntry.find({
    email,
    voucherType: { $in: ["Sale", "SaleReturn"] },
    isReversal: false,
    date: { $gte: startLastWeek },
  })
    .select("voucherType amount date")
    .lean();

  let thisWeekSales = 0;
  let lastWeekSales = 0;

  for (const entry of sales) {
    const amt =
      entry.voucherType === "SaleReturn"
        ? -(entry.amount || 0)
        : entry.amount || 0;
    if (entry.date >= startThisWeek) {
      thisWeekSales += amt;
    } else {
      lastWeekSales += amt;
    }
  }

  thisWeekSales = roundMoney(thisWeekSales);
  lastWeekSales = roundMoney(lastWeekSales);

  if (lastWeekSales < MIN_LAST_WEEK_SALES) {
    return {
      triggered: false,
      domain: "sales-drop",
      summary: "Insufficient baseline sales for comparison",
      checkedWindow: "Last 14 days",
      reason: "Insufficient last week sales for comparison",
    };
  }

  const dropPercent =
    ((lastWeekSales - thisWeekSales) / lastWeekSales) * 100;

  if (dropPercent < DROP_THRESHOLD_PERCENT) {
    return {
      triggered: false,
      domain: "sales-drop",
      summary: "Sales volume is stable",
      checkedWindow: "Last 14 days",
      lastWeekSales,
      thisWeekSales,
      dropPercent: Number(dropPercent.toFixed(2)),
    };
  }

  const revenueDiff = roundMoney(lastWeekSales - thisWeekSales);

  return {
    triggered: true,
    domain: "sales-drop",
    alert: {
      type: "danger",
      title: "Sales dropped significantly",
      why: `Sales dropped ${dropPercent.toFixed(1)}% compared to last week`,
      impact: `₹${revenueDiff.toLocaleString()} less revenue`,
      action: "Follow up customers, review pricing, or push promotions",
      metric: Number(dropPercent.toFixed(2)),
      priority: 95,
    },
    debug: {
      lastWeekSales,
      thisWeekSales,
    },
  };
}

export async function computeStockStagnationAlert(
  email: string
): Promise<AlertEvaluationResult & { count?: number; alerts?: AlertPayload[] }> {
  const DAYS_THRESHOLD = 14;
  const MIN_BLOCKED_VALUE = 10000;

  const [lastSalesAgg, stock] = await Promise.all([
    LedgerEntry.aggregate<{ _id: string; lastSaleAt: Date }>([
      {
        $match: {
          email,
          voucherType: "Sale",
          isReversal: false,
        },
      },
      {
        $group: {
          _id: "$itemName",
          lastSaleAt: { $max: "$date" },
        },
      },
    ]),
    TotalStock.find({ email, quantity: { $gt: 0 } })
      .select("name quantity price")
      .lean(),
  ]);

  const lastSaleMap = new Map<string, Date>();
  for (const row of lastSalesAgg) {
    if (row._id && row.lastSaleAt) {
      lastSaleMap.set(row._id, row.lastSaleAt);
    }
  }

  const now = Date.now();
  const alerts: AlertPayload[] = [];

  for (const item of stock) {
    const itemName = item.name;
    // TotalStock.price stores cumulative stock value at cost
    const stockValue = roundMoney(Math.max(0, item.price || 0));
    if (stockValue < MIN_BLOCKED_VALUE) continue;

    const lastSaleDate = lastSaleMap.get(itemName);
    const daysSinceLastSale = lastSaleDate
      ? Math.max(0, Math.floor((now - new Date(lastSaleDate).getTime()) / 86_400_000))
      : null;

    if (daysSinceLastSale !== null && daysSinceLastSale < DAYS_THRESHOLD) continue;

    alerts.push({
      type: "warning",
      title: "Stock not moving",
      why:
        daysSinceLastSale === null
          ? `${itemName} has never been sold`
          : `${itemName} hasn’t sold in ${daysSinceLastSale} days`,
      impact: `₹${stockValue.toLocaleString()} blocked in inventory`,
      action: "Discount, bundle, or stop reordering this product",
      entity: {
        type: "product",
        name: itemName,
      },
      metric: daysSinceLastSale ?? 999,
      priority: 90,
    });
  }

  alerts.sort((a, b) => b.priority - a.priority);

  if (alerts.length === 0) {
    return {
      triggered: false,
      domain: "stock-stagnation",
      summary: "No stagnant stock above threshold",
      checkedWindow: `Last ${DAYS_THRESHOLD} days`,
      count: 0,
      alerts: [],
    };
  }

  return {
    triggered: true,
    domain: "stock-stagnation",
    count: alerts.length,
    alerts,
    alert: alerts[0],
  };
}
