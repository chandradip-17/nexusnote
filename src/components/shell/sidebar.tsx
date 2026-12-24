"use client";
import { Check, ChevronDown, Cloud, FileText, HardDrive, LogIn, Mic, Moon, Plus, RotateCcw, Search, Star, Sun, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useKeys } from "@/hooks/use-shortcuts";
import { cn, errorMessage } from "@/lib/utils";
import { blankNoteId } from "@/stores/actions";
import { useLiveNotes, useOpenTasks } from "@/stores/selectors";
import { setTheme, setUi, useLiveAI, useUi } from "@/stores/ui";
import { createWorkspace, deleteLocalWorkspace, resetDemo, switchWorkspace, useWorkspace } from "@/stores/workspace";
import { Button, IconButton } from "../ui/button";
import { Confirm, Dialog } from "../ui/dialog";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "../ui/menu";
import { Segmented } from "../ui/controls";
import { Logo } from "./logo";
import { NAV, SETTINGS } from "./routes";

const closeDrawer = () => setUi({ navDrawer: false });

function Row({ href, active, children, count }: { href: string; active: boolean; children: ReactNode; count?: number }) {
  return (
    <Link href={href} onClick={closeDrawer} aria-current={active ? "page" : undefined} className={cn("flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm text-muted transition-colors hover:bg-hover hover:text-text pointer-coarse:h-10 [&_svg]:size-4 [&_svg]:shrink-0", active && "bg-hover font-medium text-text [&_svg]:text-violet-text")}>
      {children}
      {count ? <span className="ml-auto text-xs font-normal text-faint tabular-nums">{count}</span> : null}
    </Link>
  );
}

