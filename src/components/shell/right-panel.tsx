"use client";
import { Lightbulb, MessageSquareText, WandSparkles, X } from "lucide-react";
import { setUi, togglePanel, useUi, type PanelTab } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { AskPanel } from "../assistant/ask-panel";
import { WritePanel } from "../assistant/write-panel";
import { NoteInsights } from "../notes/note-insights";
import { ReviewPanel } from "../notes/review-panel";
import { IconButton } from "../ui/button";
import { TabPanel, Tabs } from "../ui/controls";

/** Context-aware: follows the open note, or the whole workspace elsewhere. */
export function RightPanel({ noteId, drawer }: { noteId: string | null; drawer?: boolean }) {
  const stored = useUi((s) => s.panelTab);
  const note = useWorkspace((s) => (noteId ? s.data.notes[noteId] : undefined));
  const tab: PanelTab = !note && stored === "write" ? "insights" : stored;
  return (
    <Tabs value={tab} onChange={(panelTab) => setUi({ panelTab })} label="Assistant panel" className="relative flex h-full min-h-0 flex-col" listClassName="h-13 shrink-0 items-center border-b border-line px-3 pr-12"
      items={[
        { value: "insights", label: note ? "Insights" : "Review", icon: <Lightbulb /> },
        { value: "ask", label: "Ask", icon: <MessageSquareText /> },
        ...(note ? [{ value: "write" as const, label: "Write", icon: <WandSparkles /> }] : []),
      ]}>
      <IconButton label="Close panel" className="absolute top-2.5 right-2.5" onClick={() => (drawer ? setUi({ panelDrawer: false }) : togglePanel())}><X /></IconButton>
      <TabPanel value="insights" className="min-h-0 flex-1 overflow-y-auto">{note ? <NoteInsights key={note.id} note={note} /> : <ReviewPanel />}</TabPanel>
      <TabPanel value="ask" className="flex min-h-0 flex-1 flex-col"><AskPanel key={note?.id ?? "workspace"} note={note ?? null} /></TabPanel>
      {note && <TabPanel value="write" className="min-h-0 flex-1 overflow-y-auto"><WritePanel key={note.id} note={note} /></TabPanel>}
    </Tabs>
  );
}
