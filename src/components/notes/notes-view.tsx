"use client";
import { ArchiveRestore, FileText, Folder, Plus, Search, Star, Trash2, Upload, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import type { Note } from "@/types";
import { semanticSearch } from "@/lib/ai/client";
import { searchNotes } from "@/lib/retrieval";
import { cn, plural, timeAgo } from "@/lib/utils";
import { createNote, deleteNoteForever, restoreNote, toggleFavorite } from "@/stores/actions";
import { allTags, getIndex, liveNotes, useNotes } from "@/stores/selectors";
import { setUi } from "@/stores/ui";
import { useWorkspace } from "@/stores/workspace";
import { Page } from "../shell/page";
import { Chip, Empty } from "../ui/bits";
import { Button, IconButton } from "../ui/button";
import { Segmented } from "../ui/controls";
import { Confirm } from "../ui/dialog";
import { Select } from "../ui/menu";

type View = "all" | "favorites" | "archived" | "trash";
const PAGE = 60;

export function NotesView() {
  const router = useRouter();
  const params = useSearchParams();
  const notes = useNotes();
  const collections = useWorkspace((s) => s.data.collections);
  const view = (params.get("view") ?? "all") as View;
  const collectionId = params.get("collection") ?? "";
  const tag = params.get("tag") ?? "";
  const sort = params.get("sort") ?? "edited";
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [semantic, setSemantic] = useState<{ query: string; ids: string[] }>({ query: "", ids: [] });
  const [confirm, setConfirm] = useState<"all" | string | null>(null);

  useEffect(() => {
    if (query.trim().length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void semanticSearch(query, controller.signal).then((ids) => setSemantic({ query, ids }), () => undefined), 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const setParam = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) if (v) next.set(k, v); else next.delete(k);
    router.replace(`/notes${next.size ? `?${next}` : ""}`, { scroll: false });
  };

  const { list, snippets } = useMemo(() => {
    const everything = Object.values(notes);
    const scope = (view === "trash" ? everything.filter((n) => n.deletedAt) : view === "archived" ? everything.filter((n) => n.archivedAt && !n.deletedAt) : liveNotes(notes).filter((n) => view !== "favorites" || n.favorite))
      .filter((n) => (!collectionId || n.collectionId === collectionId) && (!tag || n.tags.includes(tag)));
    const q = query.trim();
    const found = new Map<string, string>();
    if (!q) {
      const by: Record<string, (a: Note, b: Note) => number> = { edited: (a, b) => b.updatedAt.localeCompare(a.updatedAt), created: (a, b) => b.createdAt.localeCompare(a.createdAt), title: (a, b) => a.title.localeCompare(b.title) };
      return { list: [...scope].sort(by[sort] ?? by.edited), snippets: found };
    }
    if (view === "trash" || view === "archived") return { list: scope.filter((n) => `${n.title} ${n.text}`.toLowerCase().includes(q.toLowerCase())), snippets: found };
    const ids = new Set(scope.map((n) => n.id));
    const hits = searchNotes(liveNotes(notes), getIndex(notes), q, 100).filter((h) => ids.has(h.note.id));
    for (const h of hits) found.set(h.note.id, h.snippet);
    const extra = semantic.query === query ? semantic.ids.filter((id) => ids.has(id) && !found.has(id)).map((id) => notes[id]!) : [];
    return { list: [...hits.map((h) => h.note), ...extra], snippets: found };
  }, [notes, view, collectionId, tag, query, sort, semantic]);

  const collection = collections[collectionId];
  const trash = view === "trash";
  const filtered = Boolean(query || collectionId || tag);
  const title = collection?.name ?? { all: "All notes", favorites: "Favorites", archived: "Archive", trash: "Trash" }[view];
  const removeAll = () => list.forEach((n) => deleteNoteForever(n.id));

  return (
    <Page crumbs={[{ label: "All notes", href: "/notes" }, ...(title !== "All notes" ? [{ label: title }] : [])]}
      actions={<><IconButton label="Import or capture" onClick={() => setUi({ capture: "text" })}><Upload /></IconButton><Button size="sm" variant="primary" onClick={() => router.push(`/notes/${createNote({ collectionId: collectionId || null, tags: tag ? [tag] : [] }).id}`)}><Plus />New note</Button></>}>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {collection?.description && <p className="mt-0.5 text-muted">{collection.description}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div role="search" className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-faint" aria-hidden />
          <input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); }} aria-label="Search notes" placeholder="Search by words, meaning or tag:name" className="field h-9 pl-9" />
        </div>
        <Segmented label="Which notes" value={view} onChange={(v) => setParam({ view: v === "all" ? "" : v })} items={[{ value: "all", label: "Active" }, { value: "favorites", label: "Favorites" }, { value: "archived", label: "Archive" }, { value: "trash", label: "Trash" }]} className="max-w-full overflow-x-auto" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Select label="Collection" value={collectionId} onChange={(v) => setParam({ collection: v })} options={[{ value: "", label: "All collections" }, ...Object.values(collections).map((c) => ({ value: c.id, label: c.name }))]} icon={<Folder className="size-3.5 text-faint" />} />
        <Select label="Tag" value={tag} onChange={(v) => setParam({ tag: v })} options={[{ value: "", label: "All tags" }, ...allTags(notes).map(([t, n]) => ({ value: t, label: `${t} (${n})` }))]} />
        {!query && <Select label="Sort" value={sort} onChange={(v) => setParam({ sort: v === "edited" ? "" : v })} options={[{ value: "edited", label: "Last edited" }, { value: "created", label: "Newest" }, { value: "title", label: "Title" }]} />}
        {filtered && <Button size="sm" variant="ghost" onClick={() => { setQuery(""); setParam({ collection: "", tag: "" }); }}><X />Clear filters</Button>}
        <span role="status" className="ml-auto text-sm text-faint">{plural(list.length, "note")}</span>
        {trash && list.length > 0 && <Button size="sm" variant="danger" onClick={() => setConfirm("all")}>{filtered ? "Delete these forever" : "Empty trash"}</Button>}
      </div>

      {list.length ? (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {list.slice(0, shown).map((n) => (
            <li key={n.id} className="group relative flex items-start gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-hover">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-semibold"><Link href={`/notes/${n.id}`} className="after:absolute after:inset-0">{n.title || "Untitled"}</Link></h2>
                <p className="mt-0.5 line-clamp-1 text-sm text-muted">{snippets.get(n.id) ?? (n.text || "Empty note")}</p>
              </div>
              <div className="hidden max-w-60 flex-wrap justify-end gap-1.5 pt-0.5 sm:flex">
                {n.tags.slice(0, 3).map((t) => <button key={t} type="button" aria-label={`Filter by tag ${t}`} onClick={() => setParam({ tag: t })} className="relative z-10 rounded-md"><Chip className="hover:text-text">{t}</Chip></button>)}
              </div>
              <span className="w-16 shrink-0 pt-0.5 text-right text-xs text-faint">{timeAgo(n.updatedAt)}</span>
              <div className="relative z-10 -my-1 flex shrink-0">
                {trash || view === "archived" ? (
                  <><IconButton label={`Restore ${n.title}`} onClick={() => { restoreNote(n.id); toast("Note restored"); }}><ArchiveRestore /></IconButton>{trash && <IconButton label={`Delete ${n.title} forever`} onClick={() => setConfirm(n.id)}><Trash2 /></IconButton>}</>
                ) : <IconButton label={n.favorite ? `Remove ${n.title} from favorites` : `Add ${n.title} to favorites`} aria-pressed={n.favorite} className={cn(!n.favorite && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100")} onClick={() => toggleFavorite(n.id)}><Star className={cn(n.favorite && "fill-current text-warn")} /></IconButton>}
              </div>
            </li>
          ))}
        </ul>
      ) : filtered ? (
        <Empty icon={Search} title="No notes match" body={query ? "Try fewer words, or search by meaning, such as “why customers leave”." : "Nothing has this combination of filters."}><Button onClick={() => { setQuery(""); setParam({ collection: "", tag: "" }); }}>Clear filters</Button></Empty>
      ) : view === "all" ? (
        <Empty icon={FileText} title="No notes yet" body="Write one, record your voice, or bring in a PDF or Markdown file."><Button variant="primary" onClick={() => router.push(`/notes/${createNote().id}`)}><Plus />New note</Button><Button onClick={() => setUi({ capture: "text" })}><Upload />Import</Button></Empty>
      ) : (
        <Empty icon={view === "favorites" ? Star : trash ? Trash2 : ArchiveRestore} title={view === "favorites" ? "No favorites yet" : trash ? "The trash is empty" : "Nothing is archived"} body={view === "favorites" ? "Use the star on a note to keep it close." : trash ? "Notes you delete wait here until you remove them for good." : "Archive notes you're done with. They stay out of search and the graph."} />
      )}
      {list.length > shown && <div className="mt-4 text-center"><Button onClick={() => setShown(shown + PAGE)}>Show more</Button></div>}
      <Confirm open={confirm !== null} onOpenChange={(v) => !v && setConfirm(null)} title={confirm === "all" ? `Delete ${plural(list.length, "note")} forever?` : "Delete this note forever?"} body="Connections, analysis and suggested tasks go too. This can't be undone." action="Delete forever" onConfirm={() => { if (confirm === "all") removeAll(); else if (confirm) deleteNoteForever(confirm); }} />
    </Page>
  );
}
