"use client";
import { Download, LogIn, LogOut, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { formatKeys, SHORTCUTS, useIsMac } from "@/hooks/use-shortcuts";
import { docToMarkdown } from "@/lib/content/to-markdown";
import { browserSupabase } from "@/lib/database/client";
import { downloadFile, plural, reloadTo, slugify } from "@/lib/utils";
import { useLiveNotes } from "@/stores/selectors";
import { setTheme, setUi, useUi } from "@/stores/ui";
import { flush, resetDemo, useWorkspace } from "@/stores/workspace";
import { Chip } from "../ui/bits";
import { Button } from "../ui/button";
import { Confirm } from "../ui/dialog";
import { Segmented, Toggle } from "../ui/controls";
import { Kbd } from "../ui/tooltip";
import { Page } from "./page";

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line py-6 first-of-type:border-0"><h2 className="text-lg font-semibold">{title}</h2><div className="mt-2">{children}</div></section>
);

function Service({ name, on, detail }: { name: string; on: boolean; detail: string }) {
  return (
    <li className="flex items-start gap-3 border-b border-line py-3 last:border-0">
      <div className="min-w-0 flex-1"><p className="font-medium">{name}</p><p className="text-sm text-muted">{detail}</p></div>
      <Chip tone={on ? "ok" : "plain"} className="mt-0.5">{on ? "Connected" : "Not configured"}</Chip>
    </li>
  );
}

export function SettingsView() {
  const router = useRouter();
  const ui = useUi();
  const mac = useIsMac();
  const meta = useWorkspace((s) => s.meta);
  const notes = useLiveNotes();
  const [resetting, setResetting] = useState(false);
  const { server } = ui;
  const live = server.ai && !ui.preferSimulated;
  const signOut = async () => {
    await flush();
    await browserSupabase()?.auth.signOut();
    reloadTo("/dashboard");
  };
  return (
    <Page crumbs={[{ label: "Settings" }]} className="max-w-2xl">
      <h1 className="mb-2 text-2xl font-semibold">Settings</h1>
      <Block title="You">
        <label htmlFor="name" className="block font-medium">Name</label>
        <input id="name" value={ui.userName} maxLength={40} autoComplete="given-name" onChange={(e) => setUi({ userName: e.target.value })} placeholder="Used in your greeting" className="field mt-1.5 max-w-xs" />
        <div className="mt-4 flex items-center justify-between gap-4"><span className="font-medium">Theme</span><Segmented label="Theme" value={ui.theme} onChange={setTheme} items={[{ value: "dark", label: "Dark" }, { value: "light", label: "Light" }]} /></div>
        {server.supabase && (
          <div className="mt-4 flex items-center justify-between gap-4">
            <p>{server.signedIn ? <>Signed in as <span className="font-medium">{server.email}</span></> : "Not signed in. Workspaces stay in this browser."}</p>
            {server.signedIn ? <Button onClick={() => void signOut()}><LogOut />Sign out</Button> : <Button onClick={() => router.push("/login")}><LogIn />Sign in</Button>}
          </div>
        )}
      </Block>
      <Block title="AI">
        <p className="text-muted">{live ? `Claude (${server.model}) analyzes notes and answers questions. Text from the notes involved is sent to Anthropic's API.` : "A built-in engine simulates the AI on this device. It finds, quotes and arranges what your notes say, and nothing leaves the browser. Its results are always marked “Simulated AI”."}</p>
        <div className="mt-2 divide-y divide-line">
          <Toggle id="auto" label="Analyze notes automatically" description="Runs about 12 seconds after you stop editing. Results arrive as suggestions." checked={ui.autoAnalyze} onChange={(autoAnalyze) => setUi({ autoAnalyze })} />
          {server.ai && <Toggle id="simulate" label="Use simulated AI instead of Claude" description="Keeps everything on this device. Useful for rehearsing a demo." checked={ui.preferSimulated} onChange={(preferSimulated) => setUi({ preferSimulated })} />}
        </div>
      </Block>
      <Block title="Connected services">
        <ul>
          <Service name="Claude" on={server.ai} detail={server.ai ? `Model ${server.model}` : "Simulated AI is used instead."} />
          <Service name="Transcription" on={server.transcription} detail={server.transcription ? "Recordings are turned into text." : "Recordings can be played back and typed up, or tried with a sample transcript."} />
          <Service name="Semantic search" on={server.embeddings && server.supabase} detail={server.embeddings && server.supabase ? "Embeddings are stored in Postgres with pgvector for cloud workspaces." : "Search uses words and related concepts on this device."} />
          <Service name="Cloud sync" on={server.supabase} detail={server.supabase ? "Sign in to keep workspaces in Supabase." : "Notes are stored in this browser."} />
        </ul>
        <p className="mt-2 text-sm text-faint">Services are configured on the server with environment variables. The README lists them.</p>
      </Block>
      <Block title="This workspace">
        <p className="text-muted">{meta.name} has {plural(notes.length, "note")} and is stored {meta.kind === "cloud" ? "in your account" : "in this browser only"}.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button disabled={!notes.length} onClick={() => { downloadFile(`${slugify(meta.name)}-notes.md`, notes.map((n) => docToMarkdown(n.content, n.title || "Untitled")).join("\n\n---\n\n"), "text/markdown;charset=utf-8"); toast(`${plural(notes.length, "note")} exported`); }}><Download />Export all notes</Button>
          {meta.kind === "demo" && <><Button onClick={() => { setUi({ guideStep: 0 }); router.push("/dashboard"); }}>Start the guided tour</Button><Button variant="danger" onClick={() => setResetting(true)}><RotateCcw />Reset demo data</Button></>}
        </div>
      </Block>
      <Block title="Keyboard shortcuts">
        <dl className="divide-y divide-line">{Object.values(SHORTCUTS).map((s) => <div key={s.label} className="flex items-center justify-between py-2"><dt>{s.label}</dt><dd><Kbd>{formatKeys(s.keys, mac)}</Kbd></dd></div>)}</dl>
      </Block>
      <Confirm open={resetting} onOpenChange={setResetting} title="Reset the demo?" body="This restores the original sample notes and removes everything you added to the demo workspace." action="Reset demo" onConfirm={() => void resetDemo().then(() => toast("Demo data restored"))} />
    </Page>
  );
}
