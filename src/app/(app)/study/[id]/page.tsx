import type { Metadata } from "next";
import { Suspense } from "react";
import { StudySession } from "@/components/study/study-session";

export const metadata: Metadata = { title: "Study set" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense><StudySession key={id} id={id} /></Suspense>;
}
