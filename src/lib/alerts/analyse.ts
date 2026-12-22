import { formatBusinessDateYMD, parseBusinessDayStart } from "@/src/utils/dates";
import { fromMinorUnits as money, toMinorUnits as minor } from "@/src/utils/money";
import { defaults, rupees, type Signal, type Settings } from "./types";

export const DAY = 86400000;
export function day(date: Date) {
  return parseBusinessDayStart(formatBusinessDateYMD(date)).getTime();
}
export type Line = {
  _id: unknown; date: Date; createdAt?: Date; voucherNo: string;
  voucherType: "Sale" | "SaleReturn" | "Purchase" | "PurchaseReturn" | "Expense";
  itemName: string; unit: string; partyName: string;
  amount: number; costAmount?: number; creditQty?: number; debitQty?: number;
  reversedEntryId?: unknown;
};
export type Stock = {
  name: string; unit: string; quantity: number; price: number;
  sellingPrice?: number; since?: Date;
};
export type Account = {
  name: string; type: "Customer" | "Supplier"; paymentTerms?: string;
  totalSales?: number; totalReceived?: number; totalPurchases?: number; totalPaid?: number;
};
export type Bill = {
  date: Date; type: "Invoice" | "Bill"; voucherNo: string; total: number;
  party: { name: string; paymentTerms?: string };
  items?: { name: string; unit: string }[];
};
export type Sources = { lines?: Line[]; stock?: Stock[]; parties?: Account[]; bills?: Bill[] };
export const sku = (name: string, unit: string) => JSON.stringify([name, unit]);
const key = (l: Line) => sku(l.itemName, l.unit);
const signed = (l: Line, amount: number) => l.voucherType === "SaleReturn" ? -Math.abs(minor(amount)) : minor(amount);
const total = (rows: Line[]) => rows.reduce((sum, l) => sum + signed(l, l.amount), 0);
const amount = (paise: number) => rupees(money(paise));
const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
function group<T>(items: T[], get: (item: T) => string) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const id = get(item);
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(item);
  }
  return map;
}

