"use client";
import { useEffect, useSyncExternalStore } from "react";

const noop = () => () => undefined;
export const useIsMac = () => useSyncExternalStore(noop, () => /mac|iphone|ipad/i.test(navigator.platform), () => false);

export const SHORTCUTS = {
  palette: { keys: "mod+k", label: "Open the command palette" },
  newNote: { keys: "alt+n", label: "New note" },
  record: { keys: "alt+r", label: "Start a recording" },
  fusion: { keys: "alt+f", label: "Run Knowledge Fusion" },
  graph: { keys: "alt+g", label: "Open the graph" },
  ask: { keys: "alt+a", label: "Ask the assistant" },
  tasks: { keys: "alt+t", label: "Open tasks" },
  panel: { keys: "mod+\\", label: "Show or hide the right panel" },
  focus: { keys: "mod+.", label: "Focus mode" },
} as const;
export type ShortcutId = keyof typeof SHORTCUTS;

const NAMES: Record<string, [mac: string, other: string]> = { mod: ["⌘", "Ctrl"], alt: ["⌥", "Alt"], shift: ["⇧", "Shift"], enter: ["↵", "Enter"] };

export function formatKeys(keys: string, mac: boolean) {
  const parts = keys.split("+").map((k) => NAMES[k]?.[mac ? 0 : 1] ?? k.toUpperCase());
  return parts.join(mac ? "" : " ");
}
export function useKeys(id: ShortcutId) {
  return formatKeys(SHORTCUTS[id].keys, useIsMac());
}

function matches(event: KeyboardEvent, keys: string) {
  const parts = keys.split("+");
  const key = parts.at(-1)!;
  const mod = event.metaKey || event.ctrlKey;
  if (parts.includes("mod") !== mod || parts.includes("alt") !== event.altKey || parts.includes("shift") !== event.shiftKey) return false;
  // Option changes the typed character on a Mac, so letters are matched by physical key.
  return parts.includes("alt") ? event.code === `Key${key.toUpperCase()}` : event.key.toLowerCase() === key;
}

export function useShortcuts(handlers: Record<ShortcutId, () => void>) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      for (const id of Object.keys(handlers) as ShortcutId[]) {
        if (!matches(event, SHORTCUTS[id].keys)) continue;
        // Inside a dialog only the palette toggle stays global.
        if (id !== "palette" && document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
        event.preventDefault();
        handlers[id]();
        return;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handlers]);
}
