"use client";

import { useState } from "react";
import { ArrowUpRight, ChartNoAxesCombined, CircleDollarSign, Coins, Package, Wallet } from "lucide-react";
import { discount, reasons, rupees, type Disposition, type Signal } from "@/src/lib/alerts/types";
import styles from "./Alerts.module.css";

const icons = {
  "Grow sales": ChartNoAxesCombined, Inventory: Package, Collections: Wallet,
  Profitability: Coins, "Cash flow": CircleDollarSign,
};
const navigation = { inventory: "View stock", ledger: "Review ledger", finance: "Open finance", parties: "View party" };

function Pricing({ signal }: { signal: Signal }) {
  const [price, setPrice] = useState(String(signal.price || ""));
  const [target, setTarget] = useState("10");
  const [percent, setPercent] = useState("5");
  const valid = Number(price) >= 0.01 && Number(price) <= 1e10 && target !== "" && +target >= 0 && +target <= 99 &&
    percent !== "" && +percent >= 0 && +percent <= 100;
  const result = valid ? discount(signal.cost!, +price, +percent, +target) : null;
  return <div className={styles.stack}>
    <p>Average stock cost of {rupees(signal.cost!)} per {signal.unit}. Enter a selling price before tax. Actual FIFO cost may differ.</p>
    <div className={styles.fields}>
      <label>Unit price (₹)<input type="number" min="0.01" step="0.01" value={price} onChange={e => setPrice(e.target.value)} /></label>
      <label>Discount (%)<input type="number" min="0" max="100" value={percent} onChange={e => setPercent(e.target.value)} /></label>
      <label>Minimum margin (%)<input type="number" min="0" max="99" value={target} onChange={e => setTarget(e.target.value)} /></label>
    </div>
    <output>{result ? <>
      Selling price {rupees(result.sale)} · Gross {result.profit < 0 ? "loss" : "profit"} {rupees(Math.abs(result.profit))} · {result.sale ? result.margin.toFixed(1) + "% margin" : "No revenue"}
      <br />Price floor {rupees(result.floor)} · {result.max < 0 ? "Price already below target" : "Maximum discount " + result.max + "%"}
      {result.sale < result.floor && <strong className={styles.warning}> · Below target</strong>}
    </> : "Enter a positive price, a 0–100% discount and a 0–99% margin."}</output>
  </div>;
}

function Reorder({ signal }: { signal: Signal }) {
  const [days, setDays] = useState("14");
  const [incoming, setIncoming] = useState("0");
  const valid = Number.isInteger(+days) && +days > 0 && +days <= 365 && incoming !== "" && +incoming >= 0;
  return <div className={styles.stack}>
    <div className={styles.fields}>
      <label>Target days of stock<input type="number" min="1" max="365" value={days} onChange={e => setDays(e.target.value)} /></label>
      <label>Units on order<input type="number" min="0" value={incoming} onChange={e => setIncoming(e.target.value)} /></label>
    </div>
    <output>{valid ? "Estimated additional order · " + Math.max(0, Math.ceil(signal.rate! * +days - signal.quantity! - +incoming)) + " " + signal.unit : "Check target days and incoming units."}</output>
    <p>Uses the last 30 days of net demand. Include supplier lead time in your target.</p>
  </div>;
}

function Draft({ initial }: { initial: string }) {
  const [message, setMessage] = useState(initial);
  const [feedback, setFeedback] = useState("");
  return <div className={styles.stack}>
    <label>Review your message<textarea rows={3} value={message} onChange={e => { setMessage(e.target.value); setFeedback(""); }} /></label>
    <div className={styles.row}>
      <button type="button" disabled={!message.trim()} onClick={async () => {
        try { await navigator.clipboard.writeText(message); setFeedback("Copied"); }
        catch { setFeedback("Select the text to copy it manually."); }
      }}>Copy draft</button>
      {message.trim() && <a href={"https://wa.me/?text=" + encodeURIComponent(message)} target="_blank" rel="noopener noreferrer">Open WhatsApp <ArrowUpRight size={15} /></a>}
      <span role="status">{feedback}</span>
    </div>
    <p>Choose the recipient and send the message yourself. Record the follow-up once you’ve contacted them.</p>
  </div>;
}

export type Update = { id: string; state: Disposition; days?: number; reason?: string };

export default function AlertCard({ signal: s, save, busy, onNavigate }: {
  signal: Signal; busy: boolean; save: (update: Update) => void; onNavigate: (signal: Signal) => void;
}) {
  const [panel, setPanel] = useState("");
  const Icon = icons[s.category];
  const tool = s.draft ? "Draft message" : s.rate ? "Plan reorder" : s.cost ? "Check discount" : "";
  const toggle = (name: string) => () => setPanel(panel === name ? "" : name);
  const record = (state: Disposition, days?: number, reason?: string) => save({ id: s.id, state, days, reason });
  return <article className={styles.card} data-tone={s.type}>
    <div className={styles.icon}><Icon size={21} aria-hidden /></div>
    <div className={styles.body}>
      <div className={styles.row}><span className={styles.badge}>{s.label}</span><span>{s.category}</span></div>
      <div className={styles.title}><h3>{s.title}</h3><strong>{s.impact}</strong></div>
      <p>{s.why} {s.action}</p>
      <div className={styles.row}>
        {tool && <button type="button" className={styles.primary} aria-expanded={panel === "tool"} onClick={toggle("tool")}>{tool}</button>}
        <button type="button" className={tool ? "" : styles.primary} onClick={() => onNavigate(s)}>{navigation[s.section]} <ArrowUpRight size={15} /></button>
        <button type="button" className={styles.quiet} aria-expanded={panel === "details"} onClick={toggle("details")}>Why this alert?</button>
        <button type="button" className={styles.quiet} aria-expanded={panel === "manage"} onClick={toggle("manage")}>Manage</button>
      </div>
      {panel && <div className={styles.inset}>
        {panel === "details" && <div className={styles.stack}>
          {s.details.map((text, i) => <p key={i}>{text}</p>)}
          <p>Ranked by financial impact, urgency, evidence and ease of action.</p>
        </div>}
        {panel === "tool" && (s.draft ? <Draft initial={s.draft} /> : s.rate ? <Reorder signal={s} /> : <Pricing signal={s} />)}
        {panel === "manage" && <div className={styles.stack}>
          <div className={styles.row}>
            <button type="button" disabled={busy} onClick={() => record("reviewed")}>Mark reviewed</button>
            {(s.draft || s.kind === "stock-stagnation") && <button type="button" disabled={busy} onClick={() => record("followed")}>{s.draft ? "Record follow-up" : "Record stock action"}</button>}
            <select aria-label="Snooze alert" disabled={busy} value="" onChange={e => record("snoozed", +e.target.value)}>
              <option disabled value="">Snooze…</option>
              {[1,3,7].map(d => <option key={d} value={d}>{d === 1 ? "1 day" : d + " days"}</option>)}
            </select>
            <select aria-label="Dismiss for 30 days" disabled={busy} value="" onChange={e => record("dismissed", undefined, e.target.value)}>
              <option disabled value="">Dismiss for 30 days…</option>
              {reasons.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <p>Reviewed items and recorded actions move to history for 7 days. You can restore them sooner.</p>
        </div>}
      </div>}
    </div>
  </article>;
}
