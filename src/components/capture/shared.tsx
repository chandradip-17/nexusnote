"use client";
import { FileUp, Plus, Waypoints } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { suggestTags } from "@/lib/ai/local/analyze";
import { extractConcepts } from "@/lib/ai/local/concepts";
import { allTags } from "@/stores/selectors";
import { useWorkspace } from "@/stores/workspace";
import { Button } from "../ui/button";

export const tagsFor = (title: string, text: string) =>
  suggestTags(extractConcepts({ title, text }), allTags(useWorkspace.getState().data.notes).map(([t]) => t)).slice(0, 4);

export function CreateButtons({ disabled, onCreate, children }: { disabled?: boolean; onCreate: (fuse: boolean) => void; children?: ReactNode }) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
      {children && <div className="mr-auto">{children}</div>}
      <Button disabled={disabled} onClick={() => onCreate(false)}><Plus />Create note</Button>
      <Button variant="primary" disabled={disabled} onClick={() => onCreate(true)}><Waypoints />Create and run Fusion</Button>
    </div>
  );
}

export function TitleField({ id, value, onChange, tags, onTags }: { id: string; value: string; onChange: (v: string) => void; tags: string[]; onTags: (tags: string[]) => void }) {
  return (
    <div className="space-y-2">
      <div><label htmlFor={id} className="text-sm font-medium">Title</label><input id={id} value={value} maxLength={200} onChange={(e) => onChange(e.target.value)} className="field mt-1.5" /></div>
      {tags.length > 0 && <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted">Suggested tags{tags.map((t) => <Button key={t} size="sm" className="h-7" aria-label={`Leave out tag ${t}`} onClick={() => onTags(tags.filter((x) => x !== t))}>{t}<span aria-hidden className="text-faint">×</span></Button>)}</div>}
    </div>
  );
}

export function DropZone({ accept, onFile, title, hint, className }: { accept: string; onFile: (file: File) => void; title: string; hint: string; className?: string }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f); }}
      className={cn("flex flex-col items-center gap-1 rounded-xl border border-dashed border-line-strong px-6 py-9 text-center transition-colors", over && "border-violet bg-violet-soft", className)}>
      <FileUp className="size-6 text-faint" strokeWidth={1.5} aria-hidden />
      <p className="mt-1 font-medium">{title}</p>
      <p className="text-sm text-muted">{hint}</p>
      <Button className="mt-3" onClick={() => input.current?.click()}>Choose a file</Button>
      <input ref={input} type="file" accept={accept} hidden aria-label={title} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
    </div>
  );
}
