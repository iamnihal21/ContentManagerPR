import { BarChart3, CalendarDays, FolderKanban, Home, Inbox, List, PenSquare, Users, type LucideIcon } from "lucide-react";

export type NavigationItem = { label: string; href: string; icon: LucideIcon; badge?: "inbox" };
export const navigation: NavigationItem[] = [
  { label: "Home", href: "/", icon: Home },
  { label: "Inbox", href: "/inbox", icon: Inbox, badge: "inbox" },
  { label: "Calendar", href: "/calendar", icon: CalendarDays },
  { label: "Posts", href: "/posts", icon: List },
  { label: "Analytics", href: "/analytics", icon: BarChart3 },
  { label: "Accounts", href: "/accounts", icon: Users },
];
/** Less used pages, shown smaller under the main menu. */
export const moreNavigation: NavigationItem[] = [
  { label: "Create post", href: "/create", icon: PenSquare },
  { label: "Projects", href: "/projects", icon: FolderKanban },
];
