import { BarChart3, CalendarDays, FolderKanban, Link2, Newspaper, PenSquare, type LucideIcon } from "lucide-react";

export type NavigationItem = { label: string; href: string; icon: LucideIcon };
export const navigation: { title: string; items: NavigationItem[] }[] = [
  { title: "Publishing", items: [
    { label: "Posts", href: "/posts", icon: Newspaper },
    { label: "Calendar", href: "/calendar", icon: CalendarDays },
    { label: "Create post", href: "/create", icon: PenSquare },
    { label: "Analytics", href: "/analytics", icon: BarChart3 },
  ] },
  { title: "Workspace", items: [
    { label: "Connected accounts", href: "/accounts", icon: Link2 },
    { label: "Projects", href: "/projects", icon: FolderKanban },
  ] },
];
