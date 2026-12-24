"use client";
import { MotionConfig } from "framer-motion";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import type { ServerStatus } from "@/types";
import { setTheme, setUi, useUi } from "@/stores/ui";
import { bootWorkspace } from "@/stores/workspace";
import { TooltipProvider } from "./ui/tooltip";

async function boot() {
  await useUi.persist.rehydrate();
  setTheme(useUi.getState().theme);
  const status = fetch("/api/status").then((r) => (r.ok ? (r.json() as Promise<ServerStatus>) : null)).catch(() => null);
  void status.then((server) => server && setUi({ server }));
  await bootWorkspace();
}

export function Providers({ children }: { children: ReactNode }) {
  const theme = useUi((s) => s.theme);
  useEffect(() => void boot(), []);
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={350} skipDelayDuration={150}>
        {children}
        <Toaster theme={theme} position="bottom-center" toastOptions={{ style: { background: "var(--raised)", border: "1px solid var(--line-strong)", color: "var(--text)", fontFamily: "var(--font-body)" } }} />
      </TooltipProvider>
    </MotionConfig>
  );
}
