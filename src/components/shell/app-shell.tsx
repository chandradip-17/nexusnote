"use client";
import { Minimize2, TriangleAlert } from "lucide-react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, type ReactNode } from "react";
import { useShortcuts, type ShortcutId } from "@/hooks/use-shortcuts";
import { useAutoAnalysis } from "@/hooks/use-auto-analysis";
import { blankNoteId } from "@/stores/actions";
import { openPanel, setUi, togglePanel, useUi } from "@/stores/ui";
import { retryBoot, useWorkspace } from "@/stores/workspace";
import { Empty, Skeleton } from "../ui/bits";
import { Button } from "../ui/button";
import { Sheet } from "../ui/dialog";
import { RightPanel } from "./right-panel";
import { hasOwnPanel } from "./routes";
import { Sidebar } from "./sidebar";

const Palette = dynamic(() => import("./palette").then((m) => m.Palette), { ssr: false });
const CaptureDialog = dynamic(() => import("../capture/capture-dialog").then((m) => m.CaptureDialog), { ssr: false });
const FusionDialog = dynamic(() => import("../fusion/fusion-dialog").then((m) => m.FusionDialog), { ssr: false });
const Guide = dynamic(() => import("./guide").then((m) => m.Guide), { ssr: false });

const Loading = () => (
  <div role="status" aria-label="Loading your workspace" className="mx-auto w-full max-w-5xl space-y-5 px-7 py-8">
    <Skeleton className="h-8 w-64" />
    <Skeleton className="h-24" />
    <div className="grid gap-4 sm:grid-cols-2"><Skeleton className="h-40" /><Skeleton className="h-40" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
  </div>
);

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const status = useWorkspace((s) => s.status);
  const error = useWorkspace((s) => s.error);
  const workspaceId = useWorkspace((s) => s.meta.id);
  const { navDrawer, panelDrawer, panelOpen, focusMode, palette, capture, fusion, guideStep } = useUi();
  const noteId = /^\/notes\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const focused = focusMode && noteId !== null;
  const ownPanel = hasOwnPanel(pathname);
  useAutoAnalysis();

  const handlers = useMemo((): Record<ShortcutId, () => void> => ({
    palette: () => setUi({ palette: !useUi.getState().palette }),
    newNote: () => router.push(`/notes/${blankNoteId()}`),
    record: () => setUi({ capture: "voice" }),
    fusion: () => setUi({ fusion: noteId ?? "workspace" }),
    graph: () => router.push("/graph"),
    ask: () => (ownPanel ? router.push("/assistant") : openPanel("ask")),
    tasks: () => router.push("/tasks"),
    panel: () => !ownPanel && togglePanel(),
    focus: () => noteId && setUi({ focusMode: !useUi.getState().focusMode }),
  }), [router, noteId, ownPanel]);
  useShortcuts(handlers);

  return (
    <div className="print-flow flex h-dvh">
      <a href="#main" className="sr-only z-[80] rounded-lg bg-primary px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3">Skip to content</a>
      {!focused && <aside aria-label="Sidebar" className="no-print hidden w-60 shrink-0 border-r border-line bg-surface lg:block"><Sidebar /></aside>}
      <main id="main" tabIndex={-1} className="print-flow relative flex min-w-0 flex-1 flex-col outline-none">
        {status === "loading" ? <Loading /> : status === "error" ? (
          <div className="grid flex-1 place-items-center">
            <Empty icon={TriangleAlert} title="Your workspace didn't open" body={error ?? "Something went wrong while loading."}>
              <Button variant="primary" onClick={() => void retryBoot()}>Try again</Button>
            </Empty>
          </div>
        ) : <div key={workspaceId} className="print-flow flex min-h-0 flex-1 flex-col">{children}</div>}
        {guideStep !== null && status === "ready" && <Guide step={guideStep} />}
        {focused && <Button size="sm" className="no-print absolute top-3 right-4 z-30" onClick={() => setUi({ focusMode: false })}><Minimize2 />Leave focus mode</Button>}
      </main>
      {!ownPanel && !focused && panelOpen && status === "ready" && (
        <aside aria-label="Assistant panel" className="no-print hidden w-[21.5rem] shrink-0 border-l border-line bg-surface min-[1180px]:block"><RightPanel noteId={noteId} /></aside>
      )}
      <Sheet open={navDrawer} onOpenChange={(v) => setUi({ navDrawer: v })} title="Navigation" side="left"><Sidebar /></Sheet>
      <Sheet open={panelDrawer && !ownPanel} onOpenChange={(v) => setUi({ panelDrawer: v })} title="Assistant panel" side="right"><RightPanel noteId={noteId} drawer /></Sheet>
      {status === "ready" && (
        <>
          {palette && <Palette />}
          {capture && <CaptureDialog />}
          {fusion && <FusionDialog target={fusion} />}
        </>
      )}
    </div>
  );
}
