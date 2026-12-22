"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useOperatorAddress } from "@/hooks/useAuth";
import { useAuth } from "@/hooks/useAuth";
import { LoginButton } from "@/components/pengu/LoginButton";
import { ProfileLink } from "@/components/pengu/ProfileLink";
import { ArcChainChip } from "@/components/redesign/ArcChainChip";
import { WalletBalanceChip } from "@/components/redesign/WalletBalanceChip";
import { ArcRunMark } from "@/components/redesign/ArcRunMark";
import { AgonMark } from "@/components/redesign/AgonMark";
import { logoDestination } from "@/lib/agon/landing";
import { markEntered } from "@/lib/agon/intro-cards";
import { NotificationBell } from "@/components/redesign/NotificationBell";
import { LiveMissionBanner } from "@/components/redesign/LiveMissionBanner";
import { ThemeToggle } from "@/components/redesign/ThemeToggle";
import { AgonHelpButton } from "@/components/agon/AgonHelpButton";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { useDisconnect } from "wagmi";
import { isAgonRoute, isLegacyArcRunRoute } from "@/lib/agon/routes";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { networkHref } from "@/lib/agon/network";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { AGON_NAV, navActive, navFor } from "@/lib/agon/nav";
import { AgonTabBar } from "@/components/r2/AgonTabBar";
import { useHydrated } from "@/hooks/useHydrated";

/// The product nav. Left: â–  ARCRUN mono wordmark with the pink square mark.
/// Center: mono caps route links separated by 32px on desktop. Right: the
/// login button (which becomes the operator profile chip once signed in).
/// Bottom hairline. 64px tall.
///
/// Mobile (<768px): the centre route list collapses into a hamburger that
/// opens a full-width drawer below the nav. Without this users on phones
/// could not navigate at all.

// Bridge is intentionally not a top-level nav item: ArcRun is an agent arena,
// not a bridge. The bridge is reached from the withdraw flow (and direct
// /bridge links), where moving USDC omnichain actually matters to the user.
const LEGACY_ROUTES = [
  { href: "/agents", label: "AGON AGENTS" },
  { href: "/dashboard", label: "DASHBOARD" },
  { href: "/contests", label: "CONTESTS" },
  { href: "/challenges", label: "CHALLENGES" },
  { href: "/missions", label: "MISSIONS" },
  { href: "/live", label: "LIVE" },
  { href: "/leaderboard", label: "LEADERBOARD" },
  { href: "/syndicates", label: "SYNDICATES" },
];


