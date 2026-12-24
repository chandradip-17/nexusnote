"use client";
import { Command } from "cmdk";
import { CalendarCheck, FileText, FileUp, GraduationCap, LayoutDashboard, ListChecks, MessageSquareText, Mic, Moon, Plus, Search, Settings, Sun, Users, Waypoints, Workflow, type LucideIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { formatKeys, SHORTCUTS, useIsMac, type ShortcutId } from "@/hooks/use-shortcuts";
import { semanticSearch } from "@/lib/ai/client";
import { searchNotes } from "@/lib/retrieval";
import { timeAgo, truncate } from "@/lib/utils";
import { blankNoteId } from "@/stores/actions";
import { sendMessage } from "@/stores/chat";
import { getIndex, useLiveNotes, useNotes } from "@/stores/selectors";
import { setTheme, setUi, useUi } from "@/stores/ui";
import { Kbd } from "../ui/tooltip";

interface Action {
  label: string;
  words: string;
  icon: LucideIcon;
  shortcut?: ShortcutId;
  run: () => void;
}
const close = () => setUi({ palette: false });
const heading = "[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:pt-2.5 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-faint";

export function Palette() {
  const router = useRouter();
  const pathname = usePathname();
  const mac = useIsMac();
  const theme = useUi((s) => s.theme);
  const notes = useNotes();
  const live = useLiveNotes();
  const [query, setQuery] = useState("");
  const [semantic, setSemantic] = useState<{ query: string; ids: string[] }>({ query: "", ids: [] });
  const q = query.trim();

  useEffect(() => {
    if (q.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void semanticSearch(q, controller.signal).then((ids) => setSemantic({ query: q, ids }), () => undefined), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const hits = useMemo(() => {
    if (!q) return live.slice(0, 5).map((note) => ({ note, snippet: `Edited ${timeAgo(note.updatedAt)}` }));
    const found = searchNotes(live, getIndex(notes), q, 7);
    const extra = semantic.query === q ? semantic.ids.filter((id) => !found.some((h) => h.note.id === id)).flatMap((id) => live.find((n) => n.id === id) ?? []).slice(0, 3) : [];
    return [...found.map(({ note, snippet }) => ({ note, snippet })), ...extra.map((note) => ({ note, snippet: "Similar in meaning" }))];
  }, [q, live, notes, semantic]);

  const go = (path: string) => () => router.push(path);
  const noteId = /^\/notes\/([^/]+)/.exec(pathname)?.[1];
  const actions: Action[] = [
    { label: "New note", words: "create write add", icon: Plus, shortcut: "newNote", run: () => router.push(`/notes/${blankNoteId()}`) },
    { label: noteId ? "Run Knowledge Fusion on this note" : "Run Knowledge Fusion", words: "analyze ai connect summary concepts", icon: Waypoints, shortcut: "fusion", run: () => setUi({ fusion: noteId ?? "workspace" }) },
    { label: "Open the knowledge graph", words: "map network connections", icon: Workflow, shortcut: "graph", run: go("/graph") },
    { label: "Ask the assistant", words: "ai chat question", icon: MessageSquareText, shortcut: "ask", run: go("/assistant") },
    { label: "Open tasks", words: "todo board kanban", icon: ListChecks, shortcut: "tasks", run: go("/tasks") },
    { label: "Upcoming tasks", words: "due deadlines calendar", icon: CalendarCheck, run: go("/tasks?view=upcoming") },
    { label: "Start a recording", words: "voice audio microphone transcribe", icon: Mic, shortcut: "record", run: () => setUi({ capture: "voice" }) },
    { label: "Import a PDF", words: "upload document file", icon: FileUp, run: () => setUi({ capture: "pdf" }) },
    { label: "Paste or import text", words: "markdown file capture", icon: FileText, run: () => setUi({ capture: "text" }) },
    { label: "Turn a transcript into meeting notes", words: "minutes decisions", icon: Users, run: () => setUi({ capture: "meeting" }) },
    { label: "Study", words: "flashcards quiz learn", icon: GraduationCap, run: go("/study") },
    { label: "Open the dashboard", words: "home", icon: LayoutDashboard, run: go("/dashboard") },
    { label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", words: "toggle mode color appearance", icon: theme === "dark" ? Sun : Moon, run: () => setTheme(theme === "dark" ? "light" : "dark") },
    { label: "Settings", words: "preferences shortcuts account", icon: Settings, run: go("/settings") },
  ];
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = actions.filter((a) => words.every((w) => `${a.label} ${a.words}`.toLowerCase().includes(w)));
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const askAI = () => router.push(`/assistant?chat=${sendMessage(q, { sessionId: null, noteId: null })}`);

  const noteGroup = hits.length > 0 && (
    <Command.Group key="notes" heading={q ? "Notes" : "Recent notes"} className={heading}>
      {hits.map(({ note, snippet }) => (
        <Command.Item key={note.id} value={`note ${note.id}`} onSelect={run(go(`/notes/${note.id}`))} className="menu-item h-auto py-1.5"><FileText /><span className="min-w-0 flex-1"><span className="block truncate text-text">{note.title || "Untitled"}</span><span className="block truncate text-xs text-faint">{snippet}</span></span></Command.Item>
      ))}
    </Command.Group>
  );
  const actionGroup = matching.length > 0 && (
    <Command.Group key="actions" heading="Actions" className={heading}>
      {matching.map((a) => <Command.Item key={a.label} value={`action ${a.words}`} onSelect={run(a.run)} className="menu-item"><a.icon /><span className="flex-1">{a.label}</span>{a.shortcut && <Kbd>{formatKeys(SHORTCUTS[a.shortcut].keys, mac)}</Kbd>}</Command.Item>)}
    </Command.Group>
  );
  return (
    <D.Root open onOpenChange={(v) => !v && close()}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay animate-fade" />
        <D.Content aria-describedby={undefined} className="fixed top-[min(14vh,8rem)] left-1/2 z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-pop animate-fade">
          <D.Title className="sr-only">Search and commands</D.Title>
          <Command label="Search and commands" shouldFilter={false} loop>
            <div className="flex items-center gap-2.5 border-b border-line px-4"><Search className="size-4 shrink-0 text-faint" aria-hidden /><Command.Input autoFocus value={query} onValueChange={setQuery} placeholder="Search notes, or type a command" className="h-12 w-full bg-transparent text-lg outline-none" /></div>
            <Command.List className="max-h-[min(60vh,26rem)] overflow-y-auto p-1.5">
              {q ? <>{noteGroup}{actionGroup}</> : <>{actionGroup}{noteGroup}</>}
              {q && <Command.Group heading="Assistant" className={heading}><Command.Item value="ask" onSelect={run(askAI)} className="menu-item"><MessageSquareText className="text-cyan-text" /><span className="truncate">Ask your workspace: “{truncate(q, 60)}”</span></Command.Item></Command.Group>}
            </Command.List>
            <p className="border-t border-line px-4 py-2 text-xs text-faint">Type tag:name to filter by tag</p>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
