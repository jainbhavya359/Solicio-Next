import { LedgerEntry } from "@/src/models/LedgerEntryModel";
import { Party } from "@/src/models/PartyModel";
import { TotalStock } from "@/src/models/totalStockModel";
import { StockLayer } from "@/src/models/StockLayerModel";
import { Products } from "@/src/models/ProductModel";
import { Payment } from "@/src/models/PaymentModel";
import { Document } from "@/src/models/DocumentModel";
import { AlertActivity } from "@/src/models/AlertActivityModel";
import { calculateCompositeStockFromMap, type CompositeProductLike } from "@/src/utils/compositeStock";
import { analyse, DAY, day, sku, type Stock, type Line, type Account, type Bill } from "./analyse";
import { reconcile, outcomes, type RecordRow, type Receipt } from "./history";
import { defaults, validSettings } from "./types";

type Product = CompositeProductLike & {
  _id: unknown; name: string; unit: string; quantity: number; sellingPrice?: number; productType: string; isService?: boolean;
};
type Layer = { _id: { name: string; unit: string }; since: Date };
async function loadStock(email: string, end: Date) {
  const [products, stock, layers] = await Promise.all([
    Products.find({ email }).select("name unit quantity sellingPrice productType recipe isService").lean<Product[]>(),
    TotalStock.find({ email }).select("name unit quantity price").lean<Stock[]>(),
    StockLayer.aggregate<Layer>([
      { $match: { email, qtyRemaining: { $gt: 0 }, date: { $lt: end } } },
      { $group: { _id: { name: "$productName", unit: "$unit" }, since: { $min: "$date" } } },
    ]),
  ]);
  const dates = new Map(layers.map(l => [sku(l._id.name, l._id.unit), l.since]));
  const quantities = new Map(products.map(p => [String(p._id), p.quantity]));
  const result = new Map(stock.map(s => [sku(s.name, s.unit), s]));
  for (const p of products) {
    const id = sku(p.name, p.unit);
    if (p.isService) { result.delete(id); continue; }
    const value = result.get(id);
    result.set(id, {
      name: p.name, unit: p.unit, price: value?.price ?? 0, sellingPrice: p.sellingPrice,
      quantity: p.productType === "composite" ? calculateCompositeStockFromMap(p, quantities) : value?.quantity ?? p.quantity,
    });
  }
  return [...result].map(([id, s]) => ({ ...s, since: dates.get(id) }));
}

export async function briefing(email: string, now = new Date()) {
  const date = { $gte: new Date(day(now) - 179 * DAY), $lt: new Date(day(now) + DAY) };
  const unavailable: string[] = [];
  async function source<T>(label: string, query: PromiseLike<T>) {
    try { return await query; }
    catch { unavailable.push(label); return undefined; }
  }
  const [lines, stock, parties, bills, receipts, records] = await Promise.all([
    source("Ledger", LedgerEntry.find({ email, date, voucherType: { $in: ["Sale","SaleReturn","Purchase","PurchaseReturn","Expense"] } })
      .select("date createdAt voucherType voucherNo itemName unit amount costAmount creditQty debitQty partyName reversedEntryId").lean<Line[]>()),
    source("Stock", loadStock(email, date.$lt)),
    source("Parties", Party.find({ email }).select("name type paymentTerms totalSales totalReceived totalPurchases totalPaid").lean<Account[]>()),
    source("Invoices", Document.find({ email, date, docType: { $in: ["INV", null] }, "eInvoice.status": { $ne: "CANCELLED" } })
      .select("date type voucherNo total party.name party.paymentTerms items.name items.unit").lean<Bill[]>()),
    source("Receipts", Payment.find({ email, type: "RECEIVE", date: { $gte: new Date(day(now) - 30 * DAY), $lt: date.$lt } })
      .select("date createdAt partyName amount").lean<Receipt[]>()),
    AlertActivity.find({ email, $or: [{ key: "settings" }, { at: { $gte: new Date(+now - 90 * DAY) } }] })
      .select("-_id -email -__v").sort({ at: -1 }).lean<RecordRow[]>(),
  ]);
  if (!lines && !parties) throw new Error("Business records unavailable");
  const custom = records.find(r => r.key === "settings")?.settings;
  const settings = validSettings(custom) ? custom : defaults;
  const result = analyse({ lines, stock: lines ? stock : undefined, parties, bills }, now, settings);
  const visible = reconcile(result.alerts, records, now, !unavailable.length);
  const report = {
    ...result, ...visible, count: visible.alerts.length, settings, checkedAt: now.toISOString(),
    unavailable, outcomes: outcomes(records, lines, receipts, now),
  };
  return { report, signals: result.alerts };
}

function engine(kind: string) {
  return async (email: string) => {
    const { signals, report } = await briefing(email);
    const alerts = signals.filter(s => s.kind === kind);
    return { domain: kind, triggered: !!alerts.length, count: alerts.length, alerts, alert: alerts[0],
      unavailable: report.unavailable, notes: report.notes };
  };
}
export const computeStockStagnationAlert = engine("stock-stagnation");
export const computeSalesDropAlert = engine("sales-drop");
export const computeReceivablesAlert = engine("receivables");
export const computeHighMarginAlert = engine("high-margin");
