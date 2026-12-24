"use client";
import { Check } from "lucide-react";
import { Checkbox as C, Switch as W, Tabs as T } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({ checked, onChange, label, className }: { checked: boolean; onChange: (checked: boolean) => void; label: string; className?: string }) {
  return (
    <C.Root
      checked={checked}
      onCheckedChange={(v) => onChange(v === true)}
      aria-label={label}
      className={cn("relative grid size-[18px] shrink-0 place-items-center rounded-md border border-line-strong transition-colors after:absolute after:-inset-2.5 hover:border-violet data-[state=checked]:border-primary data-[state=checked]:bg-primary", className)}
    >
      <C.Indicator><Check className="size-3 text-white" strokeWidth={3} /></C.Indicator>
    </C.Root>
  );
}

export function Toggle({ checked, onChange, label, description, id }: { checked: boolean; onChange: (checked: boolean) => void; label: string; description?: ReactNode; id: string }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="font-medium">{label}</label>
        {description && <p id={`${id}-hint`} className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      <W.Root id={id} checked={checked} onCheckedChange={onChange} aria-describedby={description ? `${id}-hint` : undefined} className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full bg-line-strong transition-colors after:absolute after:-inset-2 data-[state=checked]:bg-primary">
        <W.Thumb className="block size-4 translate-x-0.5 rounded-full bg-white transition-transform data-[state=checked]:translate-x-[18px]" />
      </W.Root>
    </div>
  );
}

export interface TabItem<V extends string> {
  value: V;
  label: string;
  icon?: ReactNode;
  count?: number;
}

export function Tabs<V extends string>({ value, onChange, items, label, children, className, listClassName }: { value: V; onChange: (value: V) => void; items: TabItem<V>[]; label: string; children: ReactNode; className?: string; listClassName?: string }) {
  return (
    <T.Root value={value} onValueChange={(v) => onChange(v as V)} className={className}>
      <T.List aria-label={label} className={cn("flex gap-1 overflow-x-auto", listClassName)}>
        {items.map((item) => (
          <T.Trigger key={item.value} value={item.value} className="touch inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted transition-colors hover:text-text data-[state=active]:bg-hover data-[state=active]:text-text [&_svg]:size-4">
            {item.icon}
            {item.label}
            {item.count ? <span className="text-xs text-faint tabular-nums">{item.count}</span> : null}
          </T.Trigger>
        ))}
      </T.List>
      {children}
    </T.Root>
  );
}
export const TabPanel = ({ value, children, className }: { value: string; children: ReactNode; className?: string }) => (
  <T.Content value={value} className={cn("outline-none", className)}>{children}</T.Content>
);

/** A small set of mutually exclusive choices. */
export function Segmented<V extends string>({ value, onChange, items, label, className }: { value: V; onChange: (value: V) => void; items: TabItem<V>[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex rounded-lg border border-line bg-surface p-0.5", className)}>
      {items.map((item) => (
        <button key={item.value} type="button" aria-pressed={value === item.value} onClick={() => onChange(item.value)} className="inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted transition-colors hover:text-text aria-pressed:bg-hover aria-pressed:text-text pointer-coarse:h-9 [&_svg]:size-4">
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}
