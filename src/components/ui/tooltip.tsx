"use client";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";

export const TooltipProvider = Tooltip.Provider;

export function Tip({ label, shortcut, side = "bottom", children }: { label: string; shortcut?: string; side?: "top" | "bottom" | "left" | "right"; children: ReactNode }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={6} collisionPadding={8} className="z-[70] flex max-w-64 items-center gap-2 rounded-md border border-line-strong bg-raised px-2 py-1 text-xs text-text shadow-pop animate-fade">
          {label}
          {shortcut && <Kbd>{shortcut}</Kbd>}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export const Kbd = ({ children }: { children: ReactNode }) => (
  <kbd className="rounded border border-line-strong bg-hover px-1.5 font-sans text-xs text-muted">{children}</kbd>
);
