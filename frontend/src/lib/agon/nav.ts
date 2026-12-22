/// The one Agon navigation (R2): five destinations, the same signed in or out.
/// Home starts a task, Explore compares services and models, My work holds
/// results and receipts, Arena shows evidence, Account owns balance, limits,
/// appearance, access and builder tools. Docs and Help stay reachable from
/// Account and the footer.
export type NavItem = { href: string; label: string; exact: boolean; icon: NavIcon };
export type NavIcon = "home" | "explore" | "work" | "arena" | "account";

export const AGON_NAV: readonly NavItem[] = [
  { href: "/", label: "Home", exact: true, icon: "home" },
  { href: "/agents", label: "Explore", exact: false, icon: "explore" },
  { href: "/work", label: "My work", exact: false, icon: "work" },
  { href: "/arena", label: "Arena", exact: false, icon: "arena" },
  { href: "/account", label: "Account", exact: false, icon: "account" },
];

/// Signed out, only the agent market is open.
export const navFor = (signedIn: boolean): readonly NavItem[] => (signedIn ? AGON_NAV : AGON_NAV.filter((item) => item.href === "/agents"));

/// Explore also owns the model pages; My work owns receipts; Home owns the developers copy of Hire.
const ALSO_ACTIVE: Record<string, readonly string[]> = {
  "/agents": ["/models", "/operators", "/shop", "/playground"],
  "/": ["/developers"],
  "/work": ["/r"],
  "/account": ["/list", "/docs", "/support"],
};

export function navActive(item: NavItem, pathname: string): boolean {
  const own = item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
  if (own) return true;
  return (ALSO_ACTIVE[item.href] ?? []).some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
