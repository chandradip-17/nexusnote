import type { Metadata } from "next";
import { Suspense } from "react";
import { StudyView } from "@/components/study/study-view";

export const metadata: Metadata = { title: "Study" };

export default function Page() {
  return <Suspense><StudyView /></Suspense>;
}
