"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpRight, Keyboard, Pencil, RotateCcw, Search, X } from "lucide-react";
import {
  choices,
  chord,
  conflict,
  defaults,
  matchCommand,
  readBindings,
  shortcutGroups,
  shortcuts,
  typing,
  voucherFormCommands,
  type Bindings,
  type Command,
  type ShortcutGroup,
} from "./shortcuts";
import styles from "./KeyboardShortcuts.module.css";

const changed = "solicio:shortcuts";
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(changed, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(changed, onChange);
  };
}
const serverSnapshot = () => null;

export function useDashboardShortcuts(userId: string | undefined, run: (id: Command) => void) {
  const [open, setOpen] = useState(false);
  const storageKey = "solicio:dashboard:shortcuts:v1:" + userId;
  const read = useCallback(() => {
    try { return userId ? localStorage.getItem(storageKey) : null; }
    catch { return null; }
  }, [storageKey, userId]);
  const raw = useSyncExternalStore(subscribe, read, serverSnapshot);
  const bindings = useMemo(() => readBindings(raw), [raw]);

  useEffect(() => {
    if (!userId || open) return;
    function listener(e: KeyboardEvent) {
      const command = matchCommand(e, bindings);
      if (!command || document.querySelector('dialog[open], [aria-modal="true"], [role="alertdialog"], [role="dialog"]')) return;
      const inVoucherForm = e.target instanceof Element && !!e.target.closest('#dashboard-main form[data-voucher-form="true"]');
      if (typing(e.target) && !(voucherFormCommands.has(command) && inVoucherForm)) return;
      e.preventDefault();
      if (command === "help") setOpen(true);
      else run(command);
    }
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [bindings, open, run, userId]);

  function save(next: Bindings) {
    if (!userId) return false;
    try {
      if (read() !== raw) return false;
      localStorage.setItem(storageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(changed));
      setOpen(false);
      return true;
    } catch { return false; }
  }
  const show = () => setOpen(true);
  const trigger = <button type="button" className={styles.trigger} onClick={show} aria-label="Keyboard shortcuts"
    aria-haspopup="dialog" aria-keyshortcuts={bindings.help.replace("Ctrl", "Control") || undefined}
    title={"Keyboard shortcuts" + (bindings.help ? " (" + bindings.help + ")" : "")}>
    <Keyboard size={19} aria-hidden /><span>Shortcuts</span>
    {bindings.help && <kbd>{bindings.help}</kbd>}
  </button>;
  const dialog = open && userId && <ShortcutDialog key={userId} bindings={bindings} save={save} close={() => setOpen(false)}
    launch={id => { setOpen(false); run(id); }} />;
  return { bindings, trigger, dialog, show };
}

function ShortcutDialog({ bindings, save, close, launch }: {
  bindings: Bindings; save: (next: Bindings) => boolean; close: () => void; launch: (id: Command) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [original] = useState(bindings);
  const [draft, setDraft] = useState(bindings);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<"All" | ShortcutGroup>("All");
  const [editing, setEditing] = useState<Command>();
  const [warning, setWarning] = useState("");
  const [failed, setFailed] = useState(false);
  const stale = original !== bindings;
  const dirty = shortcuts.some(s => original[s.id] !== draft[s.id]);
  const query = search.toLowerCase().replace(/\s/g, "");
  const results = shortcuts.filter(s => {
    if (s.id === editing) return true;
    if (group !== "All" && s.group !== group) return false;
    return [s.label, s.group, draft[s.id], s.id].some(v =>
      v.toLowerCase().replace(/\s/g, "").includes(query));
  });
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    el.querySelector("input")?.focus();
    return () => el.close();
  }, []);

  function edit(id?: Command) {
    setEditing(id);
    setWarning("");
  }
  function assign(id: Command, key: string) {
    const reason = conflict(draft, id, key);
    if (reason) { setWarning(key + " · " + reason); return; }
    setDraft({ ...draft, [id]: key });
    edit();
    dialog.current?.querySelector<HTMLButtonElement>('[data-edit="' + id + '"]')?.focus();
  }
  function cancel() {
    if (!dirty || window.confirm("Discard your unsaved shortcut changes?")) close();
  }

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="shortcuts-heading"
    onCancel={e => { e.preventDefault(); if (editing) edit(); else cancel(); }}
    onKeyDown={e => {
      if (!editing || e.key === "Tab" || e.key === "Escape" || e.nativeEvent.isComposing ||
        e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (e.key === "Enter" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) return;
      if (e.key === " ") return;
      e.preventDefault();
      if (e.repeat || e.getModifierState("AltGraph")) return;
      const key = chord(e.nativeEvent);
      if (key) assign(editing, key);
    }}>
    <div className={styles.wrap}>
      <header>
        <div className={styles.line}>
          <h2 id="shortcuts-heading">Keyboard shortcuts</h2>
          <button aria-label="Close shortcuts" type="button" onClick={cancel}><X size={18} /></button>
        </div>
        <p>Tally-inspired workflow keys ({shortcuts.length} total). Click any action to run it or press the pencil to rebind.</p>
        <label className={styles.search}><Search size={17} aria-hidden />
          <input value={search} onChange={e => { setSearch(e.target.value); edit(); }}
            aria-label="Search shortcuts" placeholder="Find an action or key (e.g. F8, GSTR-2B, export)…" />
        </label>
        <div className={styles.groups} role="group" aria-label="Filter shortcut group">
          {(["All", ...shortcutGroups] as const).map(item => (
            <button
              key={item}
              type="button"
              aria-pressed={group === item}
              className={group === item ? styles.groupActive : undefined}
              onClick={() => { setGroup(item); edit(); }}
            >
              {item}
            </button>
          ))}
        </div>
      </header>
      <div className={styles.list}>
        {!results.length && <p role="status">No matching shortcuts.</p>}
        {results.map((s,i) => <div key={s.id}>
          {s.group !== results[i-1]?.group && <h3>{s.group}</h3>}
          <div className={styles.item}>
            {s.id === "help" || dirty || editing ? <span>{s.label}</span> :
              <button className={styles.launch} type="button" onClick={() => launch(s.id)}>{s.label}<ArrowUpRight size={14} /></button>}
            <span className={styles.keys}>
              {draft[s.id] ? draft[s.id].split("+").map(k => <kbd key={k}>{k}</kbd>) : "Off"}
            </span>
            <button type="button" aria-label={"Edit " + s.label} data-edit={s.id}
              aria-expanded={editing === s.id} onClick={() => edit(editing === s.id ? undefined : s.id)}>
              <Pencil size={15} aria-hidden />
            </button>
          </div>
          {editing === s.id && <div className={styles.editor}>
            <p>Press a new combination or choose one below. Esc cancels.</p>
            {warning && <p className={styles.error} role="alert">{warning}</p>}
            <div className={styles.actions}>
              <select value="" aria-label={"Choose keys for " + s.label} onChange={e => assign(s.id, e.target.value)}>
                <option value="" disabled>Available keys…</option>
                {choices.filter(k => !conflict(draft, s.id, k)).map(k => <option key={k}>{k}</option>)}
              </select>
              <button type="button" onClick={() => assign(s.id, "")}>Clear</button>
              <button type="button" onClick={() => assign(s.id, s.key)}>Default · {s.key}</button>
              <button type="button" onClick={() => edit()}>Cancel</button>
            </div>
          </div>}
        </div>)}
      </div>
      <footer>
        <p role="status" className={failed || stale ? styles.error : undefined}>
          {stale ? "Shortcuts changed in another tab. Close and reopen to load them." :
           failed ? "Unable to save. Check your browser’s storage settings." :
           dirty ? "Unsaved changes · Save to activate your new keys." : "Saved for this account in this browser. Voucher form keys (Ctrl+Enter, Alt+A, Alt+X) work while editing."}
        </p>
        <div className={styles.line}>
          <button type="button" onClick={() => { setDraft(defaults); edit(); setSearch(""); setGroup("All"); }}><RotateCcw size={15} /> Reset all</button>
          <button type="button" className={styles.save} disabled={!dirty || stale || !!editing}
            onClick={() => setFailed(!save(draft))}>Save changes</button>
        </div>
      </footer>
    </div>
  </dialog>;
}
