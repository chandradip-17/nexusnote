import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ServerStatus } from "@/types";

export type PanelTab = "insights" | "ask" | "write";
export type CaptureTab = "text" | "voice" | "pdf" | "meeting";

interface Preferences {
  theme: "dark" | "light";
  panelOpen: boolean;
  autoAnalyze: boolean;
  /** Lets a deployment with Claude configured still run the on-device engine. */
  preferSimulated: boolean;
  userName: string;
  guideDismissed: boolean;
}

interface UiState extends Preferences {
  navDrawer: boolean;
  panelDrawer: boolean;
  panelTab: PanelTab;
  palette: boolean;
  capture: CaptureTab | null;
  /** "workspace" runs over every changed note; otherwise a note id. */
  fusion: string | null;
  focusMode: boolean;
  guideStep: number | null;
  /** A cited passage to scroll to when its note opens. */
  reveal: { noteId: string; quote: string } | null;
  server: ServerStatus;
}

export const useUi = create<UiState>()(
  persist(
    (): UiState => ({
      theme: "dark",
      panelOpen: true,
      autoAnalyze: true,
      preferSimulated: false,
      userName: "",
      guideDismissed: false,
      navDrawer: false,
      panelDrawer: false,
      panelTab: "insights",
      palette: false,
      capture: null,
      fusion: null,
      focusMode: false,
      guideStep: null,
      reveal: null,
      server: { ai: false, model: null, transcription: false, embeddings: false, supabase: false, signedIn: false, email: null },
    }),
    {
      name: "nexusnote:ui",
      skipHydration: true,
      partialize: ({ theme, panelOpen, autoAnalyze, preferSimulated, userName, guideDismissed }): Preferences => ({
        theme, panelOpen, autoAnalyze, preferSimulated, userName, guideDismissed,
      }),
    },
  ),
);

export const setUi = (partial: Partial<UiState>) => useUi.setState(partial);

export const isLiveAI = () => {
  const { server, preferSimulated } = useUi.getState();
  return server.ai && !preferSimulated;
};
export const useLiveAI = () => useUi((s) => s.server.ai && !s.preferSimulated);

export function setTheme(theme: "dark" | "light") {
  setUi({ theme });
  document.documentElement.classList.toggle("light", theme === "light");
}

const isWide = () => window.matchMedia("(min-width: 1180px)").matches;

/** Opens the right panel at a tab, as a column on wide screens and a drawer elsewhere. */
export function openPanel(panelTab: PanelTab) {
  setUi(isWide() ? { panelTab, panelOpen: true, focusMode: false } : { panelTab, panelDrawer: true });
}
export function togglePanel() {
  const { panelOpen, panelDrawer } = useUi.getState();
  setUi(isWide() ? { panelOpen: !panelOpen } : { panelDrawer: !panelDrawer });
}
