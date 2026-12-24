import type { Metadata } from "next";
import { NoteView } from "@/components/editor/note-view";

export const metadata: Metadata = { title: "Note" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NoteView key={id} id={id} />;
}
