"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { ChartColumn, History, RefreshCw, SlidersHorizontal } from "lucide-react";
import { categories, defaults, limits, rupees, type Briefing, type Settings, type Signal } from "@/src/lib/alerts/types";
import { subMoney, sumMoney } from "@/src/utils/money";
import AlertCard, { type Update } from "./AlertCard";
import styles from "./Alerts.module.css";

function when(value: string) {
  return new Date(value).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function Preferences({ current, save, busy }: { current: Settings; save: (settings: Settings) => void; busy: boolean }) {
  const [form, setForm] = useState(current);
  return <form className={styles.box} onSubmit={e => { e.preventDefault(); save(form); }}>
    <h3>Alert thresholds</h3>
    <div className={styles.fields}>
      {(Object.keys(limits) as (keyof Settings)[]).map(key => {
        const [name, min, max] = limits[key];
        return <label key={key}>{name}<input type="number" min={min} max={max} required
          value={Number.isNaN(form[key]) ? "" : form[key]}
          onChange={e => setForm({ ...form, [key]: e.target.valueAsNumber })} /></label>;
      })}
    </div>
    <div className={styles.row}>
      <button className={styles.primary} disabled={busy}>Save thresholds</button>
      <button type="button" onClick={() => setForm(defaults)}>Use defaults</button>
    </div>
  </form>;
}

function Results({ data }: { data: Briefing }) {
  const [funds, setFunds] = useState("");
  const { sales, cost, receipts, customers } = data.outcomes;
  const money = (value: number | null) => value === null ? "Unavailable" : rupees(value);
  return <div className={styles.box}>
    <h3>After recorded actions · Last 30 days</h3>
    <p>Receipts after reminders <b>{money(receipts)}</b> · Net sales after outreach <b>{money(sales)}</b> · Returning buyers <b>{customers ?? "Unavailable"}</b> · Slow stock sold at cost <b>{money(cost)}</b></p>
    <p>These are subsequent transactions for the same customer or product. They can overlap and don’t prove an action caused a sale.</p>
    <h3>Next 7 days</h3>
    <p>{data.forecast === undefined ? "Sales forecast needs 7 selling days in the previous 28 complete days." :
      "Estimated net sales of " + rupees(data.forecast) + " based on the last 4 complete weeks. Sales are not cash receipts."}</p>
    {data.due !== undefined && data.due > 0 && <>
      <p>{rupees(data.due)} in supplier balances due or overdue with confirmed terms. Check other obligations separately.</p>
      <label>Funds available for these bills (₹)<input type="number" min="0" step="0.01" value={funds} onChange={e => setFunds(e.target.value)} /></label>
      {funds !== "" && +funds >= 0 && <output>{+funds >= data.due ? "These bills are covered." : "Estimated shortfall of " + rupees(subMoney(data.due, +funds))}</output>}
    </>}
  </div>;
}

const filters = ["All actions", ...categories, "Act today", "History", "Resolved"] as const;
type Filter = typeof filters[number];

export default function AlertsFeed({ email, onNavigate }: { email: string; onNavigate: (signal: Signal) => void }) {
  const [data, setData] = useState<Briefing>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState("");
  const [filter, setFilter] = useState<Filter>("All actions");
  const [limit, setLimit] = useState(10);
  const pending = useRef<AbortController | null>(null);
  const load = useCallback(async (change?: Update | { settings: Settings }) => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError("");
    let saved = false;
    try {
      if (change) {
        await axios.patch("/api/alerts", { email, ...change }, { signal });
        saved = true;
        if ("settings" in change) setPanel("");
      }
      const result = await axios.get<Briefing>("/api/alerts", { params: { email }, signal });
      if (!signal.aborted) setData(result.data);
    } catch (err) {
      if (!signal.aborted) setError(axios.isAxiosError(err) && err.response?.data?.error ||
        (saved ? "Saved, but the latest results could not be loaded." : change ? "Could not save this change." : "Could not refresh your alerts."));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }, [email]);
  useEffect(() => {
    void load();
    return () => pending.current?.abort();
  }, [load]);

  const choose = (value: Filter) => { setFilter(value); setLimit(10); };
  const toggle = (value: string) => () => setPanel(panel === value ? "" : value);
  const retry = error && <div className={styles.row} role="alert">{error}<button type="button" onClick={() => load()}>Retry</button></div>;
  if (!data) return <div className={styles.feed}>{retry || <p role="status">Checking sales, stock and balances…</p>}</div>;
  const { alerts, history, unavailable } = data;
  const past = filter === "History" || filter === "Resolved";
  const rows = history.filter(r => filter === "Resolved" ? r.resolved : !r.resolved);
  const filtered = alerts.filter(s => filter === "All actions" || filter === s.category || filter === s.label);
  const count = past ? rows.length : filtered.length;
  const repeat = alerts.filter(s => s.kind === "repeat" || s.kind === "retention");
  const balances = alerts.filter(s => s.kind === "receivables");
  const stock = alerts.filter(s => s.kind === "stock-stagnation");
  const value = (list: Signal[], sources: string[]) => sources.some(s => unavailable.includes(s)) ? "Unavailable" : rupees(sumMoney(list.map(s => s.amount)));
  const tiles: [Filter, string, string, string][] = [
    ["Act today", "Act today", String(alerts.filter(s => s.label === "Act today").length), "Urgent actions"],
    ["Grow sales", "Repeat sales estimate", value(repeat, ["Ledger","Stock","Parties"]), repeat.length + " potential buyers"],
    ["Collections", "Flagged balances", value(balances, ["Parties"]), balances.length + " to review"],
    ["Inventory", "Slow stock at cost", value(stock, ["Ledger","Stock"]), stock.length + " slow items"],
  ];
  return <div className={styles.feed} aria-busy={busy}>
    <div className={styles.header}>
      <div><h2>Today’s briefing</h2><p role="status">{busy ? "Updating…" : "Checked " + when(data.checkedAt) + " IST · Open actions only"}</p></div>
      <div className={styles.row}>
        <button type="button" onClick={toggle("results")} aria-expanded={panel === "results"}><ChartColumn size={16} /> Results & forecast</button>
        <button type="button" onClick={toggle("settings")} aria-expanded={panel === "settings"}><SlidersHorizontal size={16} /> Thresholds</button>
        <button type="button" disabled={busy} onClick={() => load()} aria-label="Refresh alerts"><RefreshCw size={16} /></button>
      </div>
    </div>
    {retry}
    {!!unavailable.length && <p role="alert" className={styles.warning}>Some checks are incomplete. Unavailable data · {unavailable.join(", ")}. Refresh to retry.</p>}
    {panel === "settings" && <Preferences current={data.settings} busy={busy} save={settings => load({ settings })} />}
    {panel === "results" && <Results data={data} />}
    <div className={styles.tiles}>
      {tiles.map(([target, label, number, hint]) => <button type="button" key={target} onClick={() => choose(target)} aria-pressed={filter === target}>
        <span>{label}</span><strong>{number}</strong><span>{hint}</span>
      </button>)}
    </div>
    <div className={styles.filters} role="group" aria-label="Filter alerts">
      {filters.map(f => <button key={f} type="button" aria-pressed={filter === f} onClick={() => choose(f)}>
        {f === "History" && <History size={15} />}{f}{f === "All actions" && " (" + alerts.length + ")"}
      </button>)}
    </div>
    {past && <p>Latest actions per alert over 90 days. Resolved means the condition is no longer flagged under your current thresholds.</p>}
    {!count && <div className={styles.box} role="status">
      {past ? "No recorded actions in this view." : filter !== "All actions" ? "No open actions in this category." :
        unavailable.length ? "No actions from the available checks." : "No open actions meet your current thresholds."}
    </div>}
    {past ? rows.slice(0,limit).map(r => <article key={r.signal.id} className={styles.box}>
      <h3>{r.signal.title}</h3>
      <p>{r.resolved ? "Resolved" : r.state === "followed" ? "Action recorded" : r.state} · {when(r.at)} {r.reason && " · " + r.reason}</p>
      {!r.resolved && <div className={styles.row}>
        {r.until && <span>Hidden until {when(r.until)}</span>}
        <button disabled={busy} type="button" onClick={() => load({ id: r.signal.id, state: "open" })}>Restore</button>
      </div>}
    </article>) : filtered.slice(0,limit).map(s => <AlertCard key={s.id} signal={s} busy={busy} save={load} onNavigate={onNavigate} />)}
    {count > limit && <button type="button" onClick={() => setLimit(n => n + 10)}>Show more ({count - limit} remaining)</button>}
    {!!data.notes.length && <details className={styles.notes} open={!alerts.length}>
      <summary>Needs more data ({data.notes.length})</summary>
      {data.notes.map(n => <p key={n}>{n}</p>)}
    </details>}
  </div>;
}
