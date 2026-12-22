import { fromMinorUnits, toMinorUnits } from "@/src/utils/money";

export const limits = {
  slowDays: ["Days without sales", 1, 180],
  stockValue: ["Minimum stock value (₹)", 0, 100000000],
  coverDays: ["Reorder when days left reach", 1, 30],
  drop: ["Sales decline (%)", 1, 100],
  baseline: ["Minimum prior week sales (₹)", 1, 100000000],
  margin: ["Promotion margin (%)", 1, 100],
  balance: ["Minimum customer balance (₹)", 1, 100000000],
} as const;
export type Settings = Record<keyof typeof limits, number>;
export const defaults: Settings = {
  slowDays: 14, stockValue: 10000, coverDays: 7, drop: 15, baseline: 5000, margin: 25, balance: 10000,
};

export function validSettings(value: unknown): value is Settings {
  if (!value || typeof value !== "object" || Object.keys(value).length !== Object.keys(limits).length) return false;
  return (Object.keys(limits) as (keyof Settings)[]).every(key => {
    const n = (value as Settings)[key];
    const [, min, max] = limits[key];
    return Number.isInteger(n) && n >= min && n <= max;
  });
}

export const categories = ["Grow sales", "Inventory", "Collections", "Profitability", "Cash flow"] as const;
export type Section = "inventory" | "parties" | "finance" | "ledger";
export type Signal = {
  id: string;
  kind: string;
  category: typeof categories[number];
  title: string;
  why: string;
  impact: string;
  action: string;
  section: Section;
  details: string[];
  amount: number;
  priority: number;
  label: "Act today" | "This week" | "Opportunity" | "Monitor";
  type: "danger" | "warning" | "info";
  party?: string;
  product?: string;
  unit?: string;
  cost?: number;
  price?: number;
  rate?: number;
  quantity?: number;
  draft?: string;
};

export const reasons = ["Already handled", "Not relevant", "Seasonal", "Incorrect data"];
export type Disposition = "reviewed" | "snoozed" | "dismissed" | "followed" | "open";
export type Activity = {
  signal: Signal;
  state: Disposition;
  reason?: string;
  until?: string;
  at: string;
  resolved: boolean;
};
export type Briefing = {
  alerts: Signal[];
  history: Activity[];
  settings: Settings;
  checkedAt: string;
  notes: string[];
  unavailable: string[];
  outcomes: { receipts: number | null; sales: number | null; customers: number | null; cost: number | null };
  forecast?: number;
  due?: number;
};

export function rupees(value: number) {
  return "₹" + value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

export function discount(cost: number, price: number, percent: number, target: number) {
  const cents = toMinorUnits(price);
  const base = toMinorUnits(cost);
  const sale = Math.round(cents * (100 - percent) / 100);
  const floor = Math.ceil(base * 100 / (100 - target));
  return {
    sale: fromMinorUnits(sale),
    profit: fromMinorUnits(sale - base),
    margin: sale ? (sale - base) * 100 / sale : 0,
    floor: fromMinorUnits(floor),
    max: cents ? Math.floor((cents - floor) * 10000 / cents) / 100 : -1,
  };
}
