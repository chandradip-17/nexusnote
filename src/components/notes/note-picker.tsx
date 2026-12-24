"use client";
import { Command } from "cmdk";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Note } from "@/types";
import { Popover } from "../ui/menu";

/** Searchable single choice of a note. */
export function NotePicker({ label, value, onChange, notes, allowNone }: { label: string; value: string | null; onChange: (id: string | null) => void; notes: Note[]; allowNone?: string }) {
  const [open, setOpen] = useState(false);
  const chosen = notes.find((n) => n.id === value);
  const pick = (id: string | null) => {
    onChange(id);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen} className="w-72 p-1" trigger={
      <button type="button" aria-label={`${label}: ${chosen?.title ?? "none chosen"}`} className="field flex items-center gap-2 text-left"><span className={`min-w-0 flex-1 truncate ${chosen ? "" : "text-faint"}`}>{chosen ? chosen.title || "Untitled" : allowNone ?? "Choose a note"}</span><ChevronDown className="size-4 text-faint" aria-hidden /></button>
    }>
      <Command label={label}>
        <Command.Input autoFocus placeholder="Search notes" className="w-full border-b border-line bg-transparent px-2.5 py-2 outline-none" />
        <Command.List className="max-h-60 overflow-y-auto pt-1">
          <Command.Empty className="px-2.5 py-4 text-sm text-muted">No notes match.</Command.Empty>
          {allowNone && <Command.Item value={allowNone} onSelect={() => pick(null)} className="menu-item">{allowNone}</Command.Item>}
          {notes.map((n) => <Command.Item key={n.id} value={`${n.title} ${n.id}`} onSelect={() => pick(n.id)} className="menu-item"><span className="truncate">{n.title || "Untitled"}</span></Command.Item>)}
        </Command.List>
      </Command>
    </Popover>
  );
}
