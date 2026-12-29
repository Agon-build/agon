"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { useOperatorAddress } from "@/hooks/useAuth";
import { IS_AGON_DEPLOYMENT } from "@/lib/product";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { loginHref, networkHref } from "@/lib/agon/network";
import { AGON_PREVIEW_MODE } from "@/lib/agon/client";
import { isAgonPublicRoute, isLegacyArcRunRoute, signedOutDestination } from "@/lib/agon/routes";

/**
 * Signed-out visitors may open the landing page, the agent market and the docs (lib/agon/routes.ts).
 * The front door leads to the landing page; every other page asks for sign-in and comes back.
 * This decides what a page shows; the API makes its own check on every private call.
 */
export function AgonAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { isSignedIn, settling } = useOperatorAddress();
  const { networkKey } = useAgonNetwork();
  const namesNetwork = useSearchParams().has("network");
  const isProtocolDocument = pathname.startsWith("/.well-known/");
  // Admin has its own in-memory ADMIN_TOKEN gate. It must reach the token
  // screen without entering the wallet/email session flow.
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isLegacyRoute = isLegacyArcRunRoute(pathname);
  const isOpen = isAgonPublicRoute(pathname) || isProtocolDocument || isAdminRoute;
  // Local preview runs on fixtures only and has no accounts.
  const shouldGate = IS_AGON_DEPLOYMENT && !AGON_PREVIEW_MODE && !isOpen;

  // Links shared before 2026-12-29 name the network. The page is the same without it.
  useEffect(() => {
    if (!IS_AGON_DEPLOYMENT || !namesNetwork) return;
    const { search, hash } = window.location;
    window.history.replaceState(null, "", `${networkHref(pathname, networkKey, search)}${hash}`);
  }, [namesNetwork, networkKey, pathname]);

  useEffect(() => {
    if (IS_AGON_DEPLOYMENT && isLegacyRoute) {
      router.replace(networkHref("/", networkKey));
      return;
    }
    if (!shouldGate || settling || isSignedIn) return;
    const { search, hash } = window.location;
    router.replace(signedOutDestination(pathname, search) === "welcome" ? networkHref("/welcome", networkKey) : loginHref(networkKey, `${pathname}${search}${hash}`));
  }, [isLegacyRoute, isSignedIn, networkKey, pathname, router, settling, shouldGate]);

  const leaving = IS_AGON_DEPLOYMENT && isLegacyRoute;
  if (!leaving && (!shouldGate || isSignedIn)) return <>{children}</>;

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-[22px] text-ink">
      <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">{leaving || settling || pathname === "/" ? "Loading" : "Opening sign in"}</p>
    </main>
  );
}
