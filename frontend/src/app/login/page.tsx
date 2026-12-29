"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

import { AppHeader } from "@/components/pengu/AppHeader";
import { SignInFlow } from "@/components/r2/SignInFlow";
import { useAgonNetwork } from "@/hooks/useAgonNetwork";
import { useAuth } from "@/hooks/useAuth";
import { frontDoor } from "@/lib/agon/landing";
import { marketReturnHref } from "@/lib/agon/network";

/// The sign-in page. It shows the same screens as the sign-in dialog, then returns the person
/// to the page they came for.
export default function LoginPage() {
  const router = useRouter();
  const requestedReturn = useSearchParams().get("returnTo");
  const { me } = useAuth();
  const { network } = useAgonNetwork();

  useEffect(() => {
    // Only local marketplace routes can be login return destinations.
    const safeReturn = marketReturnHref(network.key, requestedReturn);
    if (me) router.replace(safeReturn);
  }, [me, network.key, router, requestedReturn]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <AppHeader />
      <main>
        {me ? <p role="status" className="px-[22px] pt-24 text-center text-[15px] text-[color:var(--r2-muted)]">Opening your page</p>
          : <SignInFlow titleId="sign-in-title" leave={frontDoor(false)} />}
      </main>
    </div>
  );
}
