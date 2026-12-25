export const shortcuts = [
  // Transactions (TallyPrime voucher & entry keys)
  { id: "date", group: "Transactions", label: "Change voucher date or overview period", key: "F2" },
  { id: "period", group: "Transactions", label: "Change accounting period (From / To)", key: "Alt+F2" },
  { id: "sale", group: "Transactions", label: "New sales invoice", key: "F8" },
  { id: "purchase", group: "Transactions", label: "New purchase bill", key: "F9" },
  { id: "payment", group: "Transactions", label: "Record payment to supplier", key: "Alt+P" },
  { id: "receipt", group: "Transactions", label: "Record receipt from customer", key: "Alt+R" },
  { id: "addItem", group: "Transactions", label: "Add line item in open voucher", key: "Alt+A" },
  { id: "saveVoucher", group: "Transactions", label: "Save open voucher (Accept)", key: "Ctrl+Enter" },
  { id: "closeVoucher", group: "Transactions", label: "Close open voucher", key: "Alt+X" },

  // Create & find
  { id: "contact", group: "Create & find", label: "New party or contact", key: "Alt+C" },
  { id: "product", group: "Create & find", label: "Add product", key: "Alt+N" },
  { id: "search", group: "Create & find", label: "Search ledger records", key: "Alt+G" },
  { id: "help", group: "Create & find", label: "Keyboard shortcuts", key: "Ctrl+/" },

  // Reports & registers (TallyPrime Gateway & Display keys)
  { id: "daybook", group: "Reports", label: "Day book", key: "Alt+J" },
  { id: "cash", group: "Reports", label: "Cash and bank book", key: "Alt+B" },
  { id: "sales", group: "Reports", label: "Sales register", key: "Alt+S" },
  { id: "purchases", group: "Reports", label: "Purchase register", key: "Alt+Q" },
  { id: "gst", group: "Reports", label: "GST summary", key: "Alt+T" },
  { id: "gstr2b", group: "Reports", label: "GSTR-2B reconciliation", key: "Alt+Z" },
  { id: "profitLoss", group: "Reports", label: "Profit & loss report", key: "Alt+L" },
  { id: "cashFlow", group: "Reports", label: "Cash flow statement", key: "Alt+W" },
  { id: "stockValuation", group: "Reports", label: "Stock summary & valuation", key: "Alt+K" },
  { id: "lowStock", group: "Reports", label: "Low-stock alerts", key: "Alt+O" },
  { id: "stockHistory", group: "Reports", label: "Stock movement history", key: "Alt+H" },
  { id: "activeLoans", group: "Reports", label: "Active loans", key: "Alt+U" },
  { id: "licensesReport", group: "Reports", label: "Business licenses", key: "Alt+Y" },

  // Period presets (Books of accounts)
  { id: "presetMonth", group: "Period presets", label: "Books: This month", key: "Ctrl+Shift+1" },
  { id: "presetLastMonth", group: "Period presets", label: "Books: Last month", key: "Ctrl+Shift+2" },
  { id: "presetQuarter", group: "Period presets", label: "Books: This quarter", key: "Ctrl+Shift+3" },
  { id: "presetFy", group: "Period presets", label: "Books: FY to date", key: "Ctrl+Shift+4" },

  // Workspace navigation
  { id: "overview", group: "Workspace", label: "Overview", key: "Alt+1" },
  { id: "inventory", group: "Workspace", label: "Inventory", key: "Alt+2" },
  { id: "finance", group: "Workspace", label: "Finance", key: "Alt+3" },
  { id: "books", group: "Workspace", label: "Books", key: "Alt+4" },
  { id: "ledger", group: "Workspace", label: "Ledger", key: "Alt+5" },
  { id: "loans", group: "Workspace", label: "Loans and licenses", key: "Alt+6" },
  { id: "parties", group: "Workspace", label: "Parties", key: "Alt+7" },
  { id: "alerts", group: "Workspace", label: "Alerts", key: "Alt+8" },
  { id: "settings", group: "Workspace", label: "Settings", key: "Alt+9" },

  // View, export & configuration (Tally Alt+F3 / Export / Print config)
  { id: "exportCsv", group: "View & config", label: "Export current book CSV", key: "Alt+Shift+E" },
  { id: "exportGstr1", group: "View & config", label: "Export GSTR-1 JSON", key: "Alt+Shift+G" },
  { id: "refresh", group: "View & config", label: "Refresh current view", key: "Alt+Shift+R" },
  { id: "companyProfile", group: "View & config", label: "Company profile", key: "Alt+F3" },
  { id: "printSettings", group: "View & config", label: "Print settings", key: "Alt+Shift+P" },
  { id: "toggleSidebar", group: "View & config", label: "Toggle sidebar", key: "Alt+M" },
  { id: "toggleTheme", group: "View & config", label: "Toggle light / dark theme", key: "Alt+Shift+T" },
] as const;

export const shortcutGroups = Array.from(new Set(shortcuts.map(s => s.group)));
export type Command = (typeof shortcuts)[number]["id"];
export type ShortcutGroup = (typeof shortcuts)[number]["group"];
export type Bindings = Record<Command, string>;
export const defaults = Object.fromEntries(shortcuts.map(s => [s.id, s.key])) as Bindings;

// Commands allowed while focused inside an open voucher form (e.g. Tally Accept/Add/Close).
export const voucherFormCommands = new Set<Command>(["addItem", "saveVoucher", "closeVoucher"]);

// Only offer known key families. Keep browser navigation, editing, system and AltGr chords free.
const keys = Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789");
export const choices = [
  "F2", "F3", "F7", "F8", "F9",
  "Shift+F2", "Shift+F3", "Shift+F7", "Shift+F8", "Shift+F9",
  "Alt+F2", "Alt+F3", "Alt+F7", "Alt+F8", "Alt+F9",
  "Ctrl+/", "Ctrl+Shift+/", "Meta+/", "Ctrl+Enter",
  ...keys.filter(k => !"DEF".includes(k)).map(k => "Alt+" + k),
  ...Array.from("0123456789").map(k => "Ctrl+Shift+" + k),
  ...keys.filter(k => !"DI".includes(k)).map(k => "Alt+Shift+" + k),
];

type KeyPress = Pick<KeyboardEvent, "key" | "code" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">;
export function chord(e: KeyPress) {
  if (["Alt", "AltGraph", "Control", "Shift", "Meta"].includes(e.key)) return "";
  // Use physical letter/digit codes so Shift punctuation, Option and Caps Lock don't change a binding.
  const key = /^Key[A-Z]$|^Digit[0-9]$/.test(e.code) ? e.code.slice(-1)
    : e.code === "Slash" ? "/"
    : e.code === "Enter" ? "Enter"
    : e.key.toUpperCase();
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
