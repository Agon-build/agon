"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";

import { AgonMark } from "@/components/redesign/AgonMark";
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
  const isProtocolDocument = pathname.startsWith("/.well-known/");
  // Admin has its own in-memory ADMIN_TOKEN gate. It must reach the token
  // screen without entering the wallet/email session flow.
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isLegacyRoute = isLegacyArcRunRoute(pathname);
  const isOpen = isAgonPublicRoute(pathname) || isProtocolDocument || isAdminRoute;
  // Local preview runs on fixtures only and has no accounts.
  const shouldGate = IS_AGON_DEPLOYMENT && !AGON_PREVIEW_MODE && !isOpen;

  useEffect(() => {
    if (IS_AGON_DEPLOYMENT && isLegacyRoute) {
      router.replace(networkHref("/", networkKey));
      return;
    }
    if (!shouldGate || settling || isSignedIn) return;
    const { search, hash } = window.location;
    router.replace(signedOutDestination(pathname, search) === "welcome" ? networkHref("/welcome", networkKey) : loginHref(networkKey, `${pathname}${search}${hash}`));
  }, [isLegacyRoute, isSignedIn, networkKey, pathname, router, settling, shouldGate]);

  if (IS_AGON_DEPLOYMENT && isLegacyRoute) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas px-6 text-ink">
        <div className="w-full max-w-[560px] border border-[color:var(--hairline-strong)] bg-canvas-2 p-8 text-center">
          <AgonMark />
          <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.16em] text-accent">AGON</p>
          <h1 className="mt-3 font-stencil text-[42px] uppercase leading-none">OPENING AGON</h1>
          <p className="mx-auto mt-5 max-w-[42ch] font-mono text-[12px] leading-relaxed text-ink-2">That page is not part of Agon. Taking you to Hire.</p>
        </div>
      </main>
    );
  }

  if (!shouldGate || isSignedIn) return <>{children}</>;

  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-[22px] text-ink">
      <p role="status" className="text-[15px] text-[color:var(--r2-muted)]">{settling || pathname === "/" ? "Loading" : "Opening sign in"}</p>
    </main>
  );
}
