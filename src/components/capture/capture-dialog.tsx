"use client";
import { FileText, FileUp, Mic, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { setUi, useUi, type CaptureTab } from "@/stores/ui";
import { TabPanel, Tabs } from "../ui/controls";
import { Dialog } from "../ui/dialog";
import { MeetingCapture } from "./meeting-capture";
import { PdfCapture } from "./pdf-capture";
import { TextCapture } from "./text-capture";
import { VoiceCapture } from "./voice-capture";

export interface CaptureProps {
  /** Closes the dialog and opens the new note, optionally starting Fusion. */
  onCreated: (noteId: string, fuse: boolean) => void;
}

export function CaptureDialog() {
  const router = useRouter();
  const tab = useUi((s) => s.capture) ?? "text";
  const close = () => setUi({ capture: null });
  const onCreated = (noteId: string, fuse: boolean) => {
    setUi({ capture: null, fusion: fuse ? noteId : null });
    router.push(`/notes/${noteId}`);
  };
  return (
    <Dialog open onOpenChange={(v) => !v && close()} title="Capture" description="Bring something in. It becomes a note you can edit, search and connect." className="max-w-2xl">
      <Tabs<CaptureTab> value={tab} onChange={(capture) => setUi({ capture })} label="What to capture" listClassName="-mx-1 mb-4"
        items={[{ value: "text", label: "Text or Markdown", icon: <FileText /> }, { value: "voice", label: "Voice", icon: <Mic /> }, { value: "pdf", label: "PDF", icon: <FileUp /> }, { value: "meeting", label: "Meeting", icon: <Users /> }]}>
        <TabPanel value="text"><TextCapture onCreated={onCreated} /></TabPanel>
        <TabPanel value="voice"><VoiceCapture onCreated={onCreated} /></TabPanel>
        <TabPanel value="pdf"><PdfCapture onCreated={onCreated} /></TabPanel>
        <TabPanel value="meeting"><MeetingCapture onCreated={onCreated} /></TabPanel>
      </Tabs>
    </Dialog>
  );
}