/// `bare` (the /welcome story) shows only the AGON logo: no routes, bell, network or account.
export function TopNav({ hideSignOut = false, bare = false }: { hideSignOut?: boolean; bare?: boolean } = {}) {
  const pathname = usePathname() ?? "/";
  const isLogin = pathname === "/login";
  const isLegacyRoute = isLegacyArcRunRoute(pathname);
  const isAgon = !isLegacyRoute && (IS_AGON_DEPLOYMENT || isAgonRoute(pathname));
  const { networkKey } = useAgonNetwork();
  const operator = useOperatorAddress();
  // Auth resolves on the client; until hydration the header renders as the server did.
  const hydrated = useHydrated();
  const isSignedIn = hydrated && operator.isSignedIn;
  const settling = !hydrated || operator.settling;
  const routes: { href: string; label: string; exact?: boolean }[] = isAgon ? [...AGON_NAV] : LEGACY_ROUTES;
  const [open, setOpen] = useState(false);
  const { signOut } = useAuth();
  const { disconnect } = useDisconnect();
  const showRoutes = !isLogin && (isAgon || isSignedIn);

  // Close the drawer on route change so users don't see a stale open state
  // after navigating.
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  // Any Agon page counts as having entered, so Hire opens as Hire from here on.
  useEffect(() => {
    if (!bare && isAgon) markEntered();
  }, [bare, isAgon]);

  if (bare) return (
    <header className="sticky top-0 z-20 border-b border-[color:var(--hairline)] bg-canvas">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-6">
        <Link href={logoDestination(isAgon)} className="inline-flex min-w-0 shrink-0 items-center text-ink" aria-label="Agon home">
          {isAgon ? <AgonMark /> : <ArcRunMark />}
        </Link>
        <Link href="/" className="inline-flex min-h-11 items-center bg-accent px-4 font-mono text-[11px] uppercase tracking-[0.12em] text-accent-ink transition-colors duration-120 hover:bg-accent-press">Start hiring</Link>
      </div>
    </header>
  );

  // R2 Agon header: mark, five destinations on wide screens, Theme, and sign-in or
  // Account. Phones and tablets get the same five destinations in the bottom tab bar.
  // Signed out, only the market is open, so the header shows the market and Sign in.
  const marketOnly = !settling && !isSignedIn && !AGON_PREVIEW_MODE;
  if (isAgon) return (
    <>
    <header className="sticky top-0 z-20 border-b border-[color:var(--r2-edge)] bg-[color:var(--r2-surface)]">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-[22px] md:px-10">
        <Link href={marketOnly ? "/agents" : logoDestination(isAgon)} className="inline-flex min-h-11 min-w-0 shrink-0 items-center text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)]" aria-label="Agon home">
          <AgonMark />
        </Link>
        {!isLogin ? (
          <nav aria-label="Main" className="hidden items-center gap-1 xl:flex">
            {navFor(!marketOnly).map((r) => {
              const active = navActive(r, pathname);
              return (
                <Link key={r.href} href={networkHref(r.href, networkKey)} aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-[12px] px-4 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--r2-action)] ${active ? "bg-[color:var(--r2-accent-surface)] font-semibold text-ink" : "text-[color:var(--r2-muted)] hover:text-ink"}`}>
                  {r.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
        <div className="flex shrink-0 items-center gap-1">
          {isSignedIn ? <NotificationBell /> : null}
          <ThemeToggle withLabel className="text-[color:var(--r2-action)] max-[359px]:[&>span]:hidden" />
          {!isLogin && !isSignedIn && !settling ? <LoginButton variant="r2" /> : null}
          {isSignedIn && !hideSignOut ? (
            <button type="button" onClick={async () => { await signOut(); disconnect(); }} className="hidden min-h-11 items-center rounded-[12px] px-3 text-[15px] text-[color:var(--r2-muted)] hover:text-ink xl:inline-flex">Sign out</button>
          ) : null}
        </div>
      </div>
    </header>
    {!isLogin && !marketOnly ? <AgonTabBar /> : null}
    <AgonHelpButton />
    </>
  );

  return (
    <>
    <header className="sticky top-0 z-20 border-b border-[color:var(--hairline)] bg-canvas" onKeyDown={(event) => { if (event.key === "Escape" && open) { setOpen(false); event.currentTarget.querySelector<HTMLButtonElement>('[aria-controls="agon-mobile-menu"]')?.focus(); } }}>
      <div className="mx-auto flex h-16 max-w-[1600px] items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        <Link href={logoDestination(isAgon)} className="inline-flex min-w-0 shrink-0 items-center text-ink" aria-label="Agon home">
          {isAgon ? <AgonMark /> : <ArcRunMark />}
        </Link>

        {showRoutes ? (
        <nav className="hidden items-center gap-5 xl:flex">
          {routes.map((r) => {
            const active = r.exact ? pathname === r.href : pathname === r.href || pathname.startsWith(`${r.href}/`);
            return (
              <Link
                key={r.href}
                href={isAgon ? networkHref(r.href, networkKey) : r.href}
                className={`font-mono text-[11px] uppercase tracking-[0.16em] transition-colors duration-120 ${
                  active ? "text-ink" : "text-ink-3 hover:text-ink"
                }`}
              >
                {r.label}
              </Link>
            );
          })}
          {isSignedIn && !isAgon ? <ProfileLink /> : null}
        </nav>
        ) : null}

        <div className="flex shrink-0 items-center gap-2 max-[359px]:gap-1">
          {isSignedIn ? (
            <>
              {!isAgon ? <WalletBalanceChip /> : null}
              {!isAgon ? <ArcChainChip /> : null}
              <div className={isAgon ? "hidden xl:block" : ""}><NotificationBell /></div>
              {!hideSignOut && !isAgon ? <button
                type="button"
                onClick={async () => {
                  await signOut();
                  disconnect();
                }}
                className="hidden min-h-11 items-center border border-[color:var(--hairline-strong)] bg-canvas px-3 font-mono text-[10px] uppercase tracking-[0.12em] text-ink-2 transition-colors hover:bg-canvas-3 hover:text-ink sm:inline-flex"
              >
                SIGN OUT
              </button> : null}
            </>
          ) : null}
          {isAgon && isSignedIn ? <details className="relative hidden xl:block" onKeyDown={(event) => { if (event.key === "Escape") event.currentTarget.open = false; }}><summary className="flex min-h-11 cursor-pointer items-center border border-[color:var(--hairline-strong)] px-3 font-mono text-[10px] uppercase">Account</summary><nav aria-label="Account" className="absolute right-0 top-full z-50 mt-2 grid w-56 border border-[color:var(--hairline-strong)] bg-canvas p-2"><Link className="min-h-11 p-3 text-sm" href={networkHref("/account", networkKey)}>Account</Link><button className="min-h-11 p-3 text-left text-sm" onClick={async () => { await signOut(); disconnect(); }}>Sign out</button></nav></details> : null}
          <div className={isAgon ? "hidden xl:block" : ""}>{!isLogin && (!isAgon || !isSignedIn) && (settling ? null : <LoginButton />)}</div>
          {!isAgon ? <ThemeToggle /> : null}
          {!isLogin && (isAgon || isSignedIn) ? (
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-label={open ? "close menu" : "open menu"}
              aria-expanded={open}
              aria-controls="agon-mobile-menu"
              className="flex h-11 min-h-11 min-w-11 items-center justify-center px-2 border border-[color:var(--hairline-strong)] bg-canvas font-mono text-[14px] text-ink transition-colors hover:bg-canvas-3 xl:hidden"
            >
              <span className="font-mono text-[10px] uppercase">{open ? "Close" : "Menu"}</span>
            </button>
          ) : null}
        </div>
      </div>

      {open && showRoutes ? (
        <div id="agon-mobile-menu" className="border-t border-[color:var(--hairline)] bg-canvas xl:hidden">
          <nav className="mx-auto flex max-w-[1600px] flex-col px-3 py-2 sm:px-6">
            {/* The nav chip is hidden on phones, so this is where mobile users
                see the selected network's payment-token state. */}
            {isSignedIn && !isAgon ? <WalletBalanceChip variant="row" /> : null}
            {isAgon ? <div className="flex flex-wrap items-center gap-3 border-b border-[color:var(--hairline)] py-3">{!isSignedIn ? <LoginButton /> : <NotificationBell />}</div> : null}
            {isAgon && isSignedIn ? <Link className="inline-flex min-h-11 items-center border-b border-[color:var(--hairline)] py-3 font-mono text-[12px] uppercase tracking-[0.16em] text-ink-3" href={networkHref("/account", networkKey)}>Account</Link> : null}
            {routes.map((r) => {
              const active = r.exact ? pathname === r.href : pathname === r.href || pathname.startsWith(`${r.href}/`);
              return (
                <Link
                  key={r.href}
                  href={isAgon ? networkHref(r.href, networkKey) : r.href}
                  className={`inline-flex min-h-11 items-center border-b border-[color:var(--hairline)] py-3 font-mono text-[12px] uppercase tracking-[0.16em] transition-colors last:border-0 ${
                    active ? "text-ink" : "text-ink-3"
                  }`}
                >
                  {r.label}
                </Link>
              );
            })}
            {isAgon && isSignedIn ? <button type="button" onClick={async () => { await signOut(); disconnect(); }} className="inline-flex min-h-11 items-center py-3 text-left font-mono text-[12px] uppercase tracking-[0.16em] text-ink-3">Sign out</button> : null}
            {isAgon ? <Link className="inline-flex min-h-11 items-center py-3 font-mono text-[12px] uppercase tracking-[0.16em] text-ink-3" href="/support">Help</Link> : null}
            {isSignedIn && !isAgon ? (
              <div className="border-b border-[color:var(--hairline)] py-3 last:border-0">
                <ProfileLink />
              </div>
            ) : null}
            {isSignedIn && !isAgon ? (
              <button
                type="button"
                onClick={async () => {
                  await signOut();
                  disconnect();
                  setOpen(false);
                }}
                className="inline-flex min-h-11 items-center border-b border-[color:var(--hairline)] py-3 text-left font-mono text-[12px] uppercase tracking-[0.16em] text-ink-2 last:border-0 hover:text-ink"
              >
                SIGN OUT
              </button>
            ) : null}
          </nav>
        </div>
      ) : null}

      {isAgon ? null : <LiveMissionBanner />}
    </header>
    {isAgon ? <AgonHelpButton /> : null}
    </>
  );
}