type Candidate = Omit<Signal, "priority" | "label" | "type" | "id">;
export function analyse(data: Sources, now: Date, settings: Settings = defaults) {
  const today = day(now);
  // The business day has a fixed IST offset. Count calendar boundaries, including partial days.
  const age = (date: Date) => Math.ceil((today - date.getTime()) / DAY);
  const notes: string[] = [];
  const alerts: Signal[] = [];
  const rows = (data.lines ?? []).filter(l => l.date.getTime() < today + DAY && l.date.getTime() >= today - 179 * DAY);
  const sales = rows.filter(l => l.voucherType === "Sale" || l.voucherType === "SaleReturn");
  const voided = new Set(rows.filter(l => l.reversedEntryId).map(l => String(l.reversedEntryId)));
  const active = sales.filter(l => !voided.has(String(l._id)) && !l.reversedEntryId);
  const inventory = new Map(data.stock?.map(s => [sku(s.name, s.unit), s]));
  const recent = sales.filter(l => age(l.date) < 30);
  const revenue = total(recent);
  const scale = Math.max(1000000, revenue / 4);
  function add(item: Candidate, urgency: number, confidence = 1, ease = 1, occurrence = "") {
    const impact = Math.min(1, minor(item.amount) / scale);
    const priority = Math.round(35 * impact + 30 * urgency + 20 * confidence + 15 * ease);
    const opportunity = item.category === "Grow sales";
    const label = urgency >= 0.9 ? "Act today" : opportunity ? "Opportunity" : urgency >= 0.45 ? "This week" : "Monitor";
    const id = JSON.stringify([item.kind, item.party, item.product, item.unit, occurrence]);
    alerts.push({ ...item, id, priority, label, type: label === "Act today" ? "danger" : opportunity ? "info" : "warning" });
  }

  const week = sales.filter(l => age(l.date) < 7);
  const previous = sales.filter(l => age(l.date) >= 7 && age(l.date) < 14);
  const before = total(previous);
  const gap = before - total(week);
  if (data.lines && before < minor(settings.baseline)) {
    notes.push("Weekly comparison needs at least " + rupees(settings.baseline) + " in the preceding 7 days.");
  } else if (before > 0 && gap * 100 >= settings.drop * before) {
    const byProduct = group([...week, ...previous], key);
    const changes = [...byProduct.values()].map(lines => ({
      name: lines[0].itemName + " (" + lines[0].unit + ")",
      change: total(lines.filter(l => age(l.date) >= 7)) - total(lines.filter(l => age(l.date) < 7)),
    })).sort((a, b) => b.change - a.change);
    const losses = changes.filter(c => c.change > 0).slice(0, 4);
    const other = gap - losses.reduce((sum, c) => sum + c.change, 0);
    add({
      kind: "sales-drop", category: "Grow sales", section: "ledger",
      title: "Review a " + fmt(100 * gap / before) + "% drop in net sales",
      why: amount(total(week)) + " in the last 7 days including today, down from " + amount(before) + ".",
      impact: amount(gap) + " lower sales", amount: money(gap),
      action: "Check sales and returns for " + losses[0].name + " first.",
      details: [...losses.map(c => c.name + " fell by " + amount(c.change)),
        ...(other ? ["Other products " + (other < 0 ? "gained " : "lost ") + amount(Math.abs(other))] : []),
        "Net sales exclude tax and include returns. Today is still in progress."],
    }, 1, 0.85, 0.7);
  }

  const productLines = group(active, key);
  const financials = group(sales, key);
  const purchases = group(rows.filter(l => l.voucherType === "Purchase"), key);
  let missingAge = 0;
  for (const [id, s] of inventory) {
    const history = productLines.get(id) ?? [];
    const sold = history.filter(l => l.voucherType === "Sale");
    const last = sold.reduce((n, l) => Math.min(n, age(l.date)), Infinity);
    const days = Math.min(last, s.since ? age(s.since) : Infinity);
    const month = history.filter(l => age(l.date) < 30);
    const qty = month.reduce((q, l) => q + (l.creditQty || 0) - (l.debitQty || 0), 0);
    const rate = qty / 30;
    const cover = rate > 0 ? s.quantity / rate : Infinity;
    const cost = s.quantity > 0 && s.price > 0 ? money(minor(s.price) / s.quantity) : undefined;
    const item = { product: s.name, unit: s.unit, section: "inventory" as const, cost, price: s.sellingPrice, quantity: s.quantity };
    const onHand = fmt(s.quantity) + " " + s.unit + " on hand";
    const stockValue = rupees(s.price) + " at cost";
    if (s.quantity > 0 && days === Infinity) missingAge++;
    const stale = s.quantity > 0 && days !== Infinity && days >= settings.slowDays && s.price >= settings.stockValue;
    if (stale) {
      add({ ...item, kind: "stock-stagnation", category: "Inventory",
        title: "Review slow stock · " + s.name, amount: s.price, impact: stockValue,
        why: onHand + " with no recorded sale for " + (days >= 180 ? "at least 180" : days) + " days.",
        action: "Check the price floor before offering a discount or placing another order.",
        details: ["Threshold of " + settings.slowDays + " days and " + rupees(settings.stockValue) + " at cost.",
          "Age uses the more recent of the oldest remaining stock layer and the last recorded sale."],
      }, days >= 2 * settings.slowDays ? 0.8 : 0.5, 0.9, 0.8, String(today - days * DAY));
    } else if (rate > 0 && cover <= settings.coverDays) {
      const demand = Math.max(0, Math.ceil(rate * 14 - s.quantity));
      add({ ...item, rate, kind: "reorder", category: "Inventory",
        title: (s.quantity ? "Plan a reorder · " : "Out of stock · ") + s.name,
        amount: money(Math.max(0, total(month))), impact: s.quantity ? fmt(cover) + " days left" : "Sold out",
        why: onHand + " at " + fmt(rate) + " per day over the last 30 days.",
        action: "Check incoming orders and supplier lead time before buying.",
        details: ["Estimated demand of " + fmt(demand) + " additional " + s.unit + " for 14 days of cover.",
          "Based on " + fmt(qty) + " net units over 30 days. Excludes open orders and seasonal changes."],
      }, cover <= 3 ? 1 : 0.7, qty >= 5 ? 0.9 : 0.5);
    } else if (rate > 0 && cover > 90 && s.price >= settings.stockValue) {
      add({ ...item, kind: "excess", category: "Inventory", title: "Check excess stock · " + s.name,
        amount: s.price, impact: stockValue, why: onHand + " could last " + fmt(cover) + " days.",
        action: "Review planned purchases before adding stock.", details: ["Estimate based on " + fmt(qty) + " net units sold in 30 days."],
      }, 0.35, 0.7);
    }

    const buys = (purchases.get(id) ?? []).filter(l => l.debitQty && !voided.has(String(l._id))).sort((a,b) => +b.date - +a.date);
    if (buys.length >= 2 && age(buys[0].date) < 30) {
      const [current, prior] = buys.map(l => minor(l.amount) / l.debitQty!);
      if (prior > 0 && current >= prior * 1.05) add({
        ...item, kind: "price", category: "Profitability", amount: money(current - prior),
        title: "Purchase cost rose · " + s.name, impact: fmt((current / prior - 1) * 100) + "% increase",
        why: amount(current) + " per " + s.unit + " compared with " + amount(prior) + " previously.",
        action: "Check your selling price against the new cost.", details: ["Last two purchases, excluding tax."],
      }, 0.6, 1, 1, buys[0].voucherNo);
    }
  }
  if (missingAge) notes.push(missingAge + " stocked item(s) need a sale or stock layer date to check age.");
  for (const [id, lines] of financials) {
    const sample = lines[0];
    const s = inventory.get(id);
    const name = sample.itemName;
    const item = { product: name, unit: sample.unit, section: "inventory" as const };
    const current = lines.filter(l => age(l.date) < 30);
    const prior = lines.filter(l => age(l.date) >= 30 && age(l.date) < 60);
    const margin = (list: Line[]) => {
      const value = total(list);
      if (value <= 0 || list.some(l => !l.costAmount)) return;
      const cost = list.reduce((n, l) => n + signed(l, l.costAmount!), 0);
      if (cost <= 0) return;
      return { pct: 100 * (value - cost) / value, profit: value - cost };
    };
    const a = margin(current);
    const b = margin(prior);
    const live = (productLines.get(id) ?? []).filter(l => age(l.date) < 30);
    const sold = live.filter(l => l.voucherType === "Sale");
    const qty = sold.reduce((n,l) => n + (l.creditQty || 0), 0);
    const returned = live.reduce((n,l) => n + (l.debitQty || 0), 0);
    const loss = sold.filter(l => minor(l.amount) < minor(l.costAmount || 0));
    if (loss.length) {
      const diff = loss.reduce((n,l) => n + minor(l.costAmount!) - minor(l.amount), 0);
      add({ ...item, kind: "loss", section: "ledger", category: "Profitability", title: "Below-cost sales · " + name,
        amount: money(diff), impact: amount(diff) + " gross loss", why: loss.length + " sale(s) below recorded cost in 30 days.",
        action: "Review discounts on these vouchers.", details: loss.slice(0, 8).map(l => l.voucherNo + " sold for " + rupees(l.amount) + " against " + rupees(l.costAmount!) + " cost."),
      }, 1, 1, 1, loss.map(l => l.voucherNo).sort().at(-1));
    } else if (a && b && b.pct - a.pct >= 5) {
      add({ ...item, kind: "erosion", category: "Profitability", title: "Margin fell · " + name,
        amount: money(total(current) * (b.pct - a.pct) / 100), impact: fmt(b.pct - a.pct) + " points lower",
        why: fmt(a.pct) + "% gross margin, down from " + fmt(b.pct) + "%.", action: "Compare purchase costs and discounts.",
        details: ["Last 30 days vs the preceding 30, including returns and recorded cost of sales."],
      }, 0.7);
    } else if (s && s.quantity > 0 && a && a.pct >= settings.margin && qty - returned >= 3 && s.quantity > (qty - returned) * settings.coverDays / 30) {
      const gain = money(a.profit / (qty - returned));
      const units = Math.min(10, Math.floor(s.quantity));
      const buyers = [...new Set(sold.map(l => l.partyName).filter(n => n && n.toLowerCase() !== "cash"))].slice(0, 3);
      add({ ...item, kind: "high-margin", category: "Grow sales", title: "Promote " + name,
        amount: money(a.profit), impact: fmt(a.pct) + "% gross margin",
        why: fmt(qty - returned) + " net units sold in 30 days · " + fmt(s.quantity) + " available.",
        action: "Consider featuring this item in your next quote.",
        details: [rupees(gain) + " average gross profit per unit.", amount(a.profit) + " recorded gross profit in 30 days, before overhead.",
          ...(units ? ["Selling " + units + " more at that average would yield about " + amount(a.profit * units / (qty - returned)) + " gross profit."] : []),
          ...(buyers.length ? ["Recent buyers · " + buyers.join(", ")] : [])],
      }, 0.4, 0.9);
    }
    if (qty >= 5 && returned >= qty * 0.1) add({
      ...item, section: "ledger", kind: "returns", category: "Profitability", title: "Investigate returns · " + name,
      amount: money(Math.abs(total(live.filter(l => l.voucherType === "SaleReturn")))), impact: fmt(returned) + " units returned",
      why: fmt(qty) + " sold and " + fmt(returned) + " returned in 30 days.", action: "Check return reasons and supplier quality.",
      details: ["Returns may relate to earlier purchases. Reversals are excluded."],
    }, 0.65);
  }
  const bills = (data.bills ?? []).filter(b => b.party?.name && age(b.date) >= 0);
  const docs = group(bills, b => b.party.name);
  const accounts = data.parties ?? [];
  const customerBalance = (p: Account) => Math.max(0, minor(p.totalSales ?? 0) - minor(p.totalReceived ?? 0));
  const outstanding = accounts.reduce((n,p) => p.type === "Customer" ? n + customerBalance(p) : n, 0);
  const customers = group(active, l => l.partyName);
  let due = 0;
  let regular = 0;
  let undated = 0;
  for (const p of accounts) {
    if (!p.name || p.name.toLowerCase() === "cash") continue;
    const supplier = p.type === "Supplier";
    const balance = supplier ? minor(p.totalPurchases ?? 0) - minor(p.totalPaid ?? 0) : customerBalance(p);
    const party = p.name;
    const invoices = (docs.get(party) ?? []).filter(b => b.type === (supplier ? "Bill" : "Invoice"));
    // Party receipts have no general invoice allocation. Only date an unambiguous balance.
    const bill = invoices.length === 1 && Number.isFinite(invoices[0].total) &&
      minor(invoices[0].total) === minor((supplier ? p.totalPurchases : p.totalSales) ?? 0)
      ? invoices[0] : undefined;
    const terms = bill?.party.paymentTerms?.trim().toUpperCase().replace(/ /g, "_");
    const termDays = terms === "IMMEDIATE" ? 0 : terms?.match(/^NET_(7|15|30)$/) ? Number(terms.slice(4)) : undefined;
    const left = bill && termDays !== undefined ? termDays - age(bill.date) : undefined;
    const overdue = left !== undefined && left < 0;
    const concentrated = !supplier && outstanding > balance && balance >= outstanding * 0.4;
    if (balance > 0 && left === undefined) undated++;
    if (supplier && balance > 0 && left !== undefined && left <= 7) due += balance;
    if (balance > 0 && (supplier ? left !== undefined && left <= 7 : balance >= minor(settings.balance) || overdue || concentrated)) {
      const timing = left === undefined ? "Confirm payment terms and allocation." : overdue
        ? Math.abs(left) + " days overdue." : left ? "Due in " + left + " days." : "Due today.";
      add({
        kind: supplier ? "payable" : "receivables", party, section: "parties",
        category: supplier ? "Cash flow" : "Collections", amount: money(balance),
        title: (supplier ? "Plan payment to " : "Review balance · ") + party,
        impact: amount(balance) + (supplier ? " payable" : " outstanding"),
        why: timing + (concentrated ? " Accounts for " + fmt(100 * balance / outstanding) + "% of customer balances." : ""),
        action: supplier ? "Check available funds and schedule payment." : "Check recent receipts before following up.",
        details: [bill && left !== undefined ? bill.voucherNo + " · " + formatBusinessDateYMD(bill.date) + " · " + terms :
          "No confirmed invoice due date. This is the party balance, including invoice taxes.",
          "Recorded terms · " + (p.paymentTerms || "Unspecified")],
        draft: supplier ? undefined : "Hello " + party + ", our records show an outstanding balance of " + amount(balance) +
          ". Could you confirm the payment status or share the payment reference? Thank you.",
      }, overdue || (left !== undefined && left <= 1) ? 1 : 0.55, left === undefined ? 0.7 : 1, 1, bill?.voucherNo);
    }
    if (supplier) continue;
    const records = customers.get(party) ?? [];
    const days = [...group(records, l => String(day(l.date))).entries()]
      .filter(([,ls]) => total(ls) > 0).sort(([a],[b]) => Number(b) - Number(a));
    if (days.length < 3 || total(records) <= 0) continue;
    const gaps = days.slice(1).map(([date], i) => (Number(days[i][0]) - Number(date)) / DAY).sort((a,b) => a - b);
    const cycle = (gaps[Math.floor(gaps.length / 2)] + gaps[Math.ceil(gaps.length / 2) - 1]) / 2;
    if (gaps.some(n => n < cycle * 0.5 || n > cycle * 1.5)) continue;
    regular++;
    const elapsed = (today - Number(days[0][0])) / DAY;
    if (elapsed < cycle || overdue) continue;
    const match = days[0][1].find(l => l.voucherType === "Sale" && (inventory.get(key(l))?.quantity ?? 0) > 0);
    if (!match) continue;
    const inactive = elapsed >= cycle * 2;
    const estimate = money(total(records) / days.length);
    add({
      kind: inactive ? "retention" : "repeat", party, category: "Grow sales", section: "parties",
      title: (inactive ? "Reconnect with " : "Check reorder needs · ") + party,
      amount: estimate, impact: rupees(estimate) + " average buying day",
      why: "Last purchase " + elapsed + " days ago. Usually every " + fmt(cycle) + " days.",
      action: "Ask whether they need more " + match.itemName + ".",
      details: [days.length + " buying days in 180 days. Estimate uses historical net sales before tax, not a confirmed order.",
        match.itemName + " is in stock. Last purchase on " + formatBusinessDateYMD(match.date) + "."],
      draft: "Hello " + party + ", would you like to reorder " + match.itemName + " or check current pricing? We're happy to help.",
    }, inactive ? 0.75 : 0.55, Math.min(0.95, days.length / 6), 1, days[0][0]);
  }
  if (data.lines && data.parties && !regular) notes.push("Reorder predictions need at least 3 regularly spaced buying days per named customer in 180 days.");
  if (undated) notes.push(undated + " party balance(s) lack an unambiguous invoice allocation or due date. Excluded from overdue and supplier forecasts.");

  // Only count items joined by an actual invoice, never by a shared purchase date.
  const counts = new Map<string, number>();
  const pairs = new Map<string, number>();
  const reversedVouchers = new Set(rows.filter(l => voided.has(String(l._id))).map(l => l.voucherNo));
  for (const b of bills) {
    if (b.type !== "Invoice" || reversedVouchers.has(b.voucherNo)) continue;
    const items = [...new Set(b.items?.map(i => sku(i.name, i.unit)))].filter(id => (inventory.get(id)?.quantity ?? 0) > 0).sort();
    for (const id of items) counts.set(id, (counts.get(id) ?? 0) + 1);
    if (items.length > 30) continue;
    items.forEach((id,i) => items.slice(i+1).forEach(second => {
      const pair = JSON.stringify([id, second]);
      pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
    }));
  }
  for (const [pair, count] of pairs) {
    const [a,b] = JSON.parse(pair) as string[];
    const n = counts.get(a)!;
    if (count < 3 || n < 5 || count / n < 0.4) continue;
    const first = inventory.get(a)!;
    const second = inventory.get(b)!;
    add({
      kind: "bundle", product: first.name, unit: first.unit, section: "inventory", category: "Grow sales",
      title: "Pair " + first.name + " with " + second.name, amount: 0, impact: count + " joint purchases",
      why: count + " of " + n + " invoices for " + first.name + " also included " + second.name + ".",
      action: "Offer both items together on the next quote.", details: ["Both items are in stock. Based on linked invoice lines over 180 days."],
    }, 0.35, Math.min(1, n / 10), 1, b);
  }

  const expenses = rows.filter(l => l.voucherType === "Expense" && age(l.date) < 60);
  const spend = total(expenses.filter(l => age(l.date) < 30));
  const past = total(expenses) - spend;
  if (past > 0 && spend >= past * 1.2) add({
    kind: "expenses", category: "Profitability", section: "finance", title: "Review rising expenses",
    amount: money(spend - past), impact: amount(spend - past) + " increase",
    why: amount(spend) + " in 30 days compared with " + amount(past) + " in the preceding 30.",
    action: "Check expense postings for one-off costs.", details: ["Recorded expense vouchers only."],
  }, 0.65);
  const complete = sales.filter(l => age(l.date) > 0 && age(l.date) <= 28);
  const forecast = new Set(complete.filter(l => l.voucherType === "Sale").map(l => day(l.date))).size >= 7
    ? money(Math.max(0, total(complete)) / 4) : undefined;
  return { alerts: alerts.sort((a,b) => b.priority - a.priority || a.id.localeCompare(b.id)), notes,
    forecast, due: data.parties && data.bills ? money(due) : undefined };
}
