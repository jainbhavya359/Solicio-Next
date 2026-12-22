export const shortcuts = [
  { id: "date", group: "Transactions", label: "Change voucher date or overview period", key: "F2" },
  { id: "sale", group: "Transactions", label: "New sales invoice", key: "F8" },
  { id: "purchase", group: "Transactions", label: "New purchase bill", key: "F9" },
  { id: "payment", group: "Transactions", label: "Record payment to supplier", key: "Alt+P" },
  { id: "receipt", group: "Transactions", label: "Record receipt from customer", key: "Alt+R" },
  { id: "contact", group: "Create & find", label: "New party or contact", key: "Alt+C" },
  { id: "product", group: "Create & find", label: "Add product", key: "Alt+N" },
  { id: "search", group: "Create & find", label: "Search ledger records", key: "Alt+G" },
  { id: "help", group: "Create & find", label: "Keyboard shortcuts", key: "Ctrl+/" },
  { id: "daybook", group: "Reports", label: "Day book", key: "Alt+J" },
  { id: "cash", group: "Reports", label: "Cash and bank book", key: "Alt+B" },
  { id: "sales", group: "Reports", label: "Sales register", key: "Alt+S" },
  { id: "purchases", group: "Reports", label: "Purchase register", key: "Alt+Q" },
  { id: "gst", group: "Reports", label: "GST summary", key: "Alt+T" },
  { id: "gstr2b", group: "Reports", label: "GSTR-2B reconciliation", key: "Alt+Z" },
  { id: "overview", group: "Workspace", label: "Overview", key: "Alt+1" },
  { id: "inventory", group: "Workspace", label: "Inventory", key: "Alt+2" },
  { id: "finance", group: "Workspace", label: "Finance", key: "Alt+3" },
  { id: "books", group: "Workspace", label: "Books", key: "Alt+4" },
  { id: "ledger", group: "Workspace", label: "Ledger", key: "Alt+5" },
  { id: "loans", group: "Workspace", label: "Loans and licenses", key: "Alt+6" },
  { id: "parties", group: "Workspace", label: "Parties", key: "Alt+7" },
  { id: "alerts", group: "Workspace", label: "Alerts", key: "Alt+8" },
  { id: "settings", group: "Workspace", label: "Settings", key: "Alt+9" },
] as const;

export type Command = (typeof shortcuts)[number]["id"];
export type Bindings = Record<Command, string>;
export const defaults = Object.fromEntries(shortcuts.map(s => [s.id, s.key])) as Bindings;

// Only offer known key families. Keep browser navigation, editing, system and AltGr chords free.
const keys = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
export const choices = [
  "F2", "F8", "F9", "Shift+F2", "Shift+F8", "Shift+F9",
  "Ctrl+/", "Ctrl+Shift+/", "Meta+/",
  ...keys.filter(k => !"DEF".includes(k)).map(k => "Alt+" + k),
  ...Array.from("0123456789").map(k => "Ctrl+Shift+" + k),
  ...keys.filter(k => !"DI".includes(k)).map(k => "Alt+Shift+" + k),
];

type KeyPress = Pick<KeyboardEvent, "key" | "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;
export function chord(e: KeyPress) {
  if (["Alt", "AltGraph", "Control", "Shift", "Meta"].includes(e.key)) return "";
  // Use physical letter/digit codes so Shift punctuation, Option and Caps Lock don't change a binding.
  const key = /^Key[A-Z]$|^Digit[0-9]$/.test(e.code) ? e.code.slice(-1)
    : e.code === "Slash" ? "/" : e.key.toUpperCase();
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.metaKey && "Meta", e.shiftKey && "Shift", key].filter(Boolean).join("+");
}

export function conflict(bindings: Bindings, id: Command, key: string) {
  if (!key) return "";
  if (!choices.includes(key)) return "Reserved or unsupported combination. Choose an available key below.";
  const used = shortcuts.find(s => s.id !== id && bindings[s.id] === key);
  return used ? "Already assigned to “" + used.label + "”. Clear or change that shortcut first." : "";
}

export function readBindings(raw: string | null): Bindings {
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
    const next = {} as Bindings;
    const used = new Set<string>();
    // Explicit user choices take precedence over newly introduced defaults.
    for (const { id } of shortcuts) {
      const key = parsed[id];
      if (typeof key !== "string" || (key && !choices.includes(key))) continue;
      next[id] = used.has(key) ? "" : key;
      used.add(key);
    }
    for (const { id, key } of shortcuts) {
      if (next[id] === undefined) next[id] = used.has(key) ? "" : key;
    }
    return next;
  } catch {
    return defaults;
  }
}

export function matchCommand(event: KeyboardEvent, bindings: Bindings) {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229 ||
      event.getModifierState?.("AltGraph")) return;
  const key = chord(event);
  if (!key) return;
  return shortcuts.find(s => bindings[s.id] === key)?.id;
}

export function typing(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || !!target.closest(
    'input, textarea, select, [role="textbox"], [role="combobox"], [role="searchbox"], [contenteditable="true"]'
  ));
}
