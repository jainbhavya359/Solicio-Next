import { describe, it, expect } from "vitest";
import { analyse, DAY, day, type Line, type Stock, type Account, type Bill } from "@/src/lib/alerts/analyse";
import { reconcile, outcomes, type RecordRow } from "@/src/lib/alerts/history";
import { discount, defaults, validSettings } from "@/src/lib/alerts/types";

const now = new Date("2026-12-22T07:00:00Z");
const ago = (n: number) => new Date(+now - n * DAY);
function sale(days: number, extra: Partial<Line> = {}): Line {
  return { _id: days, date: ago(days), createdAt: ago(days), voucherNo: "INV-" + days, voucherType: "Sale",
    itemName: "Mouse", unit: "pcs", partyName: "Acme", creditQty: 3, amount: 6000.05, costAmount: 3000, ...extra };
}
const stock: Stock = { name: "Mouse", unit: "pcs", quantity: 20, price: 20000, since: ago(60) };
const party: Account = { name: "Acme", type: "Customer", totalSales: 20000.05, totalReceived: 5000 };
const invoice: Bill = { date: ago(20), type: "Invoice", voucherNo: "INV-2",
  party: { name: "Acme", paymentTerms: "NET_15" }, total: 20000.05 };

describe("Alerts briefing", () => {
  it("does not label missing data healthy or flag new inventory immediately", () => {
    const result = analyse({ lines: [], stock: [{ ...stock, since: ago(1) }, { ...stock, name: "Other", since: undefined }] }, now);
    expect(result.alerts).toHaveLength(0);
    expect(result.notes.join(" ")).toMatch(/Weekly comparison.*layer date/);
    expect(result.forecast).toBeUndefined();
  });
  it("includes every qualifying never-sold SKU and separates different units", () => {
    const result = analyse({ lines: [sale(1)], stock: [stock, { ...stock, unit: "box" }, { ...stock, name: "Laptop", since: ago(14) }] }, now);
    expect(result.alerts.filter(a => a.kind === "stock-stagnation").map(a => a.unit).sort()).toEqual(["box","pcs"]);
    expect(new Set(result.alerts.map(a => a.id)).size).toBe(result.alerts.length);
    expect(analyse({ lines: [], stock: [stock] }, now, { ...defaults, slowDays: 61 }).alerts).toHaveLength(0);
  });
  it("uses business days, closed return signs and no future sales", () => {
    const midnight = day(now);
    const lines = [
      sale(7, { date: new Date(midnight - 6 * DAY - 1) }),
      sale(6, { date: new Date(midnight - 6 * DAY), amount: 3000.01 }),
      sale(1, { voucherType: "SaleReturn", amount: 100 }),
      sale(2, { voucherType: "SaleReturn", amount: -50, reversedEntryId: "old" }), sale(-1),
    ];
    const drop = analyse({ lines }, now).alerts.find(a => a.kind === "sales-drop");
    expect(drop?.amount).toBe(3150.04);
    expect(drop?.details[0]).toContain("3,150.04");
  });
  it("identifies profitable sellers, loss and demand separately", () => {
    const result = analyse({ lines: [sale(1)], stock: [stock] }, now);
    expect(result.alerts.find(a => a.kind === "high-margin")?.amount).toBe(3000.05);
    const lost = analyse({ lines: [sale(1, { costAmount: 6500 })], stock: [{ ...stock, quantity: 0, price: 0 }] }, now);
    expect(lost.alerts.map(a => a.kind).sort()).toEqual(["loss","reorder"]);
    expect(lost.alerts.find(a => a.kind === "loss")?.amount).toBe(499.95);
    const reversal = sale(0, { voucherType: "SaleReturn", reversedEntryId: 1, amount: -6000.05, costAmount: -3000 });
    expect(analyse({ lines: [sale(1), reversal], stock: [{ ...stock, quantity: 0 }] }, now).alerts).toHaveLength(0);
  });
  it("checks availability, regular buying days, inactivity and anonymous buyers", () => {
    const repeat = (days: number[], quantity = 20, name = "Acme") => analyse({
      lines: days.map(n => sale(n, { partyName: name })), parties: [{ name, type: "Customer" }], stock: [{ ...stock, quantity }],
    }, now).alerts.find(a => a.party === name);
    expect(repeat([10,20,30])?.kind).toBe("repeat");
    expect(repeat([20,30,40])?.kind).toBe("retention");
    expect(repeat([10,20,30],0)).toBeUndefined();
    expect(repeat([10,20,30],10,"Cash")).toBeUndefined();
    expect(repeat([10,20,20])).toBeUndefined();
    expect(repeat([20,21,53])).toBeUndefined();
  });
  it("shows party totals, dates only reconciled invoices, and clears paid balances", () => {
    const check = (bills: Bill[], p = party) => analyse({ parties: [p], bills, lines: [sale(140)] }, now).alerts[0];
    expect(check([])?.amount).toBe(15000.05);
    expect(check([])?.why).not.toContain("overdue");
    expect(check([invoice])?.why).toContain("5 days overdue");
    expect(check([invoice, invoice])?.why).not.toContain("overdue");
    expect(check([invoice], { ...party, totalReceived: party.totalSales })).toBeUndefined();
    const supplier = { ...party, type: "Supplier" as const, totalPurchases: invoice.total, totalPaid: 20 };
    expect(analyse({ parties: [supplier], bills: [{ ...invoice, type: "Bill" }] }, now).due).toBe(19980.05);
  });
  it("requires real invoice links for bundles", () => {
    const stockItems = [stock, { ...stock, name: "Keyboard" }];
    const bills = Array.from({ length: 5 }, (_, i) => ({ ...invoice, voucherNo: String(i), items: stockItems }));
    expect(analyse({ lines: [], stock: stockItems, bills }, now).alerts.some(a => a.kind === "bundle")).toBe(true);
    expect(analyse({ lines: [], stock: stockItems, bills: bills.slice(0,2) }, now).alerts.some(a => a.kind === "bundle")).toBe(false);
  });
  it("calculates gross profit, loss and a conservative target floor", () => {
    expect(discount(90000,105000,15,10)).toMatchObject({ profit: -750, floor: 100000, max: 4.76 });
    expect(discount(10,20,5,25)).toMatchObject({ sale: 19, floor: 13.34, profit: 9 });
    expect(validSettings(defaults)).toBe(true);
    expect(validSettings({ ...defaults, drop: 0 })).toBe(false);
    expect(validSettings({ ...defaults, extra: 22 })).toBe(false);
  });
  it("restores expired snoozes and avoids resolving alerts during failed checks", () => {
    const signals = analyse({ lines: [], stock: [stock] }, now).alerts;
    const record: RecordRow = { key: signals[0].id, signal: signals[0], state: "snoozed", at: ago(1), until: ago(-1) };
    expect(reconcile(signals, [record], now, true).alerts).toHaveLength(0);
    expect(reconcile(signals, [record], ago(-2), true).alerts).toHaveLength(1);
    expect(reconcile([], [record], now, false).history[0].resolved).toBe(false);
    expect(reconcile([], [record], now, true).history[0].resolved).toBe(true);
  });
  it("counts observed transactions once and only after a recorded action", () => {
    const s = analyse({ parties: [party] }, now).alerts[0];
    const record: RecordRow = { key: s.id, signal: s, at: ago(3), followedAt: ago(3), state: "followed" };
    const receipt = { partyName: party.name, amount: 150.05, date: ago(1), createdAt: ago(1) };
    const result = outcomes([record,record], [], [receipt, { ...receipt, createdAt: ago(4) }], now);
    expect(result.receipts).toBe(150.05);
    expect(outcomes([record], undefined, undefined, now).sales).toBeNull();
  });
  it("excludes voided and fully returned sales from returning buyer counts", () => {
    const lines = [sale(10), sale(20), sale(30)];
    const s = analyse({ parties: [{ name: "Acme", type: "Customer" }], stock: [stock], lines }, now)
      .alerts.find(a => a.kind === "repeat")!;
    const record: RecordRow = { key: s.id, signal: s, at: ago(3), followedAt: ago(3), state: "followed" };
    expect(outcomes([record], [sale(2)], [], now).customers).toBe(1);
    expect(outcomes([record], [sale(2), sale(1, { voucherType: "SaleReturn" })], [], now).customers).toBe(0);
    expect(outcomes([record], [sale(2), sale(1, { voucherType: "SaleReturn", reversedEntryId: 2 })], [], now))
      .toMatchObject({ customers: 0, sales: 0 });
  });
  it("detects cost and margin changes, expense growth and a supported weekly estimate", () => {
    const lines = Array.from({ length: 7 }, (_, i) => sale(i+1));
    lines.push(sale(34, { costAmount: 2000 }), sale(38, { voucherType: "Expense", amount: 150 }),
      sale(2, { voucherType: "Expense", amount: 210 }), sale(20, { voucherType: "Purchase", amount: 100, debitQty: 2 }),
      sale(1, { voucherType: "Purchase", amount: 120, debitQty: 2 }));
    const result = analyse({ lines, stock: [stock] }, now);
    expect(result.alerts.map(a => a.kind)).toEqual(expect.arrayContaining(["price","expenses","erosion"]));
    expect(result.forecast).toBe(10500.09);
  });
});
