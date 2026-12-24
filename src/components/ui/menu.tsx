"use client";
import { Check, ChevronDown } from "lucide-react";
import { DropdownMenu as M, Popover as P, Select as S } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Menu({ trigger, children, align = "end" }: { trigger: ReactNode; children: ReactNode; align?: "start" | "end" | "center" }) {
  return (
    <M.Root modal={false}>
      <M.Trigger asChild>{trigger}</M.Trigger>
      <M.Portal>
        <M.Content align={align} sideOffset={6} collisionPadding={8} className="menu">{children}</M.Content>
      </M.Portal>
    </M.Root>
  );
}

export function MenuItem({ danger, hint, children, ...props }: ComponentProps<typeof M.Item> & { danger?: boolean; hint?: string }) {
  return (
    <M.Item className="menu-item" data-danger={danger || undefined} {...props}>
      {children}
      {hint && <span className="ml-auto pl-4 text-xs text-faint">{hint}</span>}
    </M.Item>
  );
}
export const MenuSeparator = () => <M.Separator className="my-1 h-px bg-line" />;
export const MenuLabel = ({ children }: { children: ReactNode }) => <M.Label className="px-2.5 pt-1.5 pb-1 text-xs text-faint">{children}</M.Label>;

export function Popover({ trigger, children, className, open, onOpenChange, align = "start" }: { trigger: ReactNode; children: ReactNode; className?: string; open?: boolean; onOpenChange?: (open: boolean) => void; align?: "start" | "end" | "center" }) {
  return (
    <P.Root open={open} onOpenChange={onOpenChange}>
      <P.Trigger asChild>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content align={align} sideOffset={6} collisionPadding={8} className={cn("menu p-3", className)}>{children}</P.Content>
      </P.Portal>
    </P.Root>
  );
}

export interface Option {
  value: string;
  label: string;
}

/** Radix reserves the empty string, so "" is mapped to a sentinel. */
const NONE = "__none";

export function Select({ value, onChange, options, label, className, id, icon }: { value: string; onChange: (value: string) => void; options: Option[]; label: string; className?: string; id?: string; icon?: ReactNode }) {
  return (
    <S.Root value={value || NONE} onValueChange={(v) => onChange(v === NONE ? "" : v)}>
      <S.Trigger id={id} aria-label={label} className={cn("touch inline-flex h-8 max-w-full min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-sm transition-colors hover:border-line-strong hover:bg-hover", className)}>
        {icon}
        <span className="min-w-0 flex-1 truncate text-left"><S.Value /></span>
        <S.Icon><ChevronDown className="size-3.5 text-faint" aria-hidden /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content position="popper" sideOffset={6} collisionPadding={8} className="menu">
          <S.Viewport>
            {options.map((o) => (
              <S.Item key={o.value} value={o.value || NONE} className="menu-item">
                <span className="grid size-4 place-items-center"><S.ItemIndicator><Check className="size-3.5" /></S.ItemIndicator></span>
                <S.ItemText>{o.label}</S.ItemText>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