function NewWorkspace({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const signedIn = useUi((s) => s.server.signedIn);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"local" | "cloud">("local");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await createWorkspace(name.trim().slice(0, 80), signedIn ? kind : "local");
      onOpenChange(false);
      closeDrawer();
      setName("");
    } catch (error) {
      toast.error("The workspace wasn't created", { description: errorMessage(error) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New workspace" description="Workspaces keep their notes, tasks and answers apart." className="max-w-md">
      <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label htmlFor="ws-name" className="text-sm font-medium">Name</label>
        <input id="ws-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Thesis research" className="field mt-1.5" />
        {signedIn && <Segmented className="mt-4" label="Where to store it" value={kind} onChange={setKind} items={[{ value: "local", label: "This browser", icon: <HardDrive /> }, { value: "cloud", label: "Cloud", icon: <Cloud /> }]} />}
        <p className="mt-3 text-sm text-muted">{signedIn && kind === "cloud" ? "Synced to your account, so you can open it on any device." : "Stored only in this browser. Clearing site data removes it, so export notes you want to keep."}</p>
        <div className="mt-5 flex justify-end"><Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>Create workspace</Button></div>
      </form>
    </Dialog>
  );
}

function WorkspaceMenu() {
  const { meta, workspaces } = useWorkspace();
  const { supabase, signedIn } = useUi((s) => s.server);
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const go = (id: string) => {
    closeDrawer();
    router.push("/dashboard");
    void switchWorkspace(id);
  };
  return (
    <>
      <Menu align="start" trigger={
        <button type="button" className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 text-left transition-colors hover:bg-hover">
          <Logo className="size-6 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">NexusNote</span>
            <span className="block truncate text-xs text-faint">{meta.name}</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-faint" aria-hidden />
          <span className="sr-only">Switch workspace</span>
        </button>
      }>
        <MenuLabel>Workspaces</MenuLabel>
        {workspaces.map((w) => (
          <MenuItem key={w.id} onSelect={() => go(w.id)} hint={{ demo: "Demo", local: "This browser", cloud: "Cloud" }[w.kind]}>
            {w.id === meta.id ? <Check /> : <span className="size-4" />}
            <span className="max-w-44 truncate">{w.name}</span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem onSelect={() => setCreating(true)}><Plus />New workspace</MenuItem>
        {supabase && !signedIn && <MenuItem onSelect={() => router.push("/login")}><LogIn />Sign in to sync</MenuItem>}
        {meta.kind === "demo" && <MenuItem onSelect={() => setResetting(true)}><RotateCcw />Reset demo data</MenuItem>}
        {meta.kind === "local" && <MenuItem danger onSelect={() => setRemoving(true)}><Trash2 />Delete this workspace</MenuItem>}
      </Menu>
      <NewWorkspace open={creating} onOpenChange={setCreating} />
      <Confirm open={resetting} onOpenChange={setResetting} title="Reset the demo?" body="This restores the original sample notes and removes everything you added to the demo workspace." action="Reset demo"
        onConfirm={() => void resetDemo().then(() => { router.push("/dashboard"); toast("Demo data restored"); })} />
      <Confirm open={removing} onOpenChange={setRemoving} title={`Delete “${meta.name}”?`} body="Its notes exist only in this browser, so this can't be undone." action="Delete workspace"
        onConfirm={() => void deleteLocalWorkspace(meta.id).then(() => router.push("/dashboard"))} />
    </>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="mt-5">
    <h2 className="px-2 pb-1 text-xs text-faint">{title}</h2>
    {children}
  </section>
);

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const notes = useLiveNotes();
  const collections = useWorkspace((s) => s.data.collections);
  const openTasks = useOpenTasks().length;
  const theme = useUi((s) => s.theme);
  const live = useLiveAI();
  const keys = { palette: useKeys("palette"), newNote: useKeys("newNote"), record: useKeys("record") };
  const { favorites, recent, counts } = useMemo(() => {
    const byCollection = new Map<string, number>();
    for (const n of notes) if (n.collectionId) byCollection.set(n.collectionId, (byCollection.get(n.collectionId) ?? 0) + 1);
    return {
      favorites: notes.filter((n) => n.favorite).slice(0, 6),
      recent: notes.filter((n) => n.lastOpenedAt).sort((a, b) => b.lastOpenedAt!.localeCompare(a.lastOpenedAt!)).slice(0, 5),
      counts: byCollection,
    };
  }, [notes]);
  const noteRow = (n: (typeof notes)[number], icon: ReactNode) => (
    <Row key={n.id} href={`/notes/${n.id}`} active={false}>{icon}<span className="truncate">{n.title || "Untitled"}</span></Row>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center p-2"><WorkspaceMenu /></div>
      <div className="px-2 pb-2">
        <button type="button" onClick={() => setUi({ palette: true, navDrawer: false })} aria-label="Search or run a command" className="flex h-9 w-full items-center gap-2 rounded-lg border border-line bg-bg px-2.5 text-sm text-faint transition-colors hover:border-line-strong hover:text-muted">
          <Search className="size-4" aria-hidden />Search<span className="ml-auto text-xs whitespace-nowrap">{keys.palette}</span>
        </button>
        <div className="mt-2 flex gap-2">
          <Button variant="primary" className="flex-1" title={keys.newNote} onClick={() => { closeDrawer(); router.push(`/notes/${blankNoteId()}`); }}><Plus />New note</Button>
          <IconButton label="Record, import or paste" shortcut={keys.record} variant="secondary" className="size-9" onClick={() => setUi({ capture: "voice", navDrawer: false })}><Mic /></IconButton>
        </div>
      </div>
      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {NAV.map(({ href, label, icon: Icon }) => (
          <Row key={href} href={href} active={pathname === href || (href !== "/notes" && pathname.startsWith(`${href}/`))} count={href === "/tasks" ? openTasks : href === "/notes" ? notes.length : 0}><Icon aria-hidden />{label}</Row>
        ))}
        {favorites.length > 0 && <Group title="Favorites">{favorites.map((n) => noteRow(n, <Star aria-hidden />))}</Group>}
        {Object.keys(collections).length > 0 && (
          <Group title="Collections">
            {Object.values(collections).sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
              <Row key={c.id} href={`/notes?collection=${c.id}`} active={false} count={counts.get(c.id)}><span className="truncate pl-0.5">{c.name}</span></Row>
            ))}
          </Group>
        )}
        {recent.length > 0 && <Group title="Recently opened">{recent.map((n) => noteRow(n, <FileText aria-hidden />))}</Group>}
      </nav>
      <div className="border-t border-line p-2">
        <Link href="/settings" onClick={closeDrawer} className="block rounded-lg px-2 py-1.5 text-xs text-faint transition-colors hover:bg-hover hover:text-muted">
          {live ? "Answers come from Claude" : "Demo AI: answers are simulated on this device"}
        </Link>
        <div className="mt-1 flex items-center gap-1">
          <div className="flex-1"><Row href={SETTINGS.href} active={pathname === SETTINGS.href}><SETTINGS.icon aria-hidden />{SETTINGS.label}</Row></div>
          <IconButton label={theme === "dark" ? "Use light theme" : "Use dark theme"} side="top" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>{theme === "dark" ? <Sun /> : <Moon />}</IconButton>
        </div>
      </div>
    </div>
  );
}
