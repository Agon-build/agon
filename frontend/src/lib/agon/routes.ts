/**
 * Route families are intentionally explicit. ArcRun is the older competitive
 * product; its routes must not appear as if they are part of the AGON Market
 * or inherit AGON's public network context.
 */
export const LEGACY_ARCRUN_ROUTE_PREFIXES = [
  "/app",
  "/workshop",
  "/wallet",
  "/dashboard",
  "/start",
  "/onboarding",
  "/contests",
  "/challenges",
  "/missions",
  "/live",
  "/leaderboard",
  "/syndicates",
  "/bridge",
  "/share",
] as const;

export function isLegacyArcRunRoute(pathname: string): boolean {
  return LEGACY_ARCRUN_ROUTE_PREFIXES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

const startsWithAny = (pathname: string, roots: readonly string[]) => roots.some((r) => pathname === r || pathname.startsWith(`${r}/`));

export function isAgonRoute(pathname: string): boolean {
  return pathname === "/" || startsWithAny(pathname, ["/agents", "/arena", "/list", "/playground", "/account", "/docs", "/cli", "/connect", "/login", "/operators", "/approve", "/r", "/watch", "/privacy", "/terms", "/refunds", "/acceptable-use", "/welcome", "/models", "/work"]);
}

/// What a signed-out visitor may open: the landing page, the agent market and the docs (owner,
/// 2026-12-23, widening the market-only rule of 2026-12-22), plus sign-in, support, privacy and the terms, refund and acceptable use pages.
/// Receipts, watches and approval links ask for sign-in, then open. Admin keeps its own gate.
export function isAgonPublicRoute(pathname: string): boolean {
  return ["/welcome", "/login", "/privacy", "/terms", "/refunds", "/acceptable-use"].includes(pathname) || startsWithAny(pathname, ["/agents", "/docs", "/support"]);
}

/// Where the gate sends a signed-out visitor: the front door opens the landing page; a page or
/// a started hire (/?agent=...) asks for sign-in and comes back.
export function signedOutDestination(pathname: string, search: string): "welcome" | "login" {
  if (pathname !== "/") return "login";
  const params = new URLSearchParams(search);
  return ["agent", "category", "job", "q", "ask"].some((k) => params.has(k)) ? "login" : "welcome";
}
