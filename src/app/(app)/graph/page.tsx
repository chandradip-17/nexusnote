import type { Metadata } from "next";
import { Suspense } from "react";
import { GraphView } from "@/components/graph/graph-view";

export const metadata: Metadata = { title: "Knowledge graph" };

export default function Page() {
  return <Suspense><GraphView /></Suspense>;
}
