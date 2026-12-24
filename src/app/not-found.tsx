import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-muted">The address may be mistyped. Your notes are safe.</p>
        <Button asChild variant="primary" className="mt-6"><Link href="/dashboard">Back to dashboard</Link></Button>
      </div>
    </main>
  );
}
