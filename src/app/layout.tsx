import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: { default: "NexusNote AI", template: "%s | NexusNote AI" },
  description: "Capture anything. Connect everything. Act on knowledge.",
  applicationName: "NexusNote AI",
};

export const viewport: Viewport = {
  themeColor: [{ media: "(prefers-color-scheme: dark)", color: "#0b0d14" }, { media: "(prefers-color-scheme: light)", color: "#f7f7fa" }],
};

// Applies the saved theme before first paint, so a light workspace never flashes dark.
const themeScript = `try{if(JSON.parse(localStorage.getItem("nexusnote:ui")).state.theme==="light")document.documentElement.classList.add("light")}catch{}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><Providers>{children}</Providers></body>
    </html>
  );
}
