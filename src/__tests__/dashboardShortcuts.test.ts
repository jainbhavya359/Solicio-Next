import { describe, expect, it } from "vitest";
import {
  choices, chord, conflict, defaults, matchCommand, readBindings, shortcuts,
} from "@/src/features/dashboard/shortcuts";

function key(code: string, props: Partial<KeyboardEvent> = {}) {
  return { code, key: code, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...props } as KeyboardEvent;
}

describe("Dashboard keyboard shortcuts", () => {
  it("has distinct defaults that all pass the editor's validation", () => {
    expect(new Set(choices).size).toBe(choices.length);
    expect(new Set(shortcuts.map(s => s.id)).size).toBe(shortcuts.length);
    expect(new Set(Object.values(defaults)).size).toBe(shortcuts.length);
    for (const s of shortcuts) expect(conflict(defaults, s.id, s.key)).toBe("");
    expect(readBindings(JSON.stringify(defaults))).toEqual(defaults);
  });

  it("routes vouchers, reports, payments, receipts, help and workspace keys", () => {
    expect(matchCommand(key("F2"), defaults)).toBe("date");
    expect(matchCommand(key("F8"), defaults)).toBe("sale");
    expect(matchCommand(key("F9"), defaults)).toBe("purchase");
    expect(matchCommand(key("KeyP", { altKey: true }), defaults)).toBe("payment");
    expect(matchCommand(key("KeyR", { altKey: true }), defaults)).toBe("receipt");
    expect(matchCommand(key("KeyJ", { altKey: true }), defaults)).toBe("daybook");
    expect(matchCommand(key("Slash", { ctrlKey: true }), defaults)).toBe("help");
    expect(matchCommand(key("Digit8", { altKey: true }), defaults)).toBe("alerts");
  });

  it("uses physical codes and exact modifiers even with Caps Lock or Option", () => {
    expect(chord(key("KeyG", { key: "©", altKey: true }))).toBe("Alt+G");
    expect(chord(key("Digit5", { key: "%", ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+5");
    expect(chord(key("ShiftLeft", { key: "Shift", shiftKey: true }))).toBe("");
    expect(matchCommand(key("F8", { shiftKey: true }), defaults)).toBeUndefined();
  });

  it("blocks reserved and unsupported combinations and identifies the conflicting action", () => {
    for (const binding of ["F1", "F5", "F6", "F11", "F12", "Alt+F4", "Ctrl+R", "Ctrl+W", "Ctrl+S", "Meta+Q", "Tab", "A", "Ctrl+Alt+Q"]) {
      expect(conflict(defaults, "sale", binding)).toMatch(/Reserved/);
    }
    expect(conflict(defaults, "sale", "F9")).toContain("New purchase bill");
    expect(conflict(defaults, "sale", "F8")).toBe("");
    expect(conflict(defaults, "sale", "")).toBe("");
  });

  it("supports clearing, moving and exchanging bindings without restoring the old mapping", () => {
    const swapped = readBindings(JSON.stringify({ sale: "F9", purchase: "F8", help: "" }));
    expect(matchCommand(key("F8"), swapped)).toBe("purchase");
    expect(matchCommand(key("F9"), swapped)).toBe("sale");
    expect(matchCommand(key("Slash", { ctrlKey: true }), swapped)).toBeUndefined();
    expect(matchCommand(key("ShiftLeft", { key: "Shift" }), swapped)).toBeUndefined();
    const moved = readBindings('{"sale":"Alt+8"}');
    expect(moved.alerts).toBe("");
    expect(moved.sale).toBe("Alt+8");
  });

  it("recovers safely from corrupt storage, unsupported values and duplicate keys", () => {
    expect(readBindings("bad json")).toEqual(defaults);
    expect(readBindings("null")).toEqual(defaults);
    expect(readBindings('{"sale":"Ctrl+W","purchase":42}')).toEqual(defaults);
    const keys = Object.values(readBindings('{"sale":"F8","purchase":"F8","product":"F8"}')).filter(Boolean);
    expect(keys.length).toBe(new Set(keys).size);
  });

  it("ignores repeat, IME composition, AltGr and handled key events", () => {
    for (const event of [{ repeat: true }, { isComposing: true }, { keyCode: 229 }, { defaultPrevented: true }, { getModifierState: () => true }]) {
      expect(matchCommand(key("F8", event), defaults)).toBeUndefined();
    }
  });
});
