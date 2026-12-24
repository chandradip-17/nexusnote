"use client";
import { ChevronRight, Menu, PanelRight, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { useKeys } from "@/hooks/use-shortcuts";
import { cn } from "@/lib/utils";
import { setUi, togglePanel, useUi } from "@/stores/ui";
import { IconButton } from "../ui/button";
import { hasOwnPanel } from "./routes";

export interface Crumb {
  label: string;
  href?: string;
}

/** Frame for every screen: a top bar with breadcrumbs, then a scrolling body. */
export function Page({ crumbs, actions, children, className, fill }: { crumbs: Crumb[]; actions?: ReactNode; children: ReactNode; className?: string; fill?: boolean }) {
  const pathname = usePathname();
  const panelOpen = useUi((s) => s.panelOpen);
  const paletteKeys = useKeys("palette");
  const panelKeys = useKeys("panel");
  return (
    <>
      <header className="no-print flex h-13 shrink-0 items-center gap-1 border-b border-line px-3 sm:px-4">
        <IconButton label="Open navigation" className="lg:hidden" onClick={() => setUi({ navDrawer: true })}><Menu /></IconButton>
        <nav aria-label="Breadcrumb" className="min-w-0 flex-1 px-1">
          <ol className="flex min-w-0 items-center gap-1 text-sm">
            {crumbs.map((c, i) => {
              const last = i === crumbs.length - 1;
              return (
                <li key={i} className={cn("flex min-w-0 items-center gap-1", !last && "max-sm:hidden")}>
                  {c.href && !last ? <Link href={c.href} className="truncate rounded text-muted hover:text-text">{c.label}</Link> : <span aria-current={last ? "page" : undefined} className="truncate font-medium">{c.label}</span>}
                  {!last && <ChevronRight className="size-3.5 shrink-0 text-faint" aria-hidden />}
                </li>
              );
            })}
          </ol>
        </nav>
        {actions}
        <IconButton label="Search" shortcut={paletteKeys} className="lg:hidden" onClick={() => setUi({ palette: true })}><Search /></IconButton>
        {!hasOwnPanel(pathname) && <IconButton label="Assistant panel" shortcut={panelKeys} pressed={panelOpen} className="max-[1179px]:bg-transparent max-[1179px]:text-muted" onClick={togglePanel}><PanelRight /></IconButton>}
      </header>
      {fill ? children : (
        <div className="print-flow min-h-0 flex-1 overflow-y-auto">
          <div className={cn("print-flow mx-auto w-full max-w-5xl px-4 py-6 sm:px-7", className)}>{children}</div>
        </div>
      )}
    </>
  );
}
