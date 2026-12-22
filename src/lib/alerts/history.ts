import { fromMinorUnits, toMinorUnits } from "@/src/utils/money";
import type { Activity, Disposition, Settings, Signal } from "./types";
import { DAY, day, sku, type Line } from "./analyse";

export type RecordRow = {
  key: string; signal?: Signal; settings?: Settings; state: Disposition; reason?: string;
  at: Date; until?: Date; followedAt?: Date;
};
export type Receipt = { partyName: string; date: Date; createdAt: Date; amount: number };

export function reconcile(signals: Signal[], records: RecordRow[], now: Date, complete: boolean) {
  const active = new Set(signals.map(s => s.id));
  const hidden = new Set<string>();
  const history: Activity[] = [];
  for (const r of records) {
    if (!r.signal || r.state === "open") continue;
    const resolved = complete && !active.has(r.key);
    const until = r.until?.toISOString();
    const expired = r.until && r.until <= now;
    if (!expired && !resolved) hidden.add(r.key);
    if (!expired || resolved) history.push({ signal: r.signal, state: r.state, reason: r.reason, until, at: r.at.toISOString(), resolved });
  }
  return { alerts: signals.filter(s => !hidden.has(s.id)), history };
}

// Count each posted transaction once even when several follow-ups match it.
export function outcomes(records: RecordRow[], lines: Line[] | undefined, receipts: Receipt[] | undefined, now: Date) {
  const contacts = new Map<string, number>();
  const reminders = new Map<string, number>();
  const slow = new Map<string, number>();
  for (const { signal: s, followedAt: date } of records) {
    if (!s || !date || +now - +date > 30 * DAY) continue;
    const map = s.kind === "receivables" ? reminders : s.kind === "stock-stagnation" ? slow : contacts;
    const id = s.party ?? (s.product && s.unit && sku(s.product, s.unit));
    if (id) map.set(id, Math.min(+date, map.get(id) ?? Infinity));
  }
  const after = (stamp: number | undefined, tx: { date: Date; createdAt?: Date }) =>
    stamp !== undefined && tx.createdAt && +tx.createdAt > stamp && tx.createdAt <= now && tx.date <= now &&
    +tx.date >= day(new Date(stamp));
  const buyers = new Map<string, number>();
  const voided = new Set(lines?.filter(l => l.reversedEntryId).map(l => String(l.reversedEntryId)));
  let sales = 0, cost = 0, paid = 0;
  for (const row of lines ?? []) {
    if (row.voucherType !== "Sale" && row.voucherType !== "SaleReturn") continue;
    if (row.reversedEntryId || voided.has(String(row._id))) continue;
    const sign = row.voucherType === "Sale" ? 1 : -1;
    if (after(contacts.get(row.partyName), row)) {
      const change = sign * Math.abs(toMinorUnits(row.amount));
      sales += change;
      buyers.set(row.partyName, (buyers.get(row.partyName) ?? 0) + change);
    }
    if (after(slow.get(sku(row.itemName, row.unit)), row)) cost += sign * Math.abs(toMinorUnits(row.costAmount ?? 0));
  }
  for (const row of receipts ?? []) if (after(reminders.get(row.partyName), row)) paid += toMinorUnits(row.amount);
  return { sales: lines ? fromMinorUnits(sales) : null, customers: lines ? [...buyers.values()].filter(n => n > 0).length : null,
    cost: lines ? fromMinorUnits(cost) : null, receipts: receipts ? fromMinorUnits(paid) : null };
}
