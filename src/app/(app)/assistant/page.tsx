import type { Metadata } from "next";
import { Suspense } from "react";
import { AssistantView } from "@/components/assistant/assistant-view";

export const metadata: Metadata = { title: "AI assistant" };

export default function Page() {
  return <Suspense><AssistantView /></Suspense>;
}
