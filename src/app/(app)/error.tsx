"use client";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/bits";

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="grid flex-1 place-items-center">
      <Empty icon={TriangleAlert} title="This view ran into a problem" body="Your notes are saved. Try again, or open another section from the sidebar.">
        <Button variant="primary" onClick={reset}>Try again</Button>
      </Empty>
    </div>
  );
}
