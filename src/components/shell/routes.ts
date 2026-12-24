import { FileText, Folder, GraduationCap, LayoutDashboard, ListChecks, MessageSquareText, Settings, Waypoints } from "lucide-react";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/notes", label: "All notes", icon: FileText },
  { href: "/graph", label: "Knowledge graph", icon: Waypoints },
  { href: "/assistant", label: "AI assistant", icon: MessageSquareText },
  { href: "/tasks", label: "Tasks", icon: ListChecks },
  { href: "/study", label: "Study", icon: GraduationCap },
  { href: "/collections", label: "Collections", icon: Folder },
] as const;
export const SETTINGS = { href: "/settings", label: "Settings", icon: Settings } as const;

/** These screens use the right column for their own context, or need the room. */
export const hasOwnPanel = (path: string) => /^\/(assistant|graph|settings|study\/.+)/.test(path);
